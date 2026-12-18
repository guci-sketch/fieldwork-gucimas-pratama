import test from 'node:test';
import assert from 'node:assert/strict';
import { listClaimEvents } from './claimEventsApi';

test('claim notifications use only the authorized RPC and validate the result', async () => {
  const calls: unknown[] = [];
  const events = await listClaimEvents((name, args) => {
    calls.push([name, args]);
    return Promise.resolve({ data: [{ event_id: 'e', report_id: 'r', technician_id: 't', occurred_at: '2026-12-11T00:00:00Z' }], error: null });
  });
  assert.deepEqual(calls, [['fieldwork_list_claim_events', { p_limit: 30 }]]);
  assert.deepEqual(events, [{ eventId: 'e', reportId: 'r', technicianId: 't', occurredAt: '2026-12-11T00:00:00Z' }]);
});

test('missing RPC, malformed events and invalid dates fail visibly', async () => {
  await assert.rejects(() => listClaimEvents(() => Promise.resolve({ data: null, error: new Error('RPC absent') })), /belum tersedia/);
  await assert.rejects(() => listClaimEvents(() => Promise.resolve({ data: [{ event_id: 'e', report_id: 'r', technician_id: 't', occurred_at: 'invalid' }], error: null })), /tidak dapat dibaca/);
});
