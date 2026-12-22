import type { WorkReport } from '@/entities/types';
import { parseRecordedInstant, hasActualCheckout } from '@/shared/utils/pdfReportHelpers';
export { hasActualCheckout } from '@/shared/utils/pdfReportHelpers';
import { wibDateKey } from './techLiteUtils';

export function formatTaskElapsedTime(report: Pick<WorkReport, 'checkInAt' | 'status'>, nowMs: number): string {
  const start = parseRecordedInstant(report.checkInAt)?.getTime();
  if (report.status !== 'WORKING' || start == null || !Number.isFinite(nowMs) || nowMs < start) return '—';
  const seconds = Math.floor((nowMs - start) / 1000);
  const hours = Math.floor(seconds / 3600);
  const mm = String(Math.floor(seconds % 3600 / 60)).padStart(2, '0');
  const ss = String(seconds % 60).padStart(2, '0');
  return hours ? `${String(hours).padStart(2, '0')}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** A terminal status alone does not prove that field work was checked out. */
export function isTerminalReport(report: Pick<WorkReport, 'status'>): boolean {
  return ['COMPLETED', 'FLAGGED', 'REVIEWED'].includes(report.status);
}
export function terminalReportLabel(report: Pick<WorkReport, 'status' | 'checkOutAt'>): string {
  if (!hasActualCheckout(report)) {
    if (report.status === 'REVIEWED') return 'Kendala ditinjau';
    if (report.status === 'FLAGGED') return 'Kendala · Perlu tinjauan';
    return 'Checkout belum tercatat';
  }
  return report.status === 'FLAGGED' ? 'Selesai · Perlu tinjauan' : report.status === 'REVIEWED' ? 'Selesai · Ditinjau' : 'Selesai';
}
export function calculateTechnicianCompletionStats(reports: readonly Pick<WorkReport, 'status' | 'checkOutAt'>[], now = new Date()) {
  const month = wibDateKey(now).slice(0, 7);
  const completed = reports.filter(hasActualCheckout);
  const monthlyTasks = completed.filter(r => {
    const checkout = parseRecordedInstant(r.checkOutAt);
    return Boolean(month && checkout && wibDateKey(checkout).slice(0, 7) === month);
  }).length;
  return { monthlyTasks, totalCompleted: completed.length };
}
