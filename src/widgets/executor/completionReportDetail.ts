import type { WorkReport } from '@/entities/types';

/** A summary lacks authoritative signatures. Always load the scoped detail before rendering or sharing. */
export function requireCompletionDetail(report: WorkReport, selectedId: string): WorkReport {
  if (report.id !== selectedId || !report.checkOutAt || !['COMPLETED', 'FLAGGED', 'REVIEWED'].includes(report.status)) {
    throw new Error('Laporan selesai tidak tersedia. Periksa kembali status tugas.');
  }
  return report;
}
