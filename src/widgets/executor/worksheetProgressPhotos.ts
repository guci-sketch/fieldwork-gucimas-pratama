import type { PhotoTag } from '@/entities/types';

type ProgressSlotPhoto = { id: string; photoTag?: PhotoTag; capturedAt: string };

function orderProcessPhotos<T extends ProgressSlotPhoto>(photos: readonly T[]): T[] {
  return photos.filter(photo => photo.photoTag == null).sort((a, b) => {
    const parsedA = Date.parse(a.capturedAt);
    const parsedB = Date.parse(b.capturedAt);
    const timeA = Number.isFinite(parsedA) ? parsedA : Infinity;
    const timeB = Number.isFinite(parsedB) ? parsedB : Infinity;
    return timeA === timeB ? a.id.localeCompare(b.id) : timeA < timeB ? -1 : 1;
  });
}

/**
 * Both process slots share the nullable PROGRESS tag in the database. Fill
 * Proses 1 first and use capture time (not transport order) to keep their
 * labels stable after refresh. Preserve extra legacy photos for viewing.
 */
export function resolveWorksheetProgressPhotos<T extends ProgressSlotPhoto>(photos: readonly T[]) {
  const before = photos.filter(photo => photo.photoTag === 'BEFORE');
  const after = photos.filter(photo => photo.photoTag === 'AFTER');
  const process = orderProcessPhotos(photos);
  const slots: Array<{
    label: string;
    tag: PhotoTag;
    hint: string;
    photo: T | undefined;
    blockedByPrevious: boolean;
  }> = [
    { label: 'Kondisi Awal', tag: 'BEFORE', hint: 'Sebelum treatment', photo: before[0], blockedByPrevious: false },
    { label: 'Proses 1', tag: null, hint: 'Saat penanganan', photo: process[0], blockedByPrevious: false },
    { label: 'Proses 2', tag: null, hint: 'Titik tambahan', photo: process[1], blockedByPrevious: !process[0] },
    { label: 'Hasil Akhir', tag: 'AFTER', hint: 'Setelah selesai', photo: after[0], blockedByPrevious: false },
  ];
  return {
    slots,
    legacyUnslottedPhotos: [...before.slice(1), ...after.slice(1), ...process.slice(2)],
  };
}
