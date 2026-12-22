import { parseRecordedInstant } from './pdfReportHelpers';

/** A missing profile is different from an explicitly unassigned task. */
export function reportExecutorLabel(executorId: string | null | undefined, name: unknown): string {
  if (!executorId?.trim()) return 'Belum ditetapkan';
  return typeof name === 'string' && name.trim() ? name.trim() : 'Nama pelaksana belum tersedia';
}
const timeZone = 'Asia/Jakarta';
export function formatReportDateWib(raw?: string | null, short = false): string {
  const date = parseRecordedInstant(raw);
  if (!date) return '—';
  return date.toLocaleDateString('id-ID', {
    timeZone, day: '2-digit', month: short ? 'short' : '2-digit', year: 'numeric',
  });
}

export function formatReportClockWib(raw?: string | null, seconds = false): string {
  const date = parseRecordedInstant(raw);
  if (!date) return '—';
  return date.toLocaleTimeString('id-ID', {
    timeZone, hourCycle: 'h23', hour: '2-digit', minute: '2-digit', ...(seconds ? { second: '2-digit' } : {}),
  }) + ' WIB';
}

export function formatReportDateTimeWib(raw?: string | null): string {
  const date = formatReportDateWib(raw);
  return date === '—' ? date : date + ' ' + formatReportClockWib(raw, true);
}

export function formatRecordedDuration(seconds: number | null | undefined, compact = false): string {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0) return 'Belum tercatat';
  const minutes = Math.round(seconds / 60);
  return compact ? `${Math.floor(minutes / 60)}j ${minutes % 60}m` : `${minutes} menit`;
}

/** Admin timeline supplements the WIB clock with its recorded calendar date. */
export function formatAdminReportDateTimeWib(raw?: string | null): string {
  const label = formatReportDateTimeWib(raw);
  return label === '—' ? 'Belum tercatat' : label;
}

/** Admin-only long-duration presentation; no change to recorded seconds or other consumers. */
export function formatAdminRecordedDuration(seconds: number | null | undefined, compact = false): string {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0) return 'Belum tercatat';
  if (seconds === 0) return '0 menit';
  // Keep sub-minute evidence distinguishable from a genuinely zero duration.
  if (seconds < 60) return seconds < 1 ? 'Kurang dari 1 detik' : `${Math.floor(seconds)} detik`;
  const minutes = Math.round(seconds / 60);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const remainder = minutes % 60;
  return [
    days ? `${days} hari` : '',
    hours ? compact ? `${hours}j` : `${hours} jam` : '',
    remainder ? compact ? `${remainder}m` : `${remainder} menit` : '',
  ].filter(Boolean).join(' ');
}

/** False can mean a provisional pin, so only explicitly known canonical pins justify 'outside radius'. */
export function attendanceValidationLabel(valid: boolean | null | undefined, reference: 'unknown' | 'provisional' | 'canonical' = 'unknown'): string {
  if (reference === 'provisional') return 'Pin sementara · perlu tinjauan';
  if (valid == null) return 'Validasi belum tercatat';
  if (valid) return 'Valid di dalam radius';
  return reference === 'canonical' ? 'Di luar radius proyek' : 'Perlu tinjauan GPS';
}

export function formatRecordedMeters(value?: number | null): string {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? `${Math.round(value)} m` : 'Belum tercatat';
}
