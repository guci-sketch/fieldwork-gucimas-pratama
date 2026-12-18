import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateGalleryPhoto, isGalleryAllowed, progressPhotoSourceMetadata, validateProgressPhotoSlot, MAX_GALLERY_FILE_BYTES } from './galleryPhoto';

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
  assert.throws(() => validateProgressPhotoSlot([null, null], null), /Slot foto/);
  assert.throws(() => validateProgressPhotoSlot(['BEFORE'], 'BEFORE'), /Slot foto/);
  assert.throws(() => validateProgressPhotoSlot(['AFTER'], 'AFTER'), /Slot foto/);
  assert.throws(() => validateProgressPhotoSlot(['BEFORE', null, null, 'AFTER'], 'AFTER'), /Batas foto/);
});

test('PDF photo captions label gallery timestamps as upload times', async () => {
  const { buildPdfPhotoCaption } = await import('./pdfReportHelpers');
  const standard = { photoType: 'PROGRESS' as const, photoTag: null, capturedAt: '2026-12-15T08:00:00Z' };
  assert.match(buildPdfPhotoCaption({ ...standard, metadata: { source: 'GALLERY' } }, 0), /Galeri, waktu unggah/);
  assert.doesNotMatch(buildPdfPhotoCaption(standard, 0), /Galeri/);
});
