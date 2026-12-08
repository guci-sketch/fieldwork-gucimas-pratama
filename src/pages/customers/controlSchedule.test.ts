import test from 'node:test';
import assert from 'node:assert/strict';
import { controlAlert } from './controlSchedule';
test('expired warranty stays overdue even when next control is in the future', () => {
  assert.equal(controlAlert(-5, 120).alertLevel, 'overdue');
});
test('warnings use both warranty expiry and scheduled control', () => {
  assert.equal(controlAlert(45, 120).alertLevel, 'expiring');
  assert.equal(controlAlert(300, 10).alertLevel, 'expiring');
  assert.equal(controlAlert(300, 80).alertLevel, 'safe');
});
