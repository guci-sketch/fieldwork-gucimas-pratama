import type { WorkReport } from '@/entities/types';
import { hasActualCheckout } from './taskPerformance';

/** A summary lacks authoritative signatures. Always load the scoped detail before rendering or sharing. */
export function requireCompletionDetail(report: WorkReport, selectedId: string): WorkReport {
  if (report.id !== selectedId || !hasActualCheckout(report)) {
    throw new Error('Laporan selesai tidak tersedia. Periksa kembali status tugas.');
  }
  return report;
}
