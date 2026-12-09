import test from 'node:test';
import assert from 'node:assert/strict';
import { isUsableLocation, requireUsableLocation } from './locationEvidence';

test('accepts a finite device location and positive reported accuracy', () => {
  assert.equal(isUsableLocation(-6.32418, 106.74192, 20), true);
  assert.doesNotThrow(() => requireUsableLocation({latitude: -6.32418, longitude: 106.74192, accuracy: 20}));
});
test('rejects missing, nonfinite, out-of-range and Null Island coordinates', () => {
  const invalid = [[0,0,20], [NaN,106,20], [91,106,20], [-6,181,20], [-6,106,0], [-6,106,Infinity], [null,106,20]];
  for (const [latitude, longitude, accuracy] of invalid) {
    assert.equal(isUsableLocation(latitude, longitude, accuracy), false);
    assert.throws(() => requireUsableLocation({latitude, longitude, accuracy}), /Lokasi perangkat tidak valid/);
  }
});
