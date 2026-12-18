export const PIC_TAGS = ['Petugas Ramah', 'Pekerjaan Rapi', 'Tepat Waktu', 'Penjelasan Jelas'] as const;
export const MIN_SIGNED_STROKE_PX = 12;
export type PicReviewStage = 'SIGN_STAGE' | 'STRICT_BLIND_EVAL_STAGE';
export function canOpenPicEvaluation(name: string, totalStrokePx: number, data: string) {
  return Boolean(name.trim()) && Number.isFinite(totalStrokePx) && totalStrokePx >= MIN_SIGNED_STROKE_PX &&
    /^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(data) && data.length > 32 && data.length <= 1_000_000;
}
export function buildPicFeedback(rating: number, role: string, tags: string[], note: string): string {
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new Error('Pilih 1 hingga 5 bintang.');
  const safeTags = [...new Set(tags.filter(t => PIC_TAGS.includes(t as typeof PIC_TAGS[number])))];
  return ['[STRICT_BLIND_PIC_REVIEW]', `[Rating: ${rating}/5]`,
    role.trim() ? `[Jabatan: ${role.trim().slice(0,150)}]` : '',
    safeTags.length ? `[Penilaian: ${safeTags.join(', ')}]` : '',
    note.trim() ? `[Catatan PIC: ${note.trim().slice(0,1000)}]` : ''].filter(Boolean).join(' ');
}
export function hasValidPicFeedback(value: unknown): boolean {
  return typeof value === 'string' && /^\[STRICT_BLIND_PIC_REVIEW\] \[Rating: [1-5]\/5\](?: |$)/.test(value);
}
