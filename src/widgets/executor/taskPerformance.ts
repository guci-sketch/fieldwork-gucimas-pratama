import type { WorkReport } from '@/entities/types';
import { parseRecordedInstant } from '@/shared/utils/pdfReportHelpers';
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

export function calculateTechnicianCompletionStats(reports: readonly Pick<WorkReport, 'status' | 'checkOutAt'>[], now = new Date()) {
  const month = wibDateKey(now).slice(0, 7);
  const completed = reports.filter(r => ['COMPLETED','FLAGGED','REVIEWED'].includes(r.status));
  const monthlyTasks = completed.filter(r => {
    const checkout = parseRecordedInstant(r.checkOutAt);
    return Boolean(month && checkout && wibDateKey(checkout).slice(0, 7) === month);
  }).length;
  return { monthlyTasks, totalCompleted: completed.length };
}
