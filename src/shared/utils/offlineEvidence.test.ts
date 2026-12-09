import test from 'node:test';
import assert from 'node:assert/strict';
import { replayEvidence, storeEvidence } from './offlineEvidence';

test('queued check-out evidence retains both signatures and event time on replay', () => {
  const photoBlob = new Blob(['photo']);
  const evidence = { photoBlob, latitude: -6.28, longitude: 107.15, accuracy: 5,
    customerSignature: 'client signature', technicianSignature: 'technician signature' };
  const capturedAt = '2026-12-09T01:00:00.000Z';
  const restored = replayEvidence(storeEvidence(evidence), capturedAt);
  assert.equal(restored.technicianSignature, evidence.technicianSignature);
  assert.equal(restored.customerSignature, evidence.customerSignature);
  assert.equal(restored.photoBlob, photoBlob);
  assert.equal(restored.capturedAt, capturedAt);
  assert.equal(restored.offlineReplay, true);
});
