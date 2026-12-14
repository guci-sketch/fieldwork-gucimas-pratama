import test from 'node:test';
import assert from 'node:assert/strict';
import { assertOwnerOrAdmin } from '../backend-src/modules/workReports/reportMapper';

test('backend report access allows owner and named account team, not unrelated/manual entries', () => {
  const report = { executor_id: 'owner', executor_role: 'TEKNISI_LAPANGAN', executor_is_active: true, team_members: [{ id: 'member', isManual: false }, { id: 'manual', isManual: true }] };
  assert.doesNotThrow(() => assertOwnerOrAdmin({ id: 'owner', role: 'TEKNISI_LAPANGAN' }, report));
  assert.doesNotThrow(() => assertOwnerOrAdmin({ id: 'member', role: 'TEKNISI_LAPANGAN' }, report));
  assert.doesNotThrow(() => assertOwnerOrAdmin({ id: 'admin', role: 'ADMIN' }, report));
  assert.throws(() => assertOwnerOrAdmin({ id: 'other', role: 'TEKNISI_LAPANGAN' }, report));
  assert.throws(() => assertOwnerOrAdmin({ id: 'manual', role: 'TEKNISI_LAPANGAN' }, report));
  assert.throws(() => assertOwnerOrAdmin({ id: 'member', role: 'TEKNISI_LAPANGAN' }, { ...report, executor_role: 'ADMIN' }));
  assert.throws(() => assertOwnerOrAdmin({ id: 'member', role: 'TEKNISI_LAPANGAN' }, { ...report, executor_is_active: false }));
  assert.throws(() => assertOwnerOrAdmin({ id: 'owner', role: 'MARKETING' }, report));
  assert.throws(() => assertOwnerOrAdmin({ id: 'member', role: 'TEKNISI_LAPANGAN' }, { ...report, executor_id: null, executor_role: null }));
  assert.throws(() => assertOwnerOrAdmin({ id: 'member', role: 'TEKNISI_LAPANGAN' }, { ...report, team_members: [{ id: 'member', isManual: 'true' }] }));
});
