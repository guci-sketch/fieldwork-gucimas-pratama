import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateGalleryPhoto, isGalleryAllowed, progressPhotoSourceMetadata, validateProgressPhotoSlot, MAX_GALLERY_FILE_BYTES, MAX_PROGRESS_PHOTOS_PER_REPORT, MAX_PHOTOS_PER_REPORT, MAX_PROCESS_PHOTOS_PER_REPORT, hasRequiredWorkPhotos } from './galleryPhoto';

test('gallery support is explicitly limited to progress photos', () => {
  assert.equal(isGalleryAllowed('PROGRESS'), true);
  assert.equal(isGalleryAllowed('CHECK_IN'), false);
  assert.equal(isGalleryAllowed('CHECK_OUT'), false);
  assert.deepEqual(progressPhotoSourceMetadata('GALLERY'), { source: 'GALLERY', locationBasis: 'UPLOAD_DEVICE', timestampBasis: 'UPLOAD_TIME' });
  assert.deepEqual(progressPhotoSourceMetadata(undefined), {});
});

test('gallery accepts supported image header and validates MIME', async () => {
  await validateGalleryPhoto(new Blob([new Uint8Array([255,216,255,224])], {type:'image/jpeg'}));
  await validateGalleryPhoto(new Blob([new Uint8Array([137,80,78,71,13,10,26,10])], {type:'image/png'}));
  await validateGalleryPhoto(new Blob(['RIFF0000WEBP'], {type:'image/webp'}));
  await assert.rejects(validateGalleryPhoto(new Blob(['not image'], {type:'image/jpeg'})), /valid/);
  await assert.rejects(validateGalleryPhoto(new Blob([new Uint8Array([255,216,255])], {type:'image/png'})), /valid/);
  await assert.rejects(validateGalleryPhoto(new Blob(['<svg></svg>'], {type:'image/svg+xml'})), /valid/);
  await assert.rejects(validateGalleryPhoto(new Blob([])), /20 MB/);
  await assert.rejects(validateGalleryPhoto(new Blob([new Uint8Array(MAX_GALLERY_FILE_BYTES + 1)])), /20 MB/);
});

test('progress slot assignment preserves null and enforces capacities', () => {
  assert.equal(validateProgressPhotoSlot([], undefined), 'BEFORE');
  assert.equal(validateProgressPhotoSlot(['BEFORE'], null), null);
  assert.equal(validateProgressPhotoSlot(['BEFORE', null], null), null);
  assert.equal(validateProgressPhotoSlot(['BEFORE', null, null], 'AFTER'), 'AFTER');
  assert.equal(validateProgressPhotoSlot([null, null], null), null);
  assert.equal(validateProgressPhotoSlot([null, null, null], null), null);
  assert.throws(() => validateProgressPhotoSlot([null, null, null, null], null), /Slot foto/);
  assert.throws(() => validateProgressPhotoSlot(['BEFORE'], 'BEFORE'), /Slot foto/);
  assert.throws(() => validateProgressPhotoSlot(['AFTER'], 'AFTER'), /Slot foto/);
  assert.throws(() => validateProgressPhotoSlot(['BEFORE', null, null, null, null, 'AFTER'], 'AFTER'), /Batas foto/);
  assert.throws(() => validateProgressPhotoSlot([], 'INVALID' as never), /Label foto/);
});

test('PDF photo captions label gallery timestamps as upload times', async () => {
  const { buildPdfPhotoCaption } = await import('./pdfReportHelpers');
  const standard = { photoType: 'PROGRESS' as const, photoTag: null, capturedAt: '2026-12-15T08:00:00Z' };
  assert.match(buildPdfPhotoCaption({ ...standard, metadata: { source: 'GALLERY' } }, 0), /Galeri, waktu unggah/);
  assert.doesNotMatch(buildPdfPhotoCaption(standard, 0), /Galeri/);
});

test('RUN-AF exact six independent work slots required; attendance cannot satisfy them', () => {
  assert.deepEqual([MAX_PROCESS_PHOTOS_PER_REPORT, MAX_PROGRESS_PHOTOS_PER_REPORT, MAX_PHOTOS_PER_REPORT], [4, 6, 8]);
  const work = [
    { id:'b', photoType:'PROGRESS' as const, photoTag:'BEFORE' as const },
    ...[1,2,3,4].map(i => ({ id:'p'+i, photoType:'PROGRESS' as const, photoTag:null })),
    { id:'a', photoType:'PROGRESS' as const, photoTag:'AFTER' as const },
  ];
  const presences = [
    { id:'in', photoType:'CHECK_IN' as const, photoTag:'BEFORE' as const },
    { id:'out', photoType:'CHECK_OUT' as const, photoTag:'AFTER' as const },
  ];
  assert.equal(hasRequiredWorkPhotos([...work, ...presences]), true);
  assert.equal(hasRequiredWorkPhotos(work), true); // pre-sign before checkout
  assert.equal(hasRequiredWorkPhotos([...work.slice(0,4), ...presences]), false);
  assert.equal(hasRequiredWorkPhotos([...work.slice(0,5), ...presences]), false);
  assert.equal(hasRequiredWorkPhotos([...work, {...work[1], id:'extra'}]), false);
  assert.equal(hasRequiredWorkPhotos(work.map((p,i) => i===2 ? {...p,id:'p1'} : p)), false);
  assert.equal(hasRequiredWorkPhotos(work.map((p,i) => i===1 ? {...p,photoTag:'BEFORE' as const} : p)), false);
  assert.equal(hasRequiredWorkPhotos(work.map((p,i) => i===1 ? {...p,photoTag:'UNKNOWN' as never} : p)), false);
});
