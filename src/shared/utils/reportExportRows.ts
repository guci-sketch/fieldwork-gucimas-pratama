import type { WorkReportListItem } from '@/entities/types';
import { parseRecordedInstant } from './pdfReportHelpers';

/** Flat, explicitly selected public operational columns. No photos, signatures, PIC or nested objects. */
export function reportExportRows(reports: WorkReportListItem[]) {
  return reports.map(r => ({
    'ID': r.id, 'Proyek': r.project.name, 'Klien': r.project.clientName, 'Teknisi': r.executor.name,
    'Layanan': r.project.serviceType, 'Status': r.status, 'Skor Risiko': r.riskScore,
    'Level Risiko': r.riskLevel, 'Tanggal Pembuatan': wib(r.createdAt),
    'Check-in': wib(r.checkInAt), 'Check-out': wib(r.checkOutAt),
    'Durasi (detik)': typeof r.durationSeconds === 'number' && Number.isFinite(r.durationSeconds) && r.durationSeconds >= 0 ? r.durationSeconds : '',
  }));
}

function wib(date?: string | null) {
  const instant = parseRecordedInstant(date);
  if (!instant) return '';
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).format(instant) + ' WIB';
}
/** Prevent formula interpretation when CSV is opened in Excel. */
export function csvCell(value: unknown): string {
  let s = String(value ?? '');
  if (typeof value === 'string' && /^(?:[\s\uFEFF]*[=+\-@]|[\t\r\n])/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}
export function reportRowsToCsv(rows: ReturnType<typeof reportExportRows>): string {
  if (!rows.length) throw new Error('Tidak ada laporan untuk diekspor.');
  const keys = Object.keys(rows[0]) as (keyof typeof rows[0])[];
  return [keys.map(csvCell).join(','), ...rows.map(row => keys.map(k => csvCell(row[k])).join(','))].join('\r\n');
}
