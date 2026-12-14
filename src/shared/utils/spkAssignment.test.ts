import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveSpkAssignee } from './spkAssignment';

test('SPK assigned technician takes precedence and missing assignments keep legacy behavior', () => {
  assert.equal(resolveSpkAssignee({ technician_id: 'tech', assigned_to: 'old' }, 'admin'), 'tech');
  assert.equal(resolveSpkAssignee({ technician_id: null, assigned_to: 'old' }, 'admin'), 'old');
  assert.equal(resolveSpkAssignee({}, 'admin'), 'admin');
});
