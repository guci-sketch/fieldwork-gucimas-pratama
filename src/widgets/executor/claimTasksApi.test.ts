import test from 'node:test';
import assert from 'node:assert/strict';
import { claimAvailableTask, listClaimableTasks, type ClaimRpc } from './claimTasksApi';

const reportId = '123e4567-e89b-42d3-a456-426614174000';

test('discovery uses only the authorized RPC and maps its minimal returned fields', async () => {
  const calls: Array<[string, unknown]> = [];
  const rpc: ClaimRpc = (name, args) => {
    calls.push([name, args]);
    return Promise.resolve({ data: [{ report_id: reportId, project_name: 'Tugas QA', work_date: '2026-12-11', address: 'Alamat uji', service_type: 'TERMITE_CONTROL', customer_feedback: 'ignored' }], error: null });
  };
  assert.deepEqual(await listClaimableTasks(rpc), [{ reportId, projectName: 'Tugas QA', workDate: '2026-12-11', address: 'Alamat uji', serviceType: 'TERMITE_CONTROL' }]);
  assert.deepEqual(calls, [['fieldwork_list_claimable_tasks', undefined]]);
});

test('discovery fails visibly when RPC is unavailable and never falls back to a table', async () => {
  const calls: string[] = [];
  const rpc: ClaimRpc = name => { calls.push(name); return Promise.resolve({ data: null, error: { message: 'missing rpc internal details' } }); };
  await assert.rejects(() => listClaimableTasks(rpc), /Daftar tugas tersedia belum dapat dimuat/);
  assert.deepEqual(calls, ['fieldwork_list_claimable_tasks']);
});

test('claim uses report id only and accepts true or false without optimistic success', async () => {
  const calls: Array<[string, unknown]> = [];
  let claimed = true;
  const rpc: ClaimRpc = (name, args) => { calls.push([name, args]); return Promise.resolve({ data: [{ report_id: reportId, claimed }], error: null }); };
  assert.equal(await claimAvailableTask(rpc, reportId), true);
  claimed = false;
  assert.equal(await claimAvailableTask(rpc, reportId), false);
  assert.deepEqual(calls, [['fieldwork_claim_task', { p_report_id: reportId }], ['fieldwork_claim_task', { p_report_id: reportId }]]);
});

test('claim does not report success for missing, mismatched, or rejected results', async () => {
  for (const response of [
    { data: null, error: null },
    { data: [{ report_id: 'other', claimed: true }], error: null },
    { data: [{ report_id: reportId, claimed: 'true' }], error: null },
    { data: null, error: { message: 'database detail' } },
  ]) {
    await assert.rejects(() => claimAvailableTask(() => Promise.resolve(response), reportId));
  }
  let invoked = false;
  await assert.rejects(() => claimAvailableTask(() => { invoked = true; return Promise.resolve({ data: [], error: null }); }, ''), /Tugas tidak valid/);
  assert.equal(invoked, false);
});
