/** Normalize a PIC's WhatsApp telephone number for storage and an explicit wa.me destination.
 * Accept Indonesian mobile formats (08, 8, 62, +62) or explicit international +country.
 * This checks syntax, not WhatsApp registration or ownership. */
export function normalizePicPhone(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.length > 40 || !/^\+?[0-9 ()-]+$/.test(raw.trim())) return null;
  let value = raw.trim().replace(/[ ()-]/g, '');
  if (value.startsWith('08')) value = '+62' + value.slice(1);
  else if (value.startsWith('8')) value = '+62' + value;
  else if (value.startsWith('62')) value = '+' + value;
  if (!/^\+[1-9][0-9]{7,14}$/.test(value)) return null;
  if (value.startsWith('+62') && !/^\+628[1-9][0-9]{7,10}$/.test(value)) return null;
  return value;
}
export const PIC_PHONE_ERROR = 'Isi nomor WhatsApp PIC yang valid (contoh 081234567890 atau +6281234567890).';
export function requirePicPhone(value: unknown): string {
  const normalized = normalizePicPhone(value);
  if (!normalized) throw new Error(PIC_PHONE_ERROR);
  return normalized;
}
export function validPicRole(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.trim().length <= 150 && !/[\r\n\[\]]/.test(value);
}
export const PIC_ROLE_ERROR = 'Pilih atau isi jabatan perwakilan pelanggan (maksimal 150 karakter).';
