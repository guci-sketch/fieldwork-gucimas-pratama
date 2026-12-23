import type { DocumentationPhoto, WorkReport } from '@/entities/types';
import { resolveReportCategoryMode } from '@/shared/lib/permenkesRecapEngine';

import { DOC_TIMEZONE } from '@/shared/lib/quotationConfig';

const SAFE_FILENAME_CHARS = /[^\p{L}\p{N}]+/gu;

export function sanitizePdfSegment(raw: string): string {
  const cleaned = raw.replace(SAFE_FILENAME_CHARS, '_').replace(/^_+|_+$/g, '');
  return cleaned || 'Laporan';
}

export function formatShortWoTag(reportId: string): string {
  let hash = 0;
  for (let i = 0; i < reportId.length; i += 1) {
    hash = (hash * 31 + reportId.charCodeAt(i)) % 10000;
  }
  return `WO-${String(Math.abs(hash)).padStart(4, '0')}`;
}

/**
 * Builds a deterministic, filesystem-safe offline PDF filename distinguishing
 * Anti Rayap vs Pest Control reports.
 */
export function buildReportPdfFilename(
  report: Pick<WorkReport, 'id' | 'serviceType' | 'clientName' | 'projectName' | 'checkOutAt' | 'checkInAt' | 'createdAt' | 'status'>
): string {
  const isTermite = resolveReportCategoryMode(report.serviceType) === 'AR';
  const prefix = isTermite ? 'Laporan_Anti_Rayap' : 'Laporan_Pest_Control';
  const clientSegment = sanitizePdfSegment(report.clientName || report.projectName || 'Klien').slice(0, 42);
  const woTag = formatShortWoTag(report.id);

  const actualDate = parseRecordedInstant(report.checkOutAt) ?? parseRecordedInstant(report.checkInAt);
  const dateSegment = actualDate ? formatWibCalendarDate(actualDate).split('-').reverse().join('-') : 'Tanggal_Belum_Tercatat';

  return `${hasActualCheckout(report) ? '' : 'Draf_Internal_'}${prefix}_${clientSegment}_${woTag}_${dateSegment}.pdf`;
}

/** Attendance timestamps are recorded instants, not local/no-zone dates or document creation time. */
export function parseRecordedInstant(raw?: string | null): Date | null {
  if (!raw) return null;
  const iso = raw.match(/^(\d{4}-\d{2}-\d{2})[T ](?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-](?:[01]\d|2[0-3]):?[0-5]\d)$/i);
  if (!iso || !formatScheduledDate(iso[1])) return null;
  const date = new Date(raw);
  return Number.isFinite(date.getTime()) ? date : null;
}

/** Terminal workflow status alone does not establish actual completion. */
export function hasActualCheckout(report: Pick<WorkReport, 'status' | 'checkOutAt'>): boolean {
  return ['COMPLETED', 'FLAGGED', 'REVIEWED'].includes(report.status) && parseRecordedInstant(report.checkOutAt) !== null;
}

export function formatWibCalendarDate(date: Date): string {
  if (!Number.isFinite(date.getTime())) return 'Tanggal tidak valid';
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit', month: '2-digit', year: 'numeric', timeZone: DOC_TIMEZONE,
  }).format(date).replace(/\//g, '-');
}

/** workDate describes the schedule only, not actual execution. */
export function formatScheduledDate(raw?: string | null): string | null {
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  const date = new Date(raw + 'T00:00:00Z');
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== raw) return null;
  return raw.split('-').reverse().join('-');
}

function formatAttendance(raw?: string | null): string {
  const date = parseRecordedInstant(raw);
  if (!date) return raw?.trim() ? 'Tanggal/waktu tidak valid' : 'Belum tercatat';
  const time = new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: DOC_TIMEZONE,
  }).format(date);
  return `${formatWibCalendarDate(date)} ${time} WIB`;
}

export function buildPdfWorkTimes(report: Pick<WorkReport, 'checkInAt' | 'checkOutAt' | 'durationSeconds' | 'workDate'>) {
  const start = parseRecordedInstant(report.checkInAt);
  const end = parseRecordedInstant(report.checkOutAt);
  const sameChronology = start && end && end.getTime() >= start.getTime();
  const recorded = report.durationSeconds;
  const duration = sameChronology && typeof recorded === 'number' && Number.isFinite(recorded) && recorded >= 0
    ? `${Math.round(recorded / 60)} menit (tercatat)`
    : sameChronology ? `${Math.round((end.getTime() - start.getTime()) / 60000)} menit (dari waktu)`
      : start && end ? 'Urutan waktu tidak valid' : 'Belum tercatat';
  return {
    tanggal: start,
    waktuKerja: `Check-in: ${formatAttendance(report.checkInAt)}\nCheck-out: ${formatAttendance(report.checkOutAt)}`,
    jadwal: formatScheduledDate(report.workDate) || (report.workDate?.trim() ? 'Tanggal tidak valid' : 'Belum tercatat'),
    durasi: duration,
  };
}

type EvidencePhoto = Pick<DocumentationPhoto, 'photoType' | 'photoTag' | 'capturedAt'> & Partial<Pick<DocumentationPhoto, 'metadata' | 'id'>>;

export function isGalleryEvidence(photo: EvidencePhoto): boolean {
  return photo.photoType === 'PROGRESS' && photo.metadata?.source === 'GALLERY';
}

/** Keep attendance, tagged BEFORE/AFTER and untagged process evidence distinct. */
export function reportPhotoLabel(photo: EvidencePhoto, processOrdinal?: number): string {
  if (photo.photoType === 'CHECK_IN') return 'Kehadiran (Check-In)';
  if (photo.photoType === 'CHECK_OUT') return 'Penyelesaian (Check-Out)';
  if (photo.photoType !== 'PROGRESS') return 'Bukti internal lainnya';
  if (photo.photoTag === 'BEFORE') return 'Kondisi Awal (Before)';
  if (photo.photoTag === 'AFTER') return 'Hasil Akhir (After)';
  return processOrdinal ? `Proses Pekerjaan ${processOrdinal}` : 'Proses Pekerjaan';
}

/** Stable chronological order within attendance/progress groups; invalid instants never
 * receive a fabricated timestamp. Number untagged process photos independently. */
export function reportPhotoEntries<T extends EvidencePhoto>(photos: readonly T[]) {
  const groups = { CHECK_IN: 0, PROGRESS: 1, CHECK_OUT: 2 } as const;
  const slotRank = (photo: EvidencePhoto) => photo.photoType !== 'PROGRESS' ? 0 : photo.photoTag === 'BEFORE' ? 0 : photo.photoTag === 'AFTER' ? 2 : 1;
  const sorted = photos.map((photo, index) => ({ photo, index, timestamp: parseRecordedInstant(photo.capturedAt)?.getTime() }))
    .sort((a, b) =>
      (groups[a.photo.photoType] ?? 3) - (groups[b.photo.photoType] ?? 3)
      || slotRank(a.photo) - slotRank(b.photo)
      || (a.timestamp ?? Infinity) - (b.timestamp ?? Infinity)
      || (a.photo.id ?? '').localeCompare(b.photo.id ?? '')
      || a.index - b.index);
  let processCount = 0;
  return sorted.map(({ photo }, index) => {
    const processOrdinal = photo.photoType === 'PROGRESS' && !photo.photoTag ? ++processCount : undefined;
    return { photo, index, processOrdinal, label: reportPhotoLabel(photo, processOrdinal), isGallery: isGalleryEvidence(photo) };
  });
}

/** The customer report contains work evidence only; attendance may never enter processing. */
export function customerWorkPhotoEntries<T extends EvidencePhoto>(photos: readonly T[]) {
  return reportPhotoEntries(photos.filter(photo => photo.photoType === 'PROGRESS'));
}
export function splitReportPhotoEntries<T extends EvidencePhoto>(photos: readonly T[]) {
  const entries = reportPhotoEntries(photos);
  return {
    work: entries.filter(entry => entry.photo.photoType === 'PROGRESS'),
    internal: entries.filter(entry => entry.photo.photoType !== 'PROGRESS'),
  };
}

type PdfPhotoPreparationDeps = {
  fetchDataUrl: (path: string) => Promise<string | undefined>;
  rasterize: (source: string, mime: 'image/jpeg') => Promise<string | undefined>;
};

/** Select before reading snapshots, fetching or rasterizing. No attendance data may reach PDF.
 * Retains missing/purged slots for honest legacy reports rather than inventing new evidence. */
export async function prepareVisitReportWorkPhotos(photos: readonly DocumentationPhoto[], deps: PdfPhotoPreparationDeps) {
  const sorted = customerWorkPhotoEntries(photos);
  const result = await Promise.all(sorted.map(async ({ photo, index, processOrdinal }) => {
    const caption = buildPdfPhotoCaption(photo, index, processOrdinal);
    const snapshot = photo.pdfSnapshotUrl || photo.metadata?.pdfSnapshotUrl;
    let dataUrl: string | undefined;
    if (snapshot && snapshot.startsWith('data:')) {
      dataUrl = needsRasterizationForPdf(snapshot) ? await deps.rasterize(snapshot, 'image/jpeg') : snapshot;
    } else if (!photo.purgedAt) {
      dataUrl = await deps.fetchDataUrl(photo.url);
    }
    if (!dataUrl && !photo.purgedAt) throw new Error('Foto pekerjaan belum dapat dibaca lengkap.');
    return { dataUrl, caption };
  }));
  return result;
}

/** Gallery position/time describes the upload device only, not image capture. */
export function reportPhotoLocationLabel(photo: DocumentationPhoto): string {
  const basis = isGalleryEvidence(photo) ? 'Lokasi unggah' : 'Lokasi';
  const marker = photo.metadata?.anchorProvisional;
  const provisional = photo.metadata?.provisional;
  if (marker === true || marker === 'true' || provisional === true || provisional === 'true') return `${basis} sementara`;
  const { latitude: lat, longitude: lon } = photo;
  if (typeof lat !== 'number' || typeof lon !== 'number' ||
    !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180 ||
    (lat === 0 && lon === 0)) return `${basis} belum terverifikasi`;
  if (photo.isWithinRadius === true) return `${basis} dalam radius`;
  if (photo.isWithinRadius === false) return `${basis} di luar radius`;
  return `${basis} belum terverifikasi`;
}

export function buildPdfPhotoCaption(
  photo: EvidencePhoto, index: number, processOrdinal?: number,
): string {
  const label = reportPhotoLabel(photo, processOrdinal);
  const date = parseRecordedInstant(photo.capturedAt);
  const timeSuffix = date ? ` (${new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: DOC_TIMEZONE,
  }).format(date)} WIB)` : photo.capturedAt?.trim() ? ' (waktu tidak valid)' : '';
  return `Foto ${index + 1} - ${label}${isGalleryEvidence(photo) ? ' · Galeri, waktu unggah' : ''}${timeSuffix}`;
}

/**
 * Returns true if a data URL cannot be passed directly to jsPDF.addImage
 * (for example SVG data URLs) and must be rasterized to PNG/JPEG first.
 */
export function needsRasterizationForPdf(dataUrl?: string | null): boolean {
  if (!dataUrl) return false;
  if (!dataUrl.startsWith('data:')) return true;
  return !/^data:image\/(jpeg|jpg|png);base64,/i.test(dataUrl);
}

/**
 * Formats byte size into a compact Indonesian-friendly string (KB / MB).
 */
export function formatFileSizeKb(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
