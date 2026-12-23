import { PIC_PHONE_ERROR, PIC_ROLE_ERROR } from '@/shared/utils/picContact';
import { REQUIRED_WORK_PHOTOS_MESSAGE } from '@/shared/utils/galleryPhoto';

/** Link a human-facing validation message back to the corresponding form section. */
export function worksheetValidationTarget(message: string): string | null {
  if (message === REQUIRED_WORK_PHOTOS_MESSAGE) return 'worksheet-work-photos';
  if (message === PIC_PHONE_ERROR) return 'worksheet-pic-phone';
  if (message === PIC_ROLE_ERROR) return 'worksheet-pic-role-custom';
  if (message === 'Isi nama perwakilan pelanggan (PIC).') return 'worksheet-pic-name';
  if (message.startsWith('Isi tanda tangan teknisi')) return 'worksheet-tech-signature';
  if (/hasil inspeksi|minimal satu hama|jumlah titik\/ekor/.test(message)) return 'worksheet-findings-title';
  if (/minimal satu area/.test(message)) return 'worksheet-area-title';
  if (/Isi bahan dan dosis/.test(message)) return 'worksheet-chemical-name';
  if (/Isi luas treatment/.test(message)) return 'worksheet-treatment-area';
  if (/Pilih pekerjaan|Pilih satu metode|Treatment sudah tercatat/.test(message)) return 'worksheet-treatment-title';
  return null;
}
