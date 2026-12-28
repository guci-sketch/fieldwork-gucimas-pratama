import test from 'node:test';
import assert from 'node:assert/strict';
import { requireProjectPin, resolveProgressAnchor, requireCompletionSignatures, requireOnlineServerEvidence, hasPersistedAttendance } from '../backend-src/modules/workReports/workReportRoutes';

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
  // Supabase JSON legacy metadata may encode this marker as either boolean or string.
  const canonical = { ...report, project_latitude: -7, project_longitude: 105 };
  for (const anchorProvisional of [true, 'true']) {
    assert.deepEqual(resolveProgressAnchor(canonical, false, {
      anchorProvisional, referenceLat: -8, referenceLon: 104,
    }), { latitude: -6, longitude: 106, provisional: true });
  }
  for (const anchorProvisional of [false, 'false']) {
    assert.deepEqual(resolveProgressAnchor(canonical, false, {
      anchorProvisional, referenceLat: -8, referenceLon: 104,
    }), { latitude: -8, longitude: 104, provisional: false });
  }
  for (const role of ['TEKNISI_LAPANGAN', null]) {
    assert.deepEqual(resolveProgressAnchor({ ...canonical, project_created_by: 'test-creator', project_creator_role: role }, false),
      { latitude: -6, longitude: 106, provisional: true });
  }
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
  assert.equal(resolveProgressPhotoTag([null, null], 'PROCESS'), null);
  assert.equal(resolveProgressPhotoTag([null, null, null], 'PROCESS'), null);
  assert.throws(() => resolveProgressPhotoTag([null, null, null, null], 'PROCESS'), /Slot/);
  assert.throws(() => resolveProgressPhotoTag(['AFTER'], 'AFTER'), /Slot/);
  assert.equal(resolveProgressPhotoTag(['BEFORE', null, null, 'AFTER'], 'PROCESS'), null);
  assert.throws(() => resolveProgressPhotoTag(['BEFORE', null, null, null, null, 'AFTER'], 'PROCESS'), /Slot/);
  assert.deepEqual(declaredProgressPhotoSource('GALLERY'), { source: 'GALLERY', locationBasis: 'UPLOAD_DEVICE', timestampBasis: 'UPLOAD_TIME' });
  assert.deepEqual(declaredProgressPhotoSource('CAMERA'), {});
  assert.throws(() => validateAttendancePhotoSource('GALLERY'), /kamera/);
  assert.doesNotThrow(() => validateAttendancePhotoSource(undefined));
});

test('alternate HTTP skips challenge only for the matching already committed action from authorized report', () => {
  const ready = { check_in_at: null, check_out_at: null };
  const working = { check_in_at: new Date('2026-12-28T00:00:00.000Z'), check_out_at: null };
  const completed = { ...working, check_out_at: new Date('2026-12-28T01:00:00.000Z') };
  for (const action of ['CHECK_IN','CHECK_OUT'] as const) {
    assert.equal(hasPersistedAttendance(ready,action),false);
    assert.equal(hasPersistedAttendance({},action),false);
    assert.equal(hasPersistedAttendance(completed,action),true);
  }
  assert.equal(hasPersistedAttendance(working,'CHECK_IN'),true);
  assert.equal(hasPersistedAttendance(working,'CHECK_OUT'),false);
});
