import test from 'node:test';
import assert from 'node:assert/strict';
import { isDirectorUser } from './roles';

test('director UI requires privileged role; email substrings alone do not grant it', () => {
  assert.equal(isDirectorUser({role:'ADMIN', email:'direktur@example.com'}), false);
  assert.equal(isDirectorUser({role:'MARKETING', email:'ayling@example.com'}), false);
  assert.equal(isDirectorUser({role:'SUPERADMIN', email:'user@example.com'}), true);
  assert.equal(isDirectorUser({role:'MASTER_SUPER_ADMIN'}), true);
  assert.equal(isDirectorUser(null), false);
});
