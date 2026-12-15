import test from 'node:test';
import assert from 'node:assert/strict';
import { requireProjectPin, resolveProgressAnchor, requireCompletionSignatures, requireOnlineServerEvidence } from '../backend-src/modules/workReports/workReportRoutes';

const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR42mNgAAAAAgABSK+kcQAAAABJRU5ErkJggg==';

test('backend progress anchor validates canonical and provisional coordinates, including equator', () => {
  for (const [lat, lng] of [[0, 0], [null, null], [91, 106], [-6, Infinity]]) {
    assert.throws(() => requireProjectPin(lat, lng), /Pin lokasi proyek belum ditetapkan/);
  }
  assert.deepEqual(requireProjectPin('-6.2', '106.8'), { latitude: -6.2, longitude: 106.8 });
  assert.deepEqual(requireProjectPin(0, 106.8), { latitude: 0, longitude: 106.8 });
  const report = { project_latitude: 0, project_longitude: 0, check_in_latitude: -6, check_in_longitude: 106 };
  assert.deepEqual(resolveProgressAnchor(report, false), { latitude: -6, longitude: 106, provisional: true });
  assert.deepEqual(resolveProgressAnchor({ ...report, project_latitude: -7, project_longitude: 105 }, true),
    { latitude: -6, longitude: 106, provisional: true });
  assert.deepEqual(resolveProgressAnchor({ ...report, project_latitude: 0, project_longitude: 105 }, false),
    { latitude: 0, longitude: 105, provisional: false });
  assert.throws(() => resolveProgressAnchor({ ...report, check_in_latitude: null }, true));
});

test('backend requires both encoded signatures, allowing valid already stored signatures', () => {
  assert.throws(() => requireCompletionSignatures({}, {}), /tangan PIC/);
  assert.throws(() => requireCompletionSignatures({ customerSignature: image }, {}), /tangan teknisi/);
  assert.throws(() => requireCompletionSignatures({ customerSignature: '  ', technicianSignature: image }, {}), /tangan PIC/);
  assert.throws(() => requireCompletionSignatures({ customerSignature: 'pic', technicianSignature: image }, {}), /tangan PIC/);
  assert.doesNotThrow(() => requireCompletionSignatures({ customerSignature: image, technicianSignature: image }, {}));
  assert.doesNotThrow(() => requireCompletionSignatures({}, { customer_signature: image, technician_signature: image }));
});

test('backend rejects replay and invalid accuracy, while permitting valid GPS on equator', () => {
  assert.doesNotThrow(() => requireOnlineServerEvidence({ latitude: 0, longitude: 106, accuracy: 5 }));
  assert.throws(() => requireOnlineServerEvidence({ latitude: -6, longitude: 106, accuracy: 5, offlineReplay: 'true' }), /online/);
  for (const accuracy of [0, -1, NaN, Infinity]) {
    assert.throws(() => requireOnlineServerEvidence({ latitude: -6, longitude: 106, accuracy }));
  }
});

test('alternate multipart progress route preserves PROCESS/null, caps slots, and keeps legacy omitted tag', async () => {
  const { resolveProgressPhotoTag, declaredProgressPhotoSource, validateAttendancePhotoSource } = await import('../backend-src/modules/workReports/workReportRoutes');
  assert.equal(resolveProgressPhotoTag([], undefined), 'BEFORE');
  assert.equal(resolveProgressPhotoTag(['BEFORE'], 'PROCESS'), null);
  assert.equal(resolveProgressPhotoTag([null], null), null);
  assert.throws(() => resolveProgressPhotoTag([null, null], 'PROCESS'), /Slot/);
  assert.throws(() => resolveProgressPhotoTag(['AFTER'], 'AFTER'), /Slot/);
  assert.throws(() => resolveProgressPhotoTag(['BEFORE', null, null, 'AFTER'], undefined), /Slot/);
  assert.deepEqual(declaredProgressPhotoSource('GALLERY'), { source: 'GALLERY', locationBasis: 'UPLOAD_DEVICE', timestampBasis: 'UPLOAD_TIME' });
  assert.deepEqual(declaredProgressPhotoSource('CAMERA'), {});
  assert.throws(() => validateAttendancePhotoSource('GALLERY'), /kamera/);
  assert.doesNotThrow(() => validateAttendancePhotoSource(undefined));
});
