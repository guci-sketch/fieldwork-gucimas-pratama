import { DEFAULT_FILTERS, type ReportFilters } from '@/entities/types';

/** UI aggregate only; never send FINISHED as a database status enum. */
export const FINISHED_STATUS_FILTER = 'FINISHED';
export const FINISHED_REPORT_STATUSES = ['COMPLETED', 'REVIEWED', 'FLAGGED'] as const;

export function reportStatusesForFilter(status?: string): string[] | null {
  if (!status || status === 'ALL') return null;
  if (status === FINISHED_STATUS_FILTER) return [...FINISHED_REPORT_STATUSES];
  return [status];
}

export function allPeriodReportFilters(status: string): ReportFilters {
  return { ...DEFAULT_FILTERS, status };
}

export function isReviewableStatus(status: string): boolean {
  return status === 'COMPLETED' || status === 'FLAGGED';
}

/** Read enough rows to satisfy a page, including PostgREST's per-request row cap. */
export async function fetchReportPageRows<Row>(
  fetchRange: (from: number, to: number) => Promise<{ rows: Row[]; totalCount: number }>,
  options: { page: number; limit: number; localFiltering: boolean },
): Promise<{ rows: Row[]; totalCount: number }> {
  const offset = options.localFiltering ? 0 : (options.page - 1) * options.limit;
  const wanted = options.localFiltering ? Infinity : options.limit;
  const result: Row[] = [];
  let totalCount = 0;
  while (result.length < wanted) {
    const from = offset + result.length;
    const size = Math.min(1000, wanted - result.length);
    const next = await fetchRange(from, from + size - 1);
    totalCount = next.totalCount;
    result.push(...next.rows);
    if (offset + result.length >= totalCount || !next.rows.length) break;
  }
  return { rows: result, totalCount };
}

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export function reportDatePreset(
  preset: string,
  now = new Date(),
  custom: Pick<ReportFilters, 'startDate' | 'endDate'> = {},
): Pick<ReportFilters, 'startDate' | 'endDate'> {
  if (preset === 'custom') return { startDate: custom.startDate || undefined, endDate: custom.endDate || undefined };
  const days = preset === 'today' ? 1 : preset === 'last7days' ? 7 : preset === 'last30days' ? 30 : 0;
  if (!days) return { startDate: undefined, endDate: undefined };
  const wibToday = new Date(now.getTime() + WIB_OFFSET_MS);
  return {
    startDate: new Date(wibToday.getTime() - (days - 1) * DAY_MS).toISOString().slice(0, 10),
    endDate: wibToday.toISOString().slice(0, 10),
  };
}

/** Filter report creation by Indonesian local calendar days, inclusive both dates. */
export function reportDateBounds(startDate?: string, endDate?: string): { from?: string; before?: string } {
  const from = startDate ? new Date(`${startDate}T00:00:00+07:00`).toISOString() : undefined;
  const before = endDate ? new Date(new Date(`${endDate}T00:00:00+07:00`).getTime() + DAY_MS).toISOString() : undefined;
  return { from, before };
}

/** Check-in time is local WIB clock time. Overnight ranges wrap past midnight. */
export function reportCheckInTimeMatches(checkInAt?: string | null, start?: string, end?: string): boolean {
  if (!start && !end) return true;
  const timestamp = checkInAt ? Date.parse(checkInAt) : NaN;
  if (!Number.isFinite(timestamp)) return false;
  const hhmm = new Date(timestamp + WIB_OFFSET_MS).toISOString().slice(11, 16);
  if (start && end && start > end) return hhmm >= start || hhmm <= end;
  return (!start || hhmm >= start) && (!end || hhmm <= end);
}
