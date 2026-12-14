import test from 'node:test';
import assert from 'node:assert/strict';
import { teamAfterOwnerChange, validateAssignment } from './assignmentUtils';

test('changing the owner does not silently keep the old owner as an authorized team member', () => {
  assert.deepEqual(teamAfterOwnerChange(['old', 'new', 'other'], 'old', 'new'), ['other']);
});

test('assignment rejects an inactive owner or selected team member', () => {
  const activeIds = ['owner', 'member'];
  assert.equal(validateAssignment('owner', ['member'], activeIds), null);
  assert.match(validateAssignment('former', ['member'], activeIds)!, /penanggung jawab/);
  assert.match(validateAssignment('owner', ['former'], activeIds)!, /anggota/);
});
