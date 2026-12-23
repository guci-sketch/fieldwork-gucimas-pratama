import type { PhotoTag } from '@/entities/types';
import { MAX_PROCESS_PHOTOS_PER_REPORT } from '@/shared/utils/galleryPhoto';
import { parseRecordedInstant } from '@/shared/utils/pdfReportHelpers';

type ProgressSlotPhoto = { id: string; photoTag?: PhotoTag; capturedAt: string };

function orderProcessPhotos<T extends ProgressSlotPhoto>(photos: readonly T[]): T[] {
  return photos.filter(photo => photo.photoTag == null).sort((a, b) => {
    const timeA = parseRecordedInstant(a.capturedAt)?.getTime() ?? Infinity;
    const timeB = parseRecordedInstant(b.capturedAt)?.getTime() ?? Infinity;
    return timeA === timeB ? a.id.localeCompare(b.id) : timeA < timeB ? -1 : 1;
  });
}

/**
 * All four process slots share the nullable PROGRESS tag in the database. Fill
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
    previousLabel?: string;
  }> = [
    { label: 'Kondisi Awal', tag: 'BEFORE', hint: 'Sebelum pekerjaan', photo: before[0], blockedByPrevious: false },
    ...Array.from({ length: MAX_PROCESS_PHOTOS_PER_REPORT }, (_, i) => ({
      label: `Proses ${i + 1}`, tag: null, hint: i === 0 ? 'Saat pekerjaan' : 'Titik tambahan',
      photo: process[i], blockedByPrevious: i > 0 && !process[i - 1],
      ...(i > 0 ? { previousLabel: `Proses ${i}` } : {}),
    })),
    { label: 'Hasil Akhir', tag: 'AFTER', hint: 'Setelah selesai', photo: after[0], blockedByPrevious: false },
  ];
  return {
    slots,
    legacyUnslottedPhotos: [...before.slice(1), ...after.slice(1), ...process.slice(MAX_PROCESS_PHOTOS_PER_REPORT)],
  };
}
