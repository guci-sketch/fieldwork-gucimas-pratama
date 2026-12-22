import { WorkReport } from '@/entities/types';
import { matchesTaskReference, isTermiteService, wibDateKey, taskDateKey } from './techLiteUtils';
import { parseRecordedInstant } from '@/shared/utils/pdfReportHelpers';
import { hasActualCheckout } from './taskPerformance';

export type HistoryCategoryFilter = 'ALL' | 'AR' | 'PCO';
export type HistoryDatePreset = 'ALL' | 'TODAY' | 'WEEK' | 'MONTH';
export type HistoryStatusFilter = 'ALL' | 'COMPLETED' | 'REVIEWED' | 'FLAGGED';

export interface HistoryFilterOptions {
  category: HistoryCategoryFilter;
  status?: HistoryStatusFilter;
  search: string;
  preset: HistoryDatePreset;
  dateFrom?: string;
  dateTo?: string;
  referenceDate?: Date;
}

export interface HistoryStatusCounts {
  all: number;
  completed: number;
  reviewed: number;
  flagged: number;
}

export interface HistoryStatusMeta {
  label: string;
  tone: 'completed' | 'reviewed' | 'flagged';
}

export interface HistoryDateGroup<T extends WorkReport = WorkReport> {
  dateKey: string;
  title: string;
  subtitle: string;
  count: number;
  reports: T[];
}

export interface HistorySummaryStats {
  totalReports: number;
  totalDays: number;
  termiteCount: number;
  pestCount: number;
}

const WEEKDAY_NAMES_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const MONTH_SHORT_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

export const UNKNOWN_COMPLETION_DATE = 'UNKNOWN';

/** Actual completion date in the operational WIB calendar. */
export function toHistoryDateKey(d: Date | null): string {
  return d ? wibDateKey(d) || UNKNOWN_COMPLETION_DATE : UNKNOWN_COMPLETION_DATE;
}

export function parseHistoryDate(raw?: string | null): Date | null {
  return parseRecordedInstant(raw?.trim());
}

/** Missing/invalid check-out timestamps are unknown, not scheduled/check-in/creation dates. */
export function getReportCompletionDate(
  report: Pick<WorkReport, 'checkOutAt'>
): Date | null {
  return parseHistoryDate(report.checkOutAt);
}

const dayIndex = (key: string) => Date.parse(key + 'T00:00:00Z') / 86_400_000;
const completedAt = (report: Pick<WorkReport, 'checkOutAt'>) => getReportCompletionDate(report)?.getTime() ?? -Infinity;

/**
 * Formats human-friendly Indonesian date header title and subtitle for a YYYY-MM-DD key.
 * Examples:
 * - Today -> { title: "Hari Ini", subtitle: "Jumat, 20 Nov 2026" }
 * - Yesterday -> { title: "Kemarin", subtitle: "Kamis, 19 Nov 2026" }
 * - Older -> { title: "Selasa, 17 Nov 2026", subtitle: "3 hari lalu" }
 */
export function formatHistoryDateHeader(
  dateKey: string,
  referenceDate: Date = new Date()
): { title: string; subtitle: string } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey) || !taskDateKey(dateKey)) {
    return { title: 'Tanggal selesai belum tercatat', subtitle: 'Waktu check-out tidak tersedia atau tidak valid.' };
  }
  const target = new Date(dateKey + 'T00:00:00Z');
  const weekday = WEEKDAY_NAMES_ID[target.getUTCDay()];
  const fullReadable = `${weekday}, ${target.getUTCDate()} ${MONTH_SHORT_ID[target.getUTCMonth()]} ${target.getUTCFullYear()}`;
  const diffDays = dayIndex(wibDateKey(referenceDate)) - dayIndex(dateKey);

  if (diffDays === 0) {
    return { title: 'Hari Ini', subtitle: fullReadable };
  }
  if (diffDays === 1) {
    return { title: 'Kemarin', subtitle: fullReadable };
  }
  if (diffDays > 1 && diffDays < 7) {
    return { title: fullReadable, subtitle: `${diffDays} hari lalu` };
  }
  if (diffDays >= 7 && diffDays < 30) {
    const weeks = Math.floor(diffDays / 7);
    return { title: fullReadable, subtitle: `${weeks} minggu lalu` };
  }
  if (diffDays >= 30) {
    const months = Math.floor(diffDays / 30);
    return { title: fullReadable, subtitle: `${months} bulan lalu` };
  }
  return { title: fullReadable, subtitle: 'Terjadwal' };
}

/**
 * Filters completed work reports by service category, search query, quick date preset,
 * and optional custom date range, returning them sorted newest-first.
 */
export function filterHistoryReports<T extends WorkReport>(
  reports: T[],
  options: HistoryFilterOptions
): T[] {
  const ref = options.referenceDate ?? new Date();
  const refKey = wibDateKey(ref);
  const q = options.search.trim().toLowerCase();

  const fromDate = taskDateKey(options.dateFrom);
  const toDate = taskDateKey(options.dateTo);

  const filtered = reports.filter(rep => {
    if (options.category === 'AR' && !isTermiteService(rep.serviceType)) return false;
    if (options.category === 'PCO' && isTermiteService(rep.serviceType)) return false;
    if (options.status && options.status !== 'ALL' && rep.status !== options.status) return false;
    if (options.status === 'COMPLETED' && !hasActualCheckout(rep)) return false;

    if (q) {
      const haystack = [
        rep.projectName,
        rep.clientName || '',
        rep.projectAddress || '',
        rep.customerName || '',
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q) && !matchesTaskReference(rep.id, q)) return false;
    }

    const dateKey = toHistoryDateKey(getReportCompletionDate(rep));
    // Unknown completion dates may be browsed in All, never assigned to a date filter.
    if ((fromDate || toDate || options.preset !== 'ALL') && dateKey === UNKNOWN_COMPLETION_DATE) return false;

    // Custom date range takes precedence when set, using inclusive WIB calendar dates.
    if (fromDate && dateKey < fromDate) return false;
    if (toDate && dateKey > toDate) return false;

    if (!fromDate && !toDate && options.preset !== 'ALL') {
      const diffDays = dayIndex(refKey) - dayIndex(dateKey);
      if (options.preset === 'TODAY' && diffDays !== 0) return false;
      if (options.preset === 'WEEK' && (diffDays < 0 || diffDays > 6)) return false;
      if (options.preset === 'MONTH' && (diffDays < 0 || diffDays > 29)) return false;
    }

    return true;
  });

  return [...filtered].sort(
    (a, b) => completedAt(b) - completedAt(a)
  );
}

/**
 * Groups completed reports by WIB calendar date (newest date first),
 * preserving newest-first order inside each date category.
 */
export function groupHistoryReportsByDate<T extends WorkReport>(
  reports: T[],
  referenceDate: Date = new Date()
): HistoryDateGroup<T>[] {
  const sorted = [...reports].sort(
    (a, b) => completedAt(b) - completedAt(a)
  );

  const map = new Map<string, T[]>();
  for (const rep of sorted) {
    const key = toHistoryDateKey(getReportCompletionDate(rep));
    const bucket = map.get(key);
    if (bucket) {
      bucket.push(rep);
    } else {
      map.set(key, [rep]);
    }
  }

  return Array.from(map.entries())
    .sort(([a], [b]) => a === UNKNOWN_COMPLETION_DATE ? 1 : b === UNKNOWN_COMPLETION_DATE ? -1 : b.localeCompare(a))
    .map(([dateKey, items]) => {
      const { title, subtitle } = formatHistoryDateHeader(dateKey, referenceDate);
      return {
        dateKey,
        title,
        subtitle,
        count: items.length,
        reports: items,
      };
    });
}

export function buildHistorySummaryStats(
  groups: ReadonlyArray<HistoryDateGroup<WorkReport>>
): HistorySummaryStats {
  let totalReports = 0;
  let termiteCount = 0;
  let pestCount = 0;

  for (const group of groups) {
    totalReports += group.reports.length;
    for (const rep of group.reports) {
      if (isTermiteService(rep.serviceType)) termiteCount += 1;
      else pestCount += 1;
    }
  }

  return {
    totalReports,
    totalDays: groups.filter(g => g.dateKey !== UNKNOWN_COMPLETION_DATE).length,
    termiteCount,
    pestCount,
  };
}

export function countHistoryByStatus(
  reports: ReadonlyArray<Pick<WorkReport, 'status' | 'checkOutAt'>>
): HistoryStatusCounts {
  let completed = 0;
  let reviewed = 0;
  let flagged = 0;

  for (const rep of reports) {
    if (rep.status === 'COMPLETED' && hasActualCheckout(rep)) completed += 1;
    else if (rep.status === 'REVIEWED') reviewed += 1;
    else if (rep.status === 'FLAGGED') flagged += 1;
  }

  return {
    all: reports.length,
    completed,
    reviewed,
    flagged,
  };
}

export function getHistoryStatusMeta(status?: string | null, checkOutAt?: string | null): HistoryStatusMeta {
  if (status === 'COMPLETED' && checkOutAt !== undefined && !parseRecordedInstant(checkOutAt)) return {label: 'Checkout belum tercatat', tone: 'flagged'};
  switch (status) {
    case 'REVIEWED':
      return { label: 'Ditinjau', tone: 'reviewed' };
    case 'FLAGGED':
      return { label: 'Ditandai', tone: 'flagged' };
    case 'COMPLETED':
    default:
      return { label: 'Selesai', tone: 'completed' };
  }
}
