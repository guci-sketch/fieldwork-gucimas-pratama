import { nullableRecordedNumber, nullableRecordedBoolean, recordedScheduleTime, creatorAnchorVerification } from '@/shared/utils/reportEvidenceMapping';
import { reportExecutorLabel } from '@/shared/utils/reportPresentation';
import { progressPhotoSourceMetadata, validateProgressPhotoSlot, MAX_PHOTOS_PER_REPORT, MAX_PROGRESS_PHOTOS_PER_REPORT, type ProgressPhotoSource } from '@/shared/utils/galleryPhoto';
import { reportFailure, debugStep } from '@/shared/utils/fieldworkDiagnostics';
import { loadScopedPicFeedback } from './picFeedbackAccess';
import { supabase, createActorSupabaseClient } from '@/shared/lib/supabase';
import { useAuthStore } from '@/app/store/authStore';
import { calculatePreciseDistanceMeters, isWithinRadius } from '@/shared/utils/geo';
import { hasProvisionalReportAnchor, isUsableLocation } from '@/shared/utils/locationEvidence';
import { commitAttendance, isEvidenceImage, requireOnlineEvidence, type AttendanceAction } from './attendanceCommit';
import { isAssignedTechnician } from '@/shared/utils/taskAccess';
import { mapDbProject } from './projects';
import { collectTechnicianTaskBundle, TaskSyncError, taskSyncError, teamMemberContainment, type TaskBundle } from './taskSync';
import {
  ApplicationMethod,
  ContractType,
  DocumentationPhoto,
  PhotoTag,
  PhotoType,
  RiskEvent,
  RiskLevel,
  ServiceType,
  TreatmentRecord,
  WorkReport,
  WorkReportStatus,
} from '@/entities/types';

export { AttendanceStateUnknownError } from './attendanceCommit';

export { MAX_PHOTOS_PER_REPORT, MAX_PROGRESS_PHOTOS_PER_REPORT } from '@/shared/utils/galleryPhoto';

export interface EvidencePayload {
  photoBlob: Blob;
  capturedAt?: string;
  offlineReplay?: boolean;
  latitude: number;
  longitude: number;
  accuracy: number;
  notes?: string;
  photoTag?: PhotoTag;
  photoSource?: ProgressPhotoSource;
  customerName?: string;
  customerPhone?: string;
  customerFeedback?: string;
  customerSignature?: string;
  technicianSignature?: string;
}

export interface TeamMemberEntry {
  id?: string;
  name: string;
  role?: string;
  isManual?: boolean;
}

export interface TreatmentInput {
  applicationMethod: ApplicationMethod;
  chemicalName: string;
  teamMembers?: TeamMemberEntry[];
  activeIngredient?: string;
  dosage: string;
  treatmentAreaSqm?: number;
  drillingPointsCount?: number;
  fumigantType?: string;
  gasConcentrationPpm?: number;
  sealingStartedAt?: string;
  aerationCompletedAt?: string;
  safetyNotes?: string;
  technicianNotes?: string;
}

/**
 * Kompresi foto dokumentasi di sisi klien (Canvas -> WebP / JPEG q=0.62, maks lebar 960px)
 * Memangkas ukuran foto dari ~1.5-3 MB menjadi ~35-65 KB (hemat ~95% Database Storage & Egress Supabase Free Tier).
 */
async function compressBlobToDataUrl(blob: Blob, maxWidth = 960, quality = 0.62): Promise<string> {
  if (typeof document === 'undefined' || typeof createImageBitmap === 'undefined') {
    return blobToDataUrl(blob);
  }
  try {
    const bitmap = await createImageBitmap(blob);
    const scale = bitmap.width > maxWidth ? maxWidth / bitmap.width : 1;
    const targetW = Math.max(1, Math.round(bitmap.width * scale));
    const targetH = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      bitmap.close();
      return blobToDataUrl(blob);
    }
    ctx.drawImage(bitmap, 0, 0, targetW, targetH);
    bitmap.close();

    // Utamakan WebP (lebih kecil 25-35% dari JPEG), fallback ke JPEG jika browser tidak mendukung
    const webpUrl = canvas.toDataURL('image/webp', quality);
    if (webpUrl.startsWith('data:image/webp')) {
      return webpUrl;
    }
    return canvas.toDataURL('image/jpeg', quality);
  } catch {
    return blobToDataUrl(blob);
  }
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export function mapDbWorkReportFull(row: any): WorkReport {
  const proj = row.projects || {};
  const exec = row.users || {};
  const trRaw = Array.isArray(row.treatment_records) ? row.treatment_records[0] : row.treatment_records;
  const photosRaw: any[] = Array.isArray(row.documentation_photos) ? row.documentation_photos : [];
  const eventsRaw: any[] = Array.isArray(row.risk_events) ? row.risk_events : [];

  const treatmentRecord: TreatmentRecord | null = trRaw
    ? {
        applicationMethod: trRaw.application_method as ApplicationMethod,
        chemicalName: trRaw.chemical_name,
        activeIngredient: trRaw.active_ingredient ?? null,
        dosage: trRaw.dosage,
        treatmentAreaSqm: trRaw.treatment_area_sqm != null ? Number(trRaw.treatment_area_sqm) : null,
        drillingPointsCount: trRaw.drilling_points_count != null ? Number(trRaw.drilling_points_count) : null,
        fumigantType: trRaw.fumigant_type ?? null,
        gasConcentrationPpm: trRaw.gas_concentration_ppm != null ? Number(trRaw.gas_concentration_ppm) : null,
        sealingStartedAt: trRaw.sealing_started_at ?? null,
        aerationCompletedAt: trRaw.aeration_completed_at ?? null,
        safetyNotes: trRaw.safety_notes ?? null,
        technicianNotes: trRaw.technician_notes ?? null,
      }
    : null;

  const photos: DocumentationPhoto[] = photosRaw
    .filter(p => !p.purged_at)
    .map(p => ({
      id: p.id,
      photoType: p.photo_type as PhotoType,
      photoTag: (p.photo_tag as PhotoTag) ?? null,
      latitude: nullableRecordedNumber(p.latitude),
      longitude: nullableRecordedNumber(p.longitude),
      accuracy: nullableRecordedNumber(p.accuracy),
      distanceToProject: nullableRecordedNumber(p.distance_to_project),
      isWithinRadius: nullableRecordedBoolean(p.is_within_radius),
      capturedAt: p.captured_at || p.created_at,
      metadata: p.metadata || {},
      purgedAt: p.purged_at ?? null,
      url: isEvidenceImage(p.storage_path)
        ? p.storage_path
        : `/api/photos/${p.id}/file`,
    }));

  const riskEvents: RiskEvent[] = eventsRaw.map(ev => ({
    id: ev.id,
    eventType: ev.event_type,
    points: Number(ev.points ?? 0),
    severity: (ev.severity || 'LOW') as RiskEvent['severity'],
    title: ev.title || '',
    description: ev.description || '',
    expectedValue: ev.expected_value ?? null,
    actualValue: ev.actual_value ?? null,
    createdAt: ev.created_at,
  }));

  return {
    id: row.id,
    projectId: row.project_id,
    projectName: proj.project_name || 'Proyek Lapangan',
    clientName: proj.client_name || row.customer_name || '',
    projectAddress: proj.address || '',
    projectLatitude: Number(proj.latitude ?? 0),
    projectLongitude: Number(proj.longitude ?? 0),
    projectRadius: Number(proj.radius ?? 100),
    workDate: typeof proj.work_date === 'string' ? proj.work_date.slice(0, 10) : null,
    workNotes: proj.notes ?? row.notes ?? null,
    scheduledStartTime: recordedScheduleTime(proj.scheduled_start_time),
    projectAnchorVerification: creatorAnchorVerification(proj.created_by, row.projectCreatorRole),
    serviceType: (proj.service_type || 'GENERAL_PEST_CONTROL') as ServiceType,
    focusTarget: proj.focus_target ?? null,
    targetFocus: Array.isArray(proj.target_focus) ? proj.target_focus : [],
    buildingAreaSqm: proj.building_area_sqm != null ? Number(proj.building_area_sqm) : null,
    contractType: (proj.contract_type || 'ONE_TIME') as ContractType,
    warrantyMonths: Number(proj.warranty_months ?? 0),
    nextServiceDate: proj.next_service_date ?? null,
    executorId: row.executor_id || '',
    executorRole: exec.role || null,
    executorName: reportExecutorLabel(row.executor_id, exec.name),
    executorEmail: exec.email || '',
    status: (row.status || 'READY') as WorkReportStatus,
    checkInAt: row.check_in_at ?? null,
    checkInLatitude: row.check_in_latitude != null ? Number(row.check_in_latitude) : null,
    checkInLongitude: row.check_in_longitude != null ? Number(row.check_in_longitude) : null,
    checkInAccuracy: row.check_in_accuracy != null ? Number(row.check_in_accuracy) : null,
    checkInDistance: row.check_in_distance != null ? Number(row.check_in_distance) : null,
    checkInValid: row.check_in_valid ?? null,
    checkOutAt: row.check_out_at ?? null,
    checkOutLatitude: row.check_out_latitude != null ? Number(row.check_out_latitude) : null,
    checkOutLongitude: row.check_out_longitude != null ? Number(row.check_out_longitude) : null,
    checkOutAccuracy: row.check_out_accuracy != null ? Number(row.check_out_accuracy) : null,
    checkOutDistance: row.check_out_distance != null ? Number(row.check_out_distance) : null,
    checkOutValid: row.check_out_valid ?? null,
    durationSeconds: row.duration_seconds != null ? Number(row.duration_seconds) : null,
    riskScore: Number(row.risk_score ?? 0),
    riskLevel: (row.risk_level || 'NORMAL') as RiskLevel,
    riskEvents,
    treatmentRecord,
    reviewedBy: row.reviewed_by ?? null,
    reviewedAt: row.reviewed_at ?? null,
    reviewNotes: row.review_notes ?? null,
    customerName: row.customer_name ?? null,
    customerPhone: row.customer_phone ?? null,
    customerFeedback: null, // Legacy column intentionally ignored; Admin detail loads authorized private RPC.
    customerSignature: row.customer_signature ?? null,
    technicianSignature: row.technician_signature ?? null,
    technicianSignedAt: row.technician_signed_at ?? null,
    notes: row.notes ?? proj.notes ?? null,
    teamMembers: Array.isArray(row.team_members) ? row.team_members : [],
    photos,
    createdAt: row.created_at,
    updatedAt: row.updated_at || row.created_at,
  };
}

// All roles exclude legacy PIC feedback from table reads. Only Admin detail invokes scoped RPC.
const REPORT_COLUMNS = `
  id, company_id, project_id, executor_id, status,
  check_in_at, check_in_latitude, check_in_longitude, check_in_accuracy, check_in_distance, check_in_valid,
  check_out_at, check_out_latitude, check_out_longitude, check_out_accuracy, check_out_distance, check_out_valid,
  duration_seconds, risk_score, risk_level, reviewed_by, reviewed_at, review_notes,
  customer_name, customer_phone, notes, team_members, created_at, updated_at,
  projects(*),
  users!work_reports_executor_id_fkey(id, name, email, role, is_active, company_id),
  treatment_records(*),
  risk_events(*)
`;
const selectFull = `${REPORT_COLUMNS}, customer_signature, technician_signature, technician_signed_at, documentation_photos(*)`;
const selectList = `${REPORT_COLUMNS}, documentation_photos(id, photo_type, photo_tag, latitude, longitude, accuracy, distance_to_project, is_within_radius, captured_at, created_at, purged_at, metadata)`;

type Actor = Awaited<ReturnType<typeof getActor>>;
function actorScope(state: ReturnType<typeof useAuthStore.getState>) {
  return [state.user?.uid, state.user?.role, state.user?.isActive,
    state.user?.role === 'MASTER_SUPER_ADMIN' ? state.activeCompanyId : state.user?.companyId].join(':');
}
let actorEpoch = 0;
useAuthStore.subscribe((next, prev) => {
  if (actorScope(next) !== actorScope(prev)) actorEpoch++;
});
export async function getActor() {
  const st = useAuthStore.getState();
  const user = st.user;
  const epoch = actorEpoch;
  const companyId = user?.role === 'MASTER_SUPER_ADMIN' ? st.activeCompanyId : user?.companyId;
  if (!user || !user.isActive || !companyId) throw new Error('Sesi pengguna atau perusahaan tidak ditemukan.');
  const ensureActor = () => {
    const next = useAuthStore.getState();
    if (epoch !== actorEpoch || !next.user || !next.user.isActive || next.user.uid !== user.uid || next.user.role !== user.role ||
        (next.user.role === 'MASTER_SUPER_ADMIN' ? next.activeCompanyId : next.user.companyId) !== companyId) {
      throw new Error('Sesi pengguna berubah. Buka kembali tugas dengan akun yang sesuai.');
    }
  };
  const { data, error } = await supabase.auth.getSession();
  ensureActor();
  if (error || !data.session || data.session.user.id !== user.uid) throw new Error('Sesi tidak valid. Silakan masuk kembali.');
  return { user, companyId, ensureActor, client: createActorSupabaseClient(data.session.access_token) };
}

/** Resolve project creator roles using the already scoped caller. Missing/inaccessible
 * profiles stay UNKNOWN: client preview cannot declare radius validation on that basis. */
async function hydrateCreatorRoles(rows: any[], actor: Actor): Promise<any[]> {
  const roles = new Map<string,string>();
  roles.set(actor.user.uid, actor.user.role);
  const missing = new Set<string>();
  for (const row of rows) {
    const project = row.projects;
    if (project?.company_id !== actor.companyId || typeof project.created_by !== 'string') continue;
    const executor = row.users;
    if (executor?.id === project.created_by && executor.company_id === actor.companyId && typeof executor.role === 'string') {
      roles.set(executor.id,executor.role);
    }
    if (!roles.has(project.created_by)) missing.add(project.created_by);
  }
  const ids = [...missing].filter(id => !roles.has(id));
  for (let i=0; i<ids.length; i+=100) {
    actor.ensureActor();
    try {
      const {data,error} = await actor.client.from('users').select('id,role,company_id').eq('company_id',actor.companyId).in('id',ids.slice(i,i+100));
      actor.ensureActor();
      if (error) {
        reportFailure('PROJECT_CREATOR_ROLE',error,'Status verifikasi pin belum dapat dipastikan.');
        continue;
      }
      for (const u of data || []) if (u.company_id === actor.companyId && typeof u.role === 'string') roles.set(u.id,u.role);
    } catch (error) {
      actor.ensureActor();
      reportFailure('PROJECT_CREATOR_ROLE',error,'Status verifikasi pin belum dapat dipastikan.');
    }
  }
  actor.ensureActor();
  return rows.map(row => ({...row,projectCreatorRole: row.projects?.company_id === actor.companyId ? roles.get(row.projects?.created_by) : undefined}));
}

async function loadReport(id: string, actor: Actor): Promise<WorkReport> {
  actor.ensureActor();
  const { data, error } = await actor.client.from('work_reports')
    .select(selectFull)
    .eq('id', id).eq('company_id', actor.companyId).single();
  actor.ensureActor();
  if (error || !data || (data as any).id !== id || (data as any).projects?.company_id !== actor.companyId) {
    throw new Error(reportFailure('WORK_REPORT_DETAIL', error ?? new Error('Invalid scoped report'), 'Laporan kerja tidak dapat dimuat. Periksa tugas dan perusahaan aktif.').message);
  }
  const [hydrated] = await hydrateCreatorRoles([data], actor);
  const report = mapDbWorkReportFull(hydrated);
  const executor = (data as any).users;
  if (actor.user.role === 'TEKNISI_LAPANGAN' &&
      (!isAssignedTechnician(report, actor.user.uid) || executor?.role !== 'TEKNISI_LAPANGAN' ||
      executor?.is_active !== true || executor?.company_id !== actor.companyId)) {
    throw new Error('Tugas belum ditetapkan kepada Anda. Hubungi Admin.');
  }
  try {
    report.customerFeedback = await loadScopedPicFeedback(actor.user.role, {
      ensureActor: actor.ensureActor,
      read: () => actor.client.rpc('fieldwork_read_pic_feedback', { p_report_id: id }),
    });
  } catch (error) {
    throw new Error(reportFailure('PIC_FEEDBACK_READ', error, 'Penilaian pelanggan belum dapat dimuat. Periksa izin dan konfigurasi database, lalu coba lagi.').message);
  }
  actor.ensureActor();
  return report;
}

/**
 * Mengambil laporan; teknisi hanya meminta tugas penanggung jawab atau anggota tim.
 * Filter ini bukan pengganti RLS database.
 */
export async function fetchMyTasksBundle(): Promise<TaskBundle> {
  const actor = await getActor().catch(error => { throw taskSyncError('session', error); });
  const { user, companyId, client, ensureActor } = actor;
  const uid = user.uid;
  const ensureTaskActor = () => {
    try { ensureActor(); }
    catch { throw new TaskSyncError('session', 'SESSION_CHANGED'); }
  };
  const isTechnician = user.role === 'TEKNISI_LAPANGAN';
  // Stable pagination avoids truncating Arsip after the first 60 reports.
  const pageSize = 200;
  const loadPages = async (filter: 'owner' | 'team' | 'all') => {
    const stage = filter === 'all' ? 'reports' : filter;
    try {
      const rows: any[] = [];
      for (let offset = 0; ; offset += pageSize) {
        ensureTaskActor();
        let query = client.from('work_reports').select(selectList)
          .eq('company_id', companyId).order('created_at', { ascending: false }).order('id', { ascending: false });
        if (filter === 'owner') query = query.eq('executor_id', uid);
        if (filter === 'team') query = query.contains('team_members', teamMemberContainment(uid));
        const { data, error, status } = await query.range(offset, offset + pageSize - 1);
        ensureTaskActor();
        if (error) throw taskSyncError(stage, error, status);
        rows.push(...(data || []));
        if ((data || []).length < pageSize) return rows;
      }
    } catch (error) {
      throw taskSyncError(stage, error);
    }
  };
  let bundle: TaskBundle;
  if (isTechnician) {
    const [ownerRows, teamRows] = await Promise.all([loadPages('owner'), loadPages('team')]);
    ensureTaskActor();
    try {
      const scoped = await hydrateCreatorRoles([...ownerRows, ...teamRows], actor);
      bundle = collectTechnicianTaskBundle(scoped, uid, companyId, mapDbWorkReportFull, mapDbProject);
    } catch (error) {
      throw taskSyncError('validation', error);
    }
  } else {
    const rows = await hydrateCreatorRoles((await loadPages('all')).filter(row => row.projects?.company_id === companyId), actor);
    bundle = { reports: rows.map(mapDbWorkReportFull), projects: [...new Map(rows.map(row => [row.project_id, mapDbProject(row.projects)])).values()] };
  }

  // Urutkan tugas penanggung jawab di atas tugas anggota tim bila status sama.
  bundle.reports.sort((a, b) => {
    const aMine = a.executorId === uid ? 1 : 0;
    const bMine = b.executorId === uid ? 1 : 0;
    if (aMine !== bMine && a.status === b.status) return bMine - aMine;
    const dateA = a.workDate || a.createdAt || '';
    const dateB = b.workDate || b.createdAt || '';
    return dateB.localeCompare(dateA);
  });
  ensureTaskActor();
  return bundle;
}

/** Compatibility wrapper for callers that need only reports. */
export async function fetchMyWorkReports(): Promise<WorkReport[]> {
  return (await fetchMyTasksBundle()).reports;
}

export async function fetchWorkReport(id: string): Promise<WorkReport> {
  return loadReport(id, await getActor());
}

/** Existing reports only. Creation/claim is an explicit project assignment workflow. */
export async function ensureWorkReportForProject(projectId: string): Promise<WorkReport> {
  const actor = await getActor();
  const { data, error } = await actor.client.from('work_reports').select('id')
    .eq('project_id', projectId).eq('company_id', actor.companyId).maybeSingle();
  actor.ensureActor();
  if (error || !data) throw new Error(error?.message || 'Tugas belum ditetapkan. Gunakan alur penugasan atau ambil tugas.');
  return loadReport(data.id, actor);
}

async function attendance(reportId: string, action: AttendanceAction, evidence: EvidencePayload): Promise<WorkReport> {
  if (evidence.photoSource === 'GALLERY') throw new Error('Presensi memerlukan foto baru dari kamera.');
  requireOnlineEvidence(evidence);
  const actor = await getActor();
  if (actor.user.role !== 'TEKNISI_LAPANGAN') throw new Error('Hanya teknisi yang dapat melakukan presensi.');
  return commitAttendance(reportId, action, evidence, {
    fetchReport: id => loadReport(id, actor),
    compress: compressBlobToDataUrl,
    ensureActor: actor.ensureActor,
    challenge: args => actor.client.rpc('fieldwork_ah_issue_challenge', args),
    rpc: args => actor.client.rpc('fieldwork_commit_attendance', args),
  });
}

export async function checkIn(reportId: string, evidence: EvidencePayload): Promise<WorkReport> {
  return attendance(reportId, 'CHECK_IN', evidence);
}

export async function addProgressPhoto(reportId: string, evidence: EvidencePayload): Promise<WorkReport> {
  requireOnlineEvidence(evidence);
  const actor = await getActor();
  if (actor.user.role !== 'TEKNISI_LAPANGAN') throw new Error('Hanya teknisi yang dapat mengunggah foto progres.');
  const current = await loadReport(reportId, actor);
  if (current.status !== 'WORKING' || !current.checkInAt) throw new Error('Foto progres hanya dapat ditambahkan ketika pekerjaan berlangsung.');
  if (current.photos.filter(p => p.photoType === 'PROGRESS').length >= MAX_PROGRESS_PHOTOS_PER_REPORT) {
    throw new Error('Batas foto progres telah tercapai.');
  }
  if (current.photos.length >= MAX_PHOTOS_PER_REPORT) throw new Error('Batas foto laporan telah tercapai.');
  const photoTag = validateProgressPhotoSlot(current.photos.filter(p => p.photoType === 'PROGRESS').map(p => p.photoTag ?? null), evidence.photoTag);
  const reference = current.photos.find(photo => photo.photoType === 'CHECK_IN')?.metadata as Record<string, unknown> | undefined;
  const hasCapturedReference = isUsableLocation(reference?.referenceLat, reference?.referenceLon, 1);
  const provisional = hasProvisionalReportAnchor(current);
  const targetLat = provisional ? current.checkInLatitude : hasCapturedReference ? Number(reference?.referenceLat) : current.projectLatitude;
  const targetLng = provisional ? current.checkInLongitude : hasCapturedReference ? Number(reference?.referenceLon) : current.projectLongitude;
  const radius = typeof reference?.referenceRadius === 'number' && reference.referenceRadius > 0 ? reference.referenceRadius : current.projectRadius;
  if (!isUsableLocation(targetLat, targetLng, 1)) throw new Error('Referensi lokasi laporan belum valid. Hubungi Admin.');
  const dist = Math.round(calculatePreciseDistanceMeters(evidence.latitude, evidence.longitude, targetLat!, targetLng!) * 100) / 100;
  const valid = !provisional && isWithinRadius(evidence.latitude, evidence.longitude, targetLat!, targetLng!, radius, evidence.accuracy);
  const dataUrl = await compressBlobToDataUrl(evidence.photoBlob);
  if (!isEvidenceImage(dataUrl)) throw new Error('Foto tidak valid atau terlalu besar.');
  actor.ensureActor();
  requireOnlineEvidence(evidence);
  const { error, data } = await actor.client.from('documentation_photos').insert({
    work_report_id: reportId,
    photo_type: 'PROGRESS',
    photo_tag: photoTag,
    storage_path: dataUrl,
    latitude: evidence.latitude,
    longitude: evidence.longitude,
    accuracy: evidence.accuracy,
    distance_to_project: dist,
    is_within_radius: valid,
    captured_at: new Date().toISOString(),
    metadata: { projectName: current.projectName, executorName: actor.user.name, caption: evidence.notes ?? null, provisional, ...progressPhotoSourceMetadata(evidence.photoSource) },
  }).select('id').maybeSingle();
  actor.ensureActor();
  if (error || !data?.id) throw new Error(error?.message || 'Foto progres belum terkonfirmasi. Muat ulang laporan.');
  return loadReport(reportId, actor);
}

export async function checkOut(reportId: string, evidence: EvidencePayload): Promise<WorkReport> {
  return attendance(reportId, 'CHECK_OUT', evidence);
}

export async function submitTreatment(reportId: string, input: TreatmentInput): Promise<WorkReport> {
  const actor = await getActor();
  if (input.teamMembers) throw new Error('Atur anggota tim melalui penugasan Admin, bukan melalui lembar treatment.');
  if (actor.user.role !== 'TEKNISI_LAPANGAN') throw new Error('Hanya teknisi yang ditugaskan dapat mengisi lembar treatment.');
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new Error('Simpan sebagai draf lokal dan hubungkan internet sebelum mengirim treatment.');
  if (typeof input.chemicalName !== 'string' || input.chemicalName.trim().length < 2 ||
      typeof input.dosage !== 'string' || !input.dosage.trim()) {
    throw new Error('Nama bahan dan dosis treatment wajib diisi sesuai hasil pekerjaan.');
  }
  if ([input.treatmentAreaSqm, input.drillingPointsCount, input.gasConcentrationPpm].some(value =>
    value != null && (typeof value !== 'number' || !Number.isFinite(value) || value < 0)) ||
    (input.drillingPointsCount != null && !Number.isInteger(input.drillingPointsCount))) {
    throw new Error('Nilai pengukuran atau jumlah titik treatment tidak valid.');
  }
  const current = await loadReport(reportId, actor);
  if (current.status !== 'WORKING' || !current.checkInAt) throw new Error('Treatment hanya dapat diisi selama pekerjaan berlangsung.');
  actor.ensureActor();
  const payload = {
    work_report_id: reportId,
    application_method: input.applicationMethod,
    chemical_name: input.chemicalName.trim(),
    active_ingredient: input.activeIngredient ?? null,
    dosage: input.dosage.trim(),
    treatment_area_sqm: input.treatmentAreaSqm ?? null,
    drilling_points_count: input.drillingPointsCount ?? null,
    fumigant_type: input.fumigantType ?? null,
    gas_concentration_ppm: input.gasConcentrationPpm ?? null,
    sealing_started_at: input.sealingStartedAt ?? null,
    aeration_completed_at: input.aerationCompletedAt ?? null,
    safety_notes: input.safetyNotes ?? null,
    technician_notes: input.technicianNotes ?? null,
    updated_at: new Date().toISOString(),
  };

  const { error, data } = await actor.client
    .from('treatment_records')
    .upsert(payload, { onConflict: 'work_report_id' }).select('work_report_id').maybeSingle();
  actor.ensureActor();
  if (error || data?.work_report_id !== reportId) throw new Error(reportFailure('TREATMENT_SAVE',error ?? new Error('Missing receipt'),'Treatment belum terkonfirmasi. Muat ulang laporan.').message);
  debugStep('TREATMENT_SAVE','success');
  return loadReport(reportId, actor);
}

export async function updateWorkReportTeam(reportId: string, teamMembers: TeamMemberEntry[]): Promise<WorkReport> {
  const actor = await getActor();
  if (!['ADMIN', 'SUPERADMIN', 'MASTER_SUPER_ADMIN'].includes(actor.user.role)) throw new Error('Perubahan anggota tim hanya dapat dilakukan oleh Admin.');
  await loadReport(reportId, actor);
  actor.ensureActor();
  const { data, error } = await actor.client.from('work_reports')
    .update({ team_members: teamMembers, updated_at: new Date().toISOString() })
    .eq('id', reportId).eq('company_id', actor.companyId).select('id').maybeSingle();
  actor.ensureActor();
  if (error || data?.id !== reportId) throw new Error(error?.message || 'Tim belum tersimpan. Periksa akses tugas.');
  return loadReport(reportId, actor);
}

export type { TreatmentRecord };

export async function reportFieldIssueToDb(reportId: string, issueType: string, note: string): Promise<void> {
  if (!reportId || !issueType.trim()) throw new Error('Laporan dan jenis kendala wajib diisi.');
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new Error('Hubungkan internet sebelum melaporkan kendala lapangan.');
  const actor = await getActor();
  if (actor.user.role !== 'TEKNISI_LAPANGAN') throw new Error('Hanya teknisi yang dapat melaporkan kendala lapangan.');
  const current = await loadReport(reportId, actor);
  if (!['READY', 'WORKING', 'FLAGGED'].includes(current.status)) throw new Error('Kendala tidak dapat dilaporkan pada status saat ini.');
  actor.ensureActor();
  const { data, error } = await actor.client.rpc('fieldwork_report_field_issue', {
    p_report_id: reportId,
    p_issue_type: issueType.trim(),
    p_note: note.trim() || 'Membutuhkan tindak lanjut koordinasi Admin/Supervisor.',
  });
  actor.ensureActor();
  if (error || data !== reportId) throw new Error(error?.message || 'Kendala belum terkonfirmasi. Muat ulang laporan.');
  const updated = await loadReport(reportId, actor);
  if (updated.status !== 'FLAGGED' || !updated.riskEvents.some(e => e.eventType === 'FIELD_ISSUE_ESCALATION')) {
    throw new Error('Status kendala belum terkonfirmasi. Muat ulang laporan.');
  }
}
