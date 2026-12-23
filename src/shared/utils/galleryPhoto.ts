import type { PhotoTag, PhotoType } from '@/entities/types';

export type ProgressPhotoSource = 'GALLERY';
export const MAX_GALLERY_FILE_BYTES = 20 * 1024 * 1024;
export const MAX_PROCESS_PHOTOS_PER_REPORT = 4;
export const MAX_PROGRESS_PHOTOS_PER_REPORT = MAX_PROCESS_PHOTOS_PER_REPORT + 2;
export const MAX_PHOTOS_PER_REPORT = MAX_PROGRESS_PHOTOS_PER_REPORT + 2;
export const REQUIRED_WORK_PHOTOS_MESSAGE = 'Lengkapi 6 foto pekerjaan: Kondisi Awal, Proses 1–4, dan Hasil Akhir. Foto presensi tidak dihitung.';

/** New completion requires all six distinct slots, not attendance or duplicates.
 * Existing terminal reports remain readable; call only on new checkout/signing. */
export function hasRequiredWorkPhotos(
  photos: readonly { id: string; photoType: PhotoType; photoTag?: PhotoTag }[],
): boolean {
  const work = photos.filter(p => p.photoType === 'PROGRESS');
  return work.length === MAX_PROGRESS_PHOTOS_PER_REPORT &&
    work.every(p => typeof p.id === 'string' && p.id.trim() !== '') &&
    new Set(work.map(p => p.id)).size === work.length &&
    work.filter(p => p.photoTag === 'BEFORE').length === 1 &&
    work.filter(p => p.photoTag == null).length === MAX_PROCESS_PHOTOS_PER_REPORT &&
    work.filter(p => p.photoTag === 'AFTER').length === 1;
}

/** Validate picked files before decoding. Canvas decoding remains required. */
export async function validateGalleryPhoto(file: Blob): Promise<void> {
  if (file.size === 0 || file.size > MAX_GALLERY_FILE_BYTES) {
    throw new Error('Pilih foto dengan ukuran maksimal 20 MB.');
  }
  const b = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const jpeg = b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v,i) => b[i] === v);
  const webp = b.length >= 12 && String.fromCharCode(...b.slice(0,4)) === 'RIFF' && String.fromCharCode(...b.slice(8,12)) === 'WEBP';
  const actual = jpeg ? 'image/jpeg' : png ? 'image/png' : webp ? 'image/webp' : null;
  if (!actual || (file.type && actual !== file.type.toLowerCase())) throw new Error('Pilih foto JPEG, PNG, atau WebP yang valid.');
}

export function isGalleryAllowed(photoType: PhotoType): boolean {
  return photoType === 'PROGRESS';
}

export function progressPhotoSourceMetadata(source: ProgressPhotoSource | undefined) {
  return source === 'GALLERY' ? { source: 'GALLERY', locationBasis: 'UPLOAD_DEVICE', timestampBasis: 'UPLOAD_TIME' } : {};
}

export function validateProgressPhotoSlot(tags: PhotoTag[], tag: PhotoTag | undefined): PhotoTag {
  // Explicit null identifies process photos; only undefined defaults to BEFORE.
  const desired = tag === undefined ? 'BEFORE' : tag;
  if (tags.length >= MAX_PROGRESS_PHOTOS_PER_REPORT) throw new Error('Batas foto dokumentasi telah tercapai.');
  if (desired !== null && desired !== 'BEFORE' && desired !== 'AFTER') throw new Error('Label foto tidak valid.');
  if (tags.filter(t => t === desired).length >= (desired === null ? MAX_PROCESS_PHOTOS_PER_REPORT : 1)) {
    throw new Error('Slot foto sudah terisi. Muat ulang laporan.');
  }
  return desired;
}
