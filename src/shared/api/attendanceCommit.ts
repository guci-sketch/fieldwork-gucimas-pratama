import { requirePicPhone } from '../utils/picContact';
import { reportFailure, debugStep } from '@/shared/utils/fieldworkDiagnostics';
import { hasValidPicFeedback } from '@/widgets/executor/picReviewIntegrity';
import type { WorkReport } from '@/entities/types';
import type { EvidencePayload } from './workReports';
import { hasRequiredWorkPhotos, REQUIRED_WORK_PHOTOS_MESSAGE } from '@/shared/utils/galleryPhoto';
import { requireUsableLocation } from '@/shared/utils/locationEvidence';
import { prepareAttendancePayload, type AttendanceChallengeRpc } from './attendanceChallenge';

export type AttendanceAction = 'CHECK_IN' | 'CHECK_OUT';
export const MAX_EVIDENCE_DATA_URL = 8_000_000;
export const MAX_SIGNATURE_DATA_URL = 1_000_000;

/** UI must reload authoritative state and recapture rather than reuse uncertain attendance evidence. */
export class AttendanceStateUnknownError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AttendanceStateUnknownError';
  }
}

/** Validate encoding/size, not the authenticity of camera/GPS evidence. */
export function isEvidenceImage(value: unknown, maxLength = MAX_EVIDENCE_DATA_URL): value is string {
  return typeof value === 'string' && value.length > 32 && value.length <= maxLength &&
    value.slice(value.indexOf(',') + 1).length % 4 === 0 &&
    /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value);
}

export function requireOnlineEvidence(evidence: EvidencePayload): void {
  if (evidence.offlineReplay || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
    throw new Error('Bukti lokasi dan foto hanya dapat dikirim saat online. Hubungkan internet dan ambil bukti baru.');
  }
  requireUsableLocation(evidence);
  if (!(evidence.photoBlob instanceof Blob) || !evidence.photoBlob.size || !/^image\/(jpeg|png|webp)$/.test(evidence.photoBlob.type)) {
    throw new Error('Foto kamera yang valid wajib disertakan.');
  }
}

type Receipt = { data: unknown; error: { message: string } | null };
type AttendanceDeps = {
  fetchReport: (id: string) => Promise<WorkReport>;
  compress: (blob: Blob) => Promise<string>;
  ensureActor: () => void;
  challenge?: AttendanceChallengeRpc;
  rpc: (args: {
    p_report_id: string;
    p_action: AttendanceAction;
    p_evidence: Record<string, unknown>;
  }) => PromiseLike<Receipt>;
};

function committed(report: WorkReport, action: AttendanceAction): boolean {
  return action === 'CHECK_IN'
    ? Boolean(report.checkInAt && report.status !== 'READY' && report.status !== 'DRAFT')
    : Boolean(report.checkInAt && report.checkOutAt && ['COMPLETED', 'FLAGGED', 'REVIEWED'].includes(report.status));
}

function confirmed(report: WorkReport, action: AttendanceAction): boolean {
  return committed(report, action) && report.photos.some(photo => photo.photoType === action) &&
    (action !== 'CHECK_OUT' || (!!report.customerSignature && !!report.technicianSignature));
}

function recordedMessage(action: AttendanceAction): string {
  const label = action === 'CHECK_IN' ? 'Check-in' : 'Check-out';
  return `${label} sudah tercatat. Muat ulang laporan sebelum melanjutkan; jangan kirim ulang bukti.`;
}

/** One RPC owns time, Haversine, review, photo, and state. Never retry/fallback with direct table writes. */
export async function commitAttendance(
  id: string, action: AttendanceAction, evidence: EvidencePayload, deps: AttendanceDeps,
): Promise<WorkReport> {
  requireOnlineEvidence(evidence);
  deps.ensureActor();
  const current = await deps.fetchReport(id);
  deps.ensureActor();
  if (current.id !== id) throw new Error('Laporan yang dipilih berubah. Buka kembali tugas tersebut.');
  if (committed(current, action)) throw new AttendanceStateUnknownError(recordedMessage(action));
  if (action === 'CHECK_IN' && (current.status !== 'READY' || current.checkInAt)) {
    throw new Error('Check-in hanya dapat dilakukan pada tugas siap dikerjakan (READY).');
  }
  if (action === 'CHECK_OUT' && (current.status !== 'WORKING' || !current.checkInAt || current.checkOutAt)) {
    throw new Error('Check-out hanya dapat dilakukan setelah check-in yang tersimpan.');
  }

  if (action === 'CHECK_OUT' && !hasRequiredWorkPhotos(current.photos)) {
    throw new Error(REQUIRED_WORK_PHOTOS_MESSAGE);
  }

  const expectedTag = action === 'CHECK_IN' ? 'BEFORE' : 'AFTER';
  if (evidence.photoTag && evidence.photoTag !== expectedTag) throw new Error('Label foto presensi tidak sesuai.');
  const customerSignature = evidence.customerSignature ?? current.customerSignature;
  const technicianSignature = evidence.technicianSignature ?? current.technicianSignature;
  if (action === 'CHECK_OUT') {
    if (!isEvidenceImage(customerSignature, MAX_SIGNATURE_DATA_URL)) throw new Error('Tanda tangan PIC yang valid wajib tersedia.');
    if (!isEvidenceImage(technicianSignature, MAX_SIGNATURE_DATA_URL)) throw new Error('Tanda tangan teknisi yang valid wajib tersedia.');
    if (!evidence.customerName?.trim() || !hasValidPicFeedback(evidence.customerFeedback)) throw new Error('Nama PIC dan penilaian 1–5 bintang wajib diisi setelah tanda tangan.');
  }
  const customerPhone = action === 'CHECK_OUT' ? requirePicPhone(evidence.customerPhone) : undefined;
  const photoDataUrl = await deps.compress(evidence.photoBlob);
  if (!isEvidenceImage(photoDataUrl)) throw new Error('Foto tidak valid atau terlalu besar.');
  deps.ensureActor();
  requireOnlineEvidence(evidence);
  // Never forward capturedAt/offlineReplay/validity/status/client score.
  const payload: Record<string, unknown> = {
    latitude: evidence.latitude, longitude: evidence.longitude, accuracy: evidence.accuracy,
    photoDataUrl, photoTag: expectedTag, notes: evidence.notes,
    ...(action === 'CHECK_OUT' ? {
      customerName: evidence.customerName, customerPhone,
      customerFeedback: evidence.customerFeedback, customerSignature, technicianSignature,
    } : {}),
  };

  const rpcPayload = await prepareAttendancePayload(id, action, payload, deps.challenge, deps.ensureActor);
  deps.ensureActor();
  requireOnlineEvidence(evidence);
  debugStep('ATTENDANCE_' + action, 'start');
  let receipt: Receipt | undefined;
  let failed = false;
  try {
    receipt = await deps.rpc({ p_report_id: id, p_action: action, p_evidence: rpcPayload });
  } catch (error) {
    reportFailure('ATTENDANCE_' + action + '_RPC', error, 'Presensi belum terkonfirmasi.');
    failed = true; // Response lost: reconcile safely instead of blindly repeating mutation.
  }
  deps.ensureActor();
  const receiptFailure = receipt?.error ? reportFailure('ATTENDANCE_' + action + '_RPC', receipt.error, 'Presensi belum terkonfirmasi. Muat ulang laporan sebelum mencoba lagi.') : null;
  const acknowledged = !failed && !receipt?.error && receipt?.data === id;
  let refreshed: WorkReport | undefined;
  try {
    const row = await deps.fetchReport(id);
    if (row.id === id) refreshed = row;
  } catch { /* report unavailable; never infer a new successful commit */ }
  deps.ensureActor();
  if (acknowledged && refreshed && confirmed(refreshed, action)) { debugStep('ATTENDANCE_' + action,'success'); return refreshed; }
  if (refreshed && committed(refreshed, action)) throw new AttendanceStateUnknownError(recordedMessage(action));
  if (acknowledged) throw new AttendanceStateUnknownError('Server menerima presensi, tetapi laporan belum dapat dikonfirmasi. Muat ulang; jangan kirim ulang bukti dahulu.');
  throw new AttendanceStateUnknownError(receipt?.error
    ? `Presensi belum terkonfirmasi. Muat ulang laporan sebelum mencoba lagi. (Kode: ${receiptFailure?.code})`
    : 'Hasil presensi belum terkonfirmasi. Periksa jaringan dan muat ulang laporan sebelum mencoba lagi.');
}
