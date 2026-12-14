import test from 'node:test';
import assert from 'node:assert/strict';
import { assertOwnerOrAdmin } from '../backend-src/modules/workReports/reportMapper';

test('backend report access allows owner and named account team, not unrelated/manual entries', () => {
  const report = { executor_id: 'owner', executor_role: 'TEKNISI_LAPANGAN', team_members: [{ id: 'member', isManual: false }, { id: 'manual', isManual: true }] };
  assert.doesNotThrow(() => assertOwnerOrAdmin({ id: 'owner', role: 'TEKNISI_LAPANGAN' }, report));
  assert.doesNotThrow(() => assertOwnerOrAdmin({ id: 'member', role: 'TEKNISI_LAPANGAN' }, report));
  assert.doesNotThrow(() => assertOwnerOrAdmin({ id: 'admin', role: 'ADMIN' }, report));
  assert.throws(() => assertOwnerOrAdmin({ id: 'other', role: 'TEKNISI_LAPANGAN' }, report));
  assert.throws(() => assertOwnerOrAdmin({ id: 'manual', role: 'TEKNISI_LAPANGAN' }, report));
  assert.throws(() => assertOwnerOrAdmin({ id: 'member', role: 'TEKNISI_LAPANGAN' }, { ...report, executor_role: 'ADMIN' }));
});
