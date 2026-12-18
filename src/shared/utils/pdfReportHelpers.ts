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
  report: Pick<WorkReport, 'id' | 'serviceType' | 'clientName' | 'projectName' | 'checkOutAt' | 'checkInAt' | 'createdAt'>
): string {
  const isTermite = resolveReportCategoryMode(report.serviceType) === 'AR';
  const prefix = isTermite ? 'Laporan_Anti_Rayap' : 'Laporan_Pest_Control';
  const clientSegment = sanitizePdfSegment(report.clientName || report.projectName || 'Klien').slice(0, 42);
  const woTag = formatShortWoTag(report.id);

  const actualDate = parseRecordedInstant(report.checkOutAt) ?? parseRecordedInstant(report.checkInAt);
  const dateSegment = actualDate ? formatWibCalendarDate(actualDate).split('-').reverse().join('-') : 'Tanggal_Belum_Tercatat';

  return `${prefix}_${clientSegment}_${woTag}_${dateSegment}.pdf`;
}

/** Attendance timestamps are recorded instants, not local/no-zone dates or document creation time. */
export function parseRecordedInstant(raw?: string | null): Date | null {
  if (!raw) return null;
  const iso = raw.match(/^(\d{4}-\d{2}-\d{2})[T ](?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-](?:[01]\d|2[0-3]):?[0-5]\d)$/i);
  if (!iso || !formatScheduledDate(iso[1])) return null;
  const date = new Date(raw);
  return Number.isFinite(date.getTime()) ? date : null;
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

/**
 * Formats a descriptive Indonesian caption for each photo slot in the PDF document.
 */
export function buildPdfPhotoCaption(
  photo: Pick<DocumentationPhoto, 'photoType' | 'photoTag' | 'capturedAt'> & Partial<Pick<DocumentationPhoto, 'metadata'>>,
  index: number
): string {
  let label = `Proses Pekerjaan ${index + 1}`;
  if (photo.photoType === 'CHECK_IN') {
    label = 'Kehadiran (Check-In)';
  } else if (photo.photoType === 'CHECK_OUT') {
    label = 'Penyelesaian (Check-Out)';
  } else if (photo.photoTag === 'BEFORE') {
    label = 'Kondisi Awal (Before)';
  } else if (photo.photoTag === 'AFTER') {
    label = 'Hasil Akhir (After)';
  }

  let timeSuffix = '';
  if (photo.capturedAt) {
    const d = new Date(photo.capturedAt);
    if (!Number.isNaN(d.getTime())) {
      const wib = new Date(d.getTime() + 7*3600000);
      const hh = String(wib.getUTCHours()).padStart(2, '0');
      const mm = String(wib.getUTCMinutes()).padStart(2, '0');
      timeSuffix = ` (${hh}.${mm} WIB)`;
    }
  }

  if (photo.photoType === 'PROGRESS' && photo.metadata?.source === 'GALLERY') {
    return `Foto ${index + 1} - ${label} · Galeri, waktu unggah${timeSuffix}`;
  }
  return `Foto ${index + 1} - ${label}${timeSuffix}`;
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
