import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { DocumentationPhoto } from '@/entities/types';
import { photoLocationPresentation } from './photoLocationPresentation';

const validPhoto: DocumentationPhoto = { id: 'fixture', photoType: 'PROGRESS', latitude: -6.3, longitude: 106.7,
  distanceToProject: 0, accuracy: 8, isWithinRadius: true, capturedAt: '', url: '', metadata: {} };

test('Unknown location and validity are not rendered as real or out of bounds', () => {
  const result = photoLocationPresentation({...validPhoto, latitude: null, longitude: null, distanceToProject: null, accuracy: null, isWithinRadius: null});
  assert.equal(result.coordinates, 'Koordinat belum tercatat');
  assert.equal(result.kind, 'unknown');
  assert.equal(result.distance, null);
  assert.equal(result.accuracy, null);
});

test('Provisional anchor overrides false validity instead of declaring it outside radius', () => {
  assert.equal(photoLocationPresentation({...validPhoto, isWithinRadius: false, metadata: {anchorProvisional: 'true'}}).kind, 'provisional');
  assert.equal(photoLocationPresentation({...validPhoto, isWithinRadius: true, metadata: {provisional: true}}).kind, 'provisional');
  assert.equal(photoLocationPresentation({...validPhoto, isWithinRadius: false, metadata: {provisional: 'false'}}).kind, 'outside');
  assert.equal(photoLocationPresentation(validPhoto).kind, 'inside');
  assert.equal(photoLocationPresentation(validPhoto).distance, 'Jarak tercatat: 0 m');
});
