import test from 'node:test';
import assert from 'node:assert/strict';
import { customerWorkStatus, parseScheduleCoordinates } from './customerWorkStatus';

test('a schedule is not represented as completed without a completed report', () => {
  assert.equal(customerWorkStatus('READY'), 'pending');
  assert.equal(customerWorkStatus('WORKING'), 'working');
  assert.equal(customerWorkStatus('FLAGGED'), 'flagged');
  assert.equal(customerWorkStatus(undefined), 'unknown');
  assert.equal(customerWorkStatus('COMPLETED'), 'deal');
  assert.equal(customerWorkStatus('REVIEWED'), 'deal');
});

test('schedule coordinates are explicit or unanchored, never an invented location', () => {
  assert.deepEqual(parseScheduleCoordinates('', ''), { latitude: 0, longitude: 0 });
  assert.deepEqual(parseScheduleCoordinates('-6.2', '106.8'), { latitude: -6.2, longitude: 106.8 });
  for (const [lat, lng] of [['1', ''], ['91', '1'], ['0', '0'], ['abc', '2'], ['1', '181']]) {
    assert.equal(parseScheduleCoordinates(lat, lng), null);
  }
});
