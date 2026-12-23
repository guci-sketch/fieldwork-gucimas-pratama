import type { WorkReport } from '@/entities/types';
import { parseRecordedInstant } from '@/shared/utils/pdfReportHelpers';
import { normalizePicPhone } from '@/shared/utils/picContact';
import { formatTaskDisplayCode, isTermiteService } from './techLiteUtils';

export function buildCompletionShare(report: WorkReport) {
  const phone = normalizePicPhone(report.customerPhone);
  const recipient = report.customerName?.trim() || 'Perwakilan Pelanggan';
  const actualCompletion = parseRecordedInstant(report.checkOutAt);
  const date = actualCompletion?.toLocaleDateString('id-ID', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta',
  }) || 'Belum tercatat';
  // Only the outward summary. Do not include raw technician notes, GPS, signatures or private PIC feedback.
  const message = [
    `Yth. Bapak/Ibu ${recipient},`, '',
    `Berikut ringkasan laporan kunjungan PT Guci Emas Pratama (${formatTaskDisplayCode(report.id)}):`, '',
    `• Lokasi: ${report.projectName}`,
    `• Layanan: ${isTermiteService(report.serviceType) ? 'Pengendalian Rayap' : 'Pengendalian Hama'}`,
    `• Tanggal: ${date}`,
    `• Teknisi: ${report.executorName || 'Tim Lapangan'}`,
    `• Dokumentasi: ${report.photos.filter(p => p.photoType === 'PROGRESS').length} foto pekerjaan`, '',
    'Untuk pertanyaan terkait layanan, silakan balas pesan ini.', '',
    'Terima kasih,', 'PT Guci Emas Pratama',
  ].join('\n');
  // No generic contact-picker fallback, and no URL until an explicit valid recipient exists.
  return { recipient, phone, message, href: phone ? `https://wa.me/${phone.slice(1)}?text=${encodeURIComponent(message)}` : null };
}
