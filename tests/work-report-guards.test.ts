import test from 'node:test';
import assert from 'node:assert/strict';
import { requireProjectPin, requireCompletionSignatures } from '../backend-src/modules/workReports/workReportRoutes';

test('backend rejects missing or invalid project coordinates until provisional pin review is implemented', () => {
  for (const [lat, lng] of [[0, 0], [null, null], [91, 106], [-6, Infinity]]) {
    assert.throws(() => requireProjectPin(lat, lng), /Pin lokasi proyek belum ditetapkan/);
  }
  assert.deepEqual(requireProjectPin('-6.2', '106.8'), { latitude: -6.2, longitude: 106.8 });
  assert.deepEqual(requireProjectPin(0, 106.8), { latitude: 0, longitude: 106.8 });
});

test('backend requires both signatures, allowing already stored signatures', () => {
  assert.throws(() => requireCompletionSignatures({}, {}), /tangan PIC/);
  assert.throws(() => requireCompletionSignatures({ customerSignature: 'pic' }, {}), /tangan teknisi/);
  assert.throws(() => requireCompletionSignatures({ customerSignature: '  ', technicianSignature: 'tech' }, {}), /tangan PIC/);
  assert.doesNotThrow(() => requireCompletionSignatures({ customerSignature: 'pic', technicianSignature: 'tech' }, {}));
  assert.doesNotThrow(() => requireCompletionSignatures({}, { customer_signature: 'pic', technician_signature: 'tech' }));
});
