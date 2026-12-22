import test from 'node:test';
import assert from 'node:assert/strict';
import { nullableRecordedNumber, nullableRecordedBoolean, recordedScheduleTime, creatorAnchorVerification } from './reportEvidenceMapping';

test('AD-07 null/invalid photo evidence is not converted into zero or false', () => {
  for (const invalid of [null,undefined,'',' ',false,NaN,Infinity,'not a number']) assert.equal(nullableRecordedNumber(invalid),null);
  assert.equal(nullableRecordedNumber(0),0);
  assert.equal(nullableRecordedNumber('0'),0);
  assert.equal(nullableRecordedNumber('12.3'),12.3);
  assert.equal(nullableRecordedBoolean(null),null);
  assert.equal(nullableRecordedBoolean(false),false);
  assert.equal(nullableRecordedBoolean('false'),null);
});
test('AD-15 schedule distinguishes missing vs valid midnight and normalizes PostgreSQL time', () => {
  for (const invalid of [null,undefined,'','24:00','09:99','2026-12-22T09:00:00Z']) assert.equal(recordedScheduleTime(invalid),'');
  assert.equal(recordedScheduleTime('00:00:00'),'00:00');
  assert.equal(recordedScheduleTime('9:30'),'09:30');
});
test('AD-07 creator role requires actual known profile evidence', () => {
  assert.equal(creatorAnchorVerification('a','TEKNISI_LAPANGAN'),'PROVISIONAL');
  assert.equal(creatorAnchorVerification('a','ADMIN'),'CANONICAL');
  assert.equal(creatorAnchorVerification('a',null),'UNKNOWN');
  assert.equal(creatorAnchorVerification(undefined,null),'UNKNOWN');
  assert.equal(creatorAnchorVerification(null,null),'CANONICAL');
});
