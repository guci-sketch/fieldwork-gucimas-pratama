import { creatorAnchorVerification } from '../../../src/shared/utils/reportEvidenceMapping.js';
import { MAX_PROGRESS_PHOTOS_PER_REPORT, MAX_PROCESS_PHOTOS_PER_REPORT, REQUIRED_WORK_PHOTOS_MESSAGE } from '../../../src/shared/utils/galleryPhoto.js';
import { normalizePicPhone, PIC_PHONE_ERROR } from '../../../src/shared/utils/picContact.js';
import { prepareAttendancePayload } from '../../../src/shared/api/attendanceChallenge.js';
import type { Request } from 'express';
import { getCallerClient, readPicFeedbackForCaller } from '../../lib/callerSupabase.js';
import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { query } from '../../db/pool.js';
import { asyncHandler, HttpError } from '../../utils/asyncHandler.js';
import { requireAuth, requireRole, withTenant } from '../../middleware/auth.js';
import { ADMIN_ROLES, FIELD_ROLES } from '../../types.js';
import { isWithinRadius, isValidCoordinate } from '../../utils/geo.js';

import { getReportOrThrow, assertOwnerOrAdmin, mapReportFull, mapReportsBatch } from './reportMapper.js';
import { uuidParam } from '../../utils/validate.js';

export const workReportRouter = Router();
workReportRouter.use(requireAuth, withTenant);
workReportRouter.param('id', uuidParam);

const maxSizeMb = 8;
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: maxSizeMb * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!/^image\/(jpeg|png|webp)$/.test(file.mimetype)) {
      cb(new HttpError(400, 'File yang diunggah harus berupa gambar.') as any);
      return;
    }
    cb(null, true);
  },
});

const numberFromForm = z.union([z.number(), z.string().trim().min(1)])
  .transform(Number).refine(Number.isFinite, 'Nilai GPS tidak valid.');
const evidenceSchema = z.object({
  latitude: numberFromForm,
  longitude: numberFromForm,
  accuracy: numberFromForm.refine(value => value > 0, 'Akurasi GPS wajib valid.'),
  notes: z.string().optional(),
  photoTag: z.enum(['BEFORE', 'AFTER', 'PROCESS']).nullish(),
  photoSource: z.enum(['CAMERA', 'GALLERY']).optional(),
  customerName: z.string().optional(),
  customerPhone: z.string().optional(),
  customerFeedback: z.string().optional(),
  customerSignature: z.string().optional(),
  technicianSignature: z.string().optional(),
  capturedAt: z.string().optional(), // ignored; server owns attendance time
  offlineReplay: z.enum(['true', 'false']).optional(),
});

const MAX_EVIDENCE_DATA_URL = 8_000_000;
const MAX_SIGNATURE_DATA_URL = 1_000_000;

export function requireProjectPin(latitude: unknown, longitude: unknown): { latitude: number; longitude: number } {
  const lat = latitude == null ? NaN : Number(latitude);
  const lng = longitude == null ? NaN : Number(longitude);
  if (!isValidCoordinate(lat, lng)) {
    throw new HttpError(409, 'Pin lokasi proyek belum ditetapkan atau tidak valid.');
  }
  return { latitude: lat, longitude: lng };
}

/** Progress may use a provisional check-in anchor but never claims verified location. */
export function resolveProgressAnchor(report: any, hasProvisionalEvent: boolean, reference?: any) {
  if (!hasProvisionalEvent && report.project_creator_role !== 'TEKNISI_LAPANGAN' &&
      !(report.project_created_by && creatorAnchorVerification(report.project_created_by, report.project_creator_role) === 'UNKNOWN') &&
      reference?.anchorProvisional !== true && reference?.anchorProvisional !== 'true') {
    if (isValidCoordinate(reference?.referenceLat, reference?.referenceLon)) {
      return { latitude: reference.referenceLat as number, longitude: reference.referenceLon as number, provisional: false };
    }
    try { return { ...requireProjectPin(report.project_latitude, report.project_longitude), provisional: false }; }
    catch { /* Legacy report without a valid canonical pin: use its first check-in. */ }
  }
  return { ...requireProjectPin(report.check_in_latitude, report.check_in_longitude), provisional: true };
}

const validImage = (value: unknown, max: number) => typeof value === 'string' && value.length > 32 && value.length <= max &&
  value.slice(value.indexOf(',') + 1).length % 4 === 0 &&
  /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value);

/** A successful checkout must retain both valid signatures. SQL revalidates under lock. */
export function requireCompletionSignatures(
  input: { customerSignature?: string; technicianSignature?: string },
  stored: { customer_signature?: unknown; technician_signature?: unknown },
): void {
  if (!validImage(input.customerSignature ?? stored.customer_signature, MAX_SIGNATURE_DATA_URL)) {
    throw new HttpError(400, 'Tanda tangan PIC yang valid wajib diisi sebelum pekerjaan diselesaikan.');
  }
  if (!validImage(input.technicianSignature ?? stored.technician_signature, MAX_SIGNATURE_DATA_URL)) {
    throw new HttpError(400, 'Tanda tangan teknisi yang valid wajib diisi sebelum pekerjaan diselesaikan.');
  }
}

/** No caller-supplied historical attendance time, no service role and no SQL bypass. */
export function requireOnlineServerEvidence(data: { latitude: number; longitude: number; accuracy: number; offlineReplay?: string }): void {
  if (data.offlineReplay === 'true') throw new HttpError(409, 'Bukti presensi harus diambil kembali saat online. Replay offline tidak didukung.');
  if (!isValidCoordinate(data.latitude, data.longitude) || !Number.isFinite(data.accuracy) || data.accuracy <= 0) {
    throw new HttpError(400, 'Koordinat atau akurasi GPS tidak valid.');
  }
}

function readEvidence(req: Request) {
  const parsed = evidenceSchema.safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, parsed.error.errors[0]?.message ?? 'Data bukti tidak valid.');
  requireOnlineServerEvidence({ latitude: parsed.data.latitude!, longitude: parsed.data.longitude!, accuracy: parsed.data.accuracy!, offlineReplay: parsed.data.offlineReplay });
  if (!req.file?.buffer?.length) throw new HttpError(400, 'Foto kamera wajib disertakan.');
  const photoDataUrl = `data:${req.file.mimetype};base64,${req.file.buffer.toString('base64')}`;
  if (!validImage(photoDataUrl, MAX_EVIDENCE_DATA_URL)) throw new HttpError(400, 'Foto tidak valid atau terlalu besar.');
  const { latitude, longitude, accuracy, notes, photoTag, photoSource, customerName, customerPhone, customerFeedback, customerSignature, technicianSignature } = parsed.data;
  return { latitude, longitude, accuracy, photoDataUrl, notes, photoTag, photoSource, customerName, customerPhone, customerFeedback, customerSignature, technicianSignature };
}

export function validateAttendancePhotoSource(source: 'CAMERA' | 'GALLERY' | undefined): void {
  if (source === 'GALLERY') throw new HttpError(400, 'Foto presensi harus diambil langsung melalui kamera.');
}

/** Multipart clients can send PROCESS; JSON callers can use explicit null.
 * Retain BEFORE for older integrations that omit the tag entirely.
 * The database trigger is authoritative for concurrent slot writes.
 */
export function resolveProgressPhotoTag(
  tags: (string | null)[], requested: 'BEFORE' | 'AFTER' | 'PROCESS' | null | undefined,
): 'BEFORE' | 'AFTER' | null {
  const tag = requested === 'PROCESS' || requested === null ? null : requested ?? 'BEFORE';
  if (tags.length >= MAX_PROGRESS_PHOTOS_PER_REPORT || tags.filter(existing => existing === tag).length >= (tag === null ? MAX_PROCESS_PHOTOS_PER_REPORT : 1)) {
    throw new HttpError(409, 'Slot foto dokumentasi sudah terisi. Muat ulang laporan.');
  }
  return tag;
}

export function declaredProgressPhotoSource(source: 'CAMERA' | 'GALLERY' | undefined) {
  return source === 'GALLERY' ? { source: 'GALLERY', locationBasis: 'UPLOAD_DEVICE', timestampBasis: 'UPLOAD_TIME' } : {};
}

/** Only an authorized report snapshot from the database can select the legacy
 * exact-retry path. The SQL wrapper still validates action, actor, evidence
 * fingerprint and committed timestamp under lock; this is not authorization. */
export function hasPersistedAttendance(
  report: { check_in_at?: unknown; check_out_at?: unknown },
  action: 'CHECK_IN' | 'CHECK_OUT',
): boolean {
  return action === 'CHECK_IN' ? report.check_in_at != null : report.check_out_at != null;
}

async function commitAttendanceForCaller(req: Request, action: 'CHECK_IN' | 'CHECK_OUT') {
  const evidence = readEvidence(req);
  validateAttendancePhotoSource(evidence.photoSource);
  const id = req.params.id;
  const report = await getReportOrThrow(id, req.user!.companyId!);
  assertOwnerOrAdmin(req.user!, report);
  if (action === 'CHECK_OUT') {
    requireCompletionSignatures(evidence, report);
    const phone = normalizePicPhone(evidence.customerPhone);
    if (!phone) throw new HttpError(400, PIC_PHONE_ERROR);
    evidence.customerPhone = phone;
    if (!evidence.customerName?.trim() || !/^\[STRICT_BLIND_PIC_REVIEW\] \[Rating: [1-5]\/5\](?: |$)/.test(evidence.customerFeedback ?? '')) {
      throw new HttpError(400, 'Nama PIC dan penilaian 1–5 bintang wajib diisi setelah tanda tangan.');
    }
  }
  const client = getCallerClient(req);
  const expectedTag = action === 'CHECK_IN' ? 'BEFORE' : 'AFTER';
  if (evidence.photoTag !== undefined && evidence.photoTag !== expectedTag) throw new HttpError(400, 'Label foto presensi tidak sesuai.');
  const { photoSource: _declaredSource, ...attendanceEvidence } = evidence;
  const p_evidence = action === 'CHECK_IN' ? {
    latitude: evidence.latitude, longitude: evidence.longitude, accuracy: evidence.accuracy,
    photoDataUrl: evidence.photoDataUrl, photoTag: expectedTag, notes: evidence.notes,
  } : { ...attendanceEvidence, photoTag: expectedTag, customerSignature: evidence.customerSignature ?? report.customer_signature,
    technicianSignature: evidence.technicianSignature ?? report.technician_signature };
  // Authenticate the same caller on both RPCs; no service role or direct write fallback.
  // An old SQL deployment may lack the challenge RPC. An enabled server will
  // reject a direct unbound payload, even if an older client uses this path.
  // A previously committed action needs the unchanged legacy retry payload;
  // issue_challenge correctly refuses already committed actions. Never fallback
  // to raw evidence after a failed challenge for a new action.
  let rpcEvidence: Record<string, unknown> = p_evidence;
  if (!hasPersistedAttendance(report, action)) {
    try {
      rpcEvidence = await prepareAttendancePayload(id, action, p_evidence,
        args => client.rpc('fieldwork_ah_issue_challenge', args));
    } catch {
      throw new HttpError(503, 'Pemeriksaan keamanan presensi belum tersedia. Ambil bukti baru atau hubungi Admin.');
    }
  }
  const { data, error } = await client.rpc('fieldwork_commit_attendance', { p_report_id: id, p_action: action, p_evidence: rpcEvidence });
  // RPC is atomic and exact-retry safe. No fallback or automatic retry.
  if (error?.code === '55000' && error.message === 'FIELDWORK_PROGRESS_PHOTOS_REQUIRED') {
    throw new HttpError(409, REQUIRED_WORK_PHOTOS_MESSAGE);
  }
  if (error || data !== id) throw new HttpError(error?.code === '42501' ? 403 : error?.code === '22023' ? 400 : 409,
    error?.code === '42501' ? 'Akses presensi ditolak.' : error?.code === '22023' ? 'Bukti presensi atau penilaian PIC tidak valid.' : 'Presensi belum terkonfirmasi. Muat ulang laporan.');
  const updated = await getReportOrThrow(id, req.user!.companyId!);
  assertOwnerOrAdmin(req.user!, updated);
  const workReport = await mapReportFull(updated, req.user!.role);
  const photoId = workReport.photos.find(photo => photo.photoType === action)?.id;
  if (!photoId || (action === 'CHECK_IN'
    ? !workReport.checkInAt || ['READY','DRAFT'].includes(workReport.status)
    : !workReport.checkOutAt || !workReport.customerSignature || !workReport.technicianSignature ||
      !['COMPLETED','FLAGGED','REVIEWED'].includes(workReport.status))) {
    throw new HttpError(409, 'Server menerima presensi, tetapi hasil belum dapat dikonfirmasi. Muat ulang laporan; jangan kirim ulang bukti.');
  }
  return { workReport, photoId };
}

const REPORT_JOIN_SELECT = `
  wr.*, p.project_name, p.client_name, p.address as project_address, p.latitude as project_latitude,
  p.longitude as project_longitude, p.radius as project_radius, p.scheduled_start_time, p.work_date, p.notes as project_notes,
  p.created_by as project_created_by, creator.role as project_creator_role, p.service_type, p.focus_target, p.target_focus, p.building_area_sqm, p.contract_type, p.warranty_months, p.next_service_date,
  u.name as executor_name, u.email as executor_email, u.role as executor_role, u.is_active as executor_is_active, u.company_id as executor_company_id
`;

workReportRouter.get(
  '/mine',
  requireRole(...FIELD_ROLES),
  asyncHandler(async (req, res) => {
    // Paginasi: default 100 laporan terbaru, maks 200 per halaman (?limit=&offset=).
    const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 100));
    const offset = Math.max(0, Number(req.query.offset) || 0);
    const rows = await query(
      `select ${REPORT_JOIN_SELECT}
       from work_reports wr
       join projects p on p.id = wr.project_id and p.company_id = wr.company_id
       left join users u on u.id = wr.executor_id and u.company_id = wr.company_id
       left join users creator on creator.id = p.created_by and creator.company_id = wr.company_id
       where wr.company_id = $2 and u.role::text = 'TEKNISI_LAPANGAN' and u.is_active and (
         wr.executor_id = $1 or (exists (
           select 1 from jsonb_array_elements(case when jsonb_typeof(wr.team_members) = 'array' then wr.team_members else '[]'::jsonb end) member
           where member->>'id' = $1::text and coalesce(member->>'isManual', 'false') = 'false'
         ))
       )
       order by wr.created_at desc
       limit $3 offset $4`,
      [req.user!.id, req.user!.companyId, limit, offset]
    );
    res.json({ workReports: await mapReportsBatch(rows, req.user!.role), limit, offset });
  })
);

workReportRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const report = await getReportOrThrow(req.params.id, req.user!.companyId!);
    assertOwnerOrAdmin(req.user!, report);
    const workReport = await mapReportFull(report, req.user!.role);
    res.json({ workReport: { ...workReport, customerFeedback: await readPicFeedbackForCaller(req, report.id) } });
  })
);

// Check-in/out share the authenticated Stage K transaction with the browser client.
workReportRouter.post(
  '/:id/check-in', requireRole(...FIELD_ROLES), upload.single('photo') as any,
  asyncHandler(async (req, res) => {
    res.status(201).json(await commitAttendanceForCaller(req, 'CHECK_IN'));
  }),
);

// PRD Section 16: progress documentation while WORKING. Optionally tagged
// BEFORE/AFTER so the gallery can show the infestation and the treated
// result side by side — a pest control client cares about this more than
// generic "progress" photos.
workReportRouter.post(
  '/:id/photos',
  requireRole(...FIELD_ROLES),
  upload.single('photo') as any,
  asyncHandler(async (req, res) => {
    const evidence = readEvidence(req);
    const report = await getReportOrThrow(req.params.id, req.user!.companyId!);
    assertOwnerOrAdmin(req.user!, report);
    if (report.status !== 'WORKING' || !report.check_in_at) {
      throw new HttpError(409, 'Dokumentasi progres hanya dapat ditambahkan saat status pekerjaan berlangsung.');
    }
    const [events, photos] = await Promise.all([
      query('select 1 from risk_events where work_report_id = $1 and event_type = $2', [report.id, 'PROVISIONAL_PIN']),
      query('select photo_type,photo_tag,metadata from documentation_photos where work_report_id=$1', [report.id]),
    ]);
    const photoTag = resolveProgressPhotoTag(photos.filter(photo => photo.photo_type === 'PROGRESS').map(photo => photo.photo_tag ?? null), evidence.photoTag);
    const reference = photos.find(photo => photo.photo_type === 'CHECK_IN')?.metadata;
    const pin = resolveProgressAnchor(report, events.length > 0, reference);
    const geo = isWithinRadius(evidence, pin, Number(reference?.referenceRadius || report.project_radius) || 100, evidence.accuracy);
    const client = getCallerClient(req);
    const { data, error } = await client.from('documentation_photos').insert({
      work_report_id: report.id, photo_type: 'PROGRESS', photo_tag: photoTag,
      storage_path: evidence.photoDataUrl, latitude: evidence.latitude, longitude: evidence.longitude,
      accuracy: evidence.accuracy, distance_to_project: geo.distance, is_within_radius: !pin.provisional && geo.isWithin,
      captured_at: new Date().toISOString(),
      metadata: { projectName: report.project_name, executorName: req.user!.name, caption: evidence.notes ?? null, provisional: pin.provisional, ...declaredProgressPhotoSource(evidence.photoSource) },
    }).select('id').maybeSingle();
    if (error || !data?.id) throw new HttpError(error?.code === '42501' ? 403 : 409, error?.code === '42501' ? 'Akses dokumentasi ditolak.' : 'Foto progres belum terkonfirmasi. Muat ulang laporan.');
    const updated = await getReportOrThrow(report.id, req.user!.companyId!);
    assertOwnerOrAdmin(req.user!, updated);
    res.status(201).json({ workReport: await mapReportFull(updated, req.user!.role) });
  })
);

const applicationMethods = ['SPRAYING', 'BAITING', 'DRILLING', 'TRENCHING', 'FOGGING', 'MISTING', 'DUSTING', 'GEL_INJECTION'] as const;

const treatmentSchema = z.object({
  applicationMethod: z.enum(applicationMethods),
  chemicalName: z.string().min(2, 'Nama bahan/produk wajib diisi.'),
  activeIngredient: z.string().optional(),
  dosage: z.string().min(1, 'Dosis/konsentrasi wajib diisi.'),
  treatmentAreaSqm: z.coerce.number().min(0).optional(),
  drillingPointsCount: z.coerce.number().int().min(0).optional(),
  fumigantType: z.string().optional(),
  gasConcentrationPpm: z.coerce.number().min(0).optional(),
  sealingStartedAt: z.string().optional(),
  aerationCompletedAt: z.string().optional(),
  safetyNotes: z.string().optional(),
  technicianNotes: z.string().optional(),
});

// Treatment form: what was actually applied. Separate from photo evidence
// because this is structured operational data (chemical, dosage, method),
// not a GPS-stamped snapshot — but it feeds directly into the risk engine
// at check-out (PRD-style extension for pest control compliance).
workReportRouter.put(
  '/:id/treatment',
  requireRole(...FIELD_ROLES),
  asyncHandler(async (req, res) => {
    const parsed = treatmentSchema.safeParse(req.body);
    if (!parsed.success) throw new HttpError(400, parsed.error.errors[0]?.message ?? 'Data treatment tidak valid.');

    const report = await getReportOrThrow(req.params.id, req.user!.companyId!);
    assertOwnerOrAdmin(req.user!, report);
    if (report.status !== 'WORKING' || !report.check_in_at) {
      throw new HttpError(409, 'Data treatment hanya dapat diisi selama pekerjaan berlangsung.');
    }

    const d = parsed.data;
    const client = getCallerClient(req);
    const { data, error } = await client.from('treatment_records').upsert({
      work_report_id: report.id, application_method: d.applicationMethod, chemical_name: d.chemicalName.trim(),
      active_ingredient: d.activeIngredient?.trim() || null, dosage: d.dosage.trim(), treatment_area_sqm: d.treatmentAreaSqm ?? null,
      drilling_points_count: d.drillingPointsCount ?? null, fumigant_type: d.fumigantType?.trim() || null,
      gas_concentration_ppm: d.gasConcentrationPpm ?? null, sealing_started_at: d.sealingStartedAt || null,
      aeration_completed_at: d.aerationCompletedAt || null, safety_notes: d.safetyNotes?.trim() || null,
      technician_notes: d.technicianNotes?.trim() || null, updated_at: new Date().toISOString(),
    }, { onConflict: 'work_report_id' }).select('work_report_id').maybeSingle();
    if (error || data?.work_report_id !== report.id) throw new HttpError(error?.code === '42501' ? 403 : 409, error?.code === '42501' ? 'Akses treatment ditolak.' : 'Treatment belum terkonfirmasi. Muat ulang laporan.');
    const updated = await getReportOrThrow(report.id, req.user!.companyId!);
    assertOwnerOrAdmin(req.user!, updated);
    res.json({ workReport: await mapReportFull(updated, req.user!.role) });
  })
);

workReportRouter.post(
  '/:id/check-out', requireRole(...FIELD_ROLES), upload.single('photo') as any,
  asyncHandler(async (req, res) => {
    res.json(await commitAttendanceForCaller(req, 'CHECK_OUT'));
  }),
);

// Atomic escalation uses the same authenticated RPC as the browser.
workReportRouter.post(
  '/:id/field-issue', requireRole(...FIELD_ROLES),
  asyncHandler(async (req, res) => {
    const body = z.object({ issueType: z.string().trim().min(1), note: z.string().trim().optional() }).safeParse(req.body);
    if (!body.success) throw new HttpError(400, 'Jenis kendala wajib diisi.');
    const report = await getReportOrThrow(req.params.id, req.user!.companyId!);
    assertOwnerOrAdmin(req.user!, report);
    const { data, error } = await getCallerClient(req).rpc('fieldwork_report_field_issue', {
      p_report_id: report.id, p_issue_type: body.data.issueType,
      p_note: body.data.note || 'Membutuhkan tindak lanjut koordinasi Admin/Supervisor.',
    });
    if (error || data !== report.id) throw new HttpError(error?.code === '42501' ? 403 : 409, error?.code === '42501' ? 'Akses laporan kendala ditolak.' : 'Kendala belum terkonfirmasi. Muat ulang laporan.');
    const updated = await getReportOrThrow(report.id, req.user!.companyId!);
    assertOwnerOrAdmin(req.user!, updated);
    const workReport = await mapReportFull(updated, req.user!.role);
    if (workReport.status !== 'FLAGGED' || !workReport.riskEvents.some(e => e.eventType === 'FIELD_ISSUE_ESCALATION')) {
      throw new HttpError(409, 'Status kendala belum terkonfirmasi. Muat ulang laporan.');
    }
    res.json({ workReport });
  }),
);

// Retire the privileged legacy HTTP mutation. Review is exclusively through
// the caller-scoped process_status_approval RPC in the shipped Fieldwork UI.
// Its hardened RUN-AB implementation must be verified separately on a clone.
workReportRouter.post(
  '/:id/review',
  requireRole(...ADMIN_ROLES),
  (_req, res) => {
    res.set('Cache-Control', 'no-store');
    res.status(410).json({ error: 'Gunakan menu Verifikasi Laporan di Fieldwork.' });
  }
);
