import type { DocumentationPhoto } from '@/entities/types';

const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
const trueMarker = (value: unknown) => value === true || value === 'true';

export function photoLocationPresentation(photo: Pick<DocumentationPhoto, 'metadata' | 'latitude' | 'longitude' | 'distanceToProject' | 'isWithinRadius' | 'accuracy'>) {
  const validCoordinates = finite(photo.latitude) && finite(photo.longitude) &&
    Math.abs(photo.latitude) <= 90 && Math.abs(photo.longitude) <= 180 &&
    !(photo.latitude === 0 && photo.longitude === 0);
  const provisional = trueMarker(photo.metadata.provisional) || trueMarker(photo.metadata.anchorProvisional);
  const distance = finite(photo.distanceToProject) && photo.distanceToProject >= 0 ? `Jarak tercatat: ${Math.round(photo.distanceToProject)} m` : null;
  const accuracy = finite(photo.accuracy) && photo.accuracy > 0 ? `±${Math.round(photo.accuracy)} m` : null;
  const kind = provisional ? 'provisional' : !validCoordinates || !distance || photo.isWithinRadius == null ? 'unknown' : photo.isWithinRadius ? 'inside' : 'outside';
  return {
    coordinates: validCoordinates ? `${(photo.latitude as number).toFixed(6)}, ${(photo.longitude as number).toFixed(6)}` : 'Koordinat belum tercatat',
    kind,
    label: { provisional: 'Pin sementara · perlu ditinjau', unknown: 'Validitas radius belum tercatat', inside: 'Dalam radius', outside: 'Di luar radius' }[kind],
    distance, accuracy,
  };
}
