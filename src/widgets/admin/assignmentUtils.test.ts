import test from 'node:test';
import assert from 'node:assert/strict';
import { teamAfterOwnerChange, validateAssignment, recordedAssignmentLabel } from './assignmentUtils';

test('changing the owner does not silently keep the old owner as an authorized team member', () => {
  assert.deepEqual(teamAfterOwnerChange(['old', 'new', 'other'], 'old', 'new'), ['other']);
});

test('assignment rejects an inactive owner or selected team member', () => {
  const activeIds = ['owner', 'member'];
  assert.equal(validateAssignment('owner', ['member'], activeIds), null);
  assert.match(validateAssignment('former', ['member'], activeIds)!, /penanggung jawab/);
  assert.match(validateAssignment('owner', ['former'], activeIds)!, /anggota/);
});


test('recorded owner remains visible during roster load or when absent from active roster', () => {
  assert.equal(recordedAssignmentLabel('owner', 'owner', 'QA Teknisi', true), 'QA Teknisi');
  assert.equal(recordedAssignmentLabel('owner', 'owner', 'QA Teknisi', false), 'QA Teknisi (tidak tersedia dalam daftar aktif)');
  assert.match(recordedAssignmentLabel('former', 'owner', 'QA Teknisi', false), /Penanggung jawab dipilih/);
  assert.match(validateAssignment('owner', [], []), /penanggung jawab/);
});
