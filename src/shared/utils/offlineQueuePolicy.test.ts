import test from 'node:test';
import assert from 'node:assert/strict';
import type { AppUser } from '@/entities/types';
import { technicianDraftKey, technicianScope, ownedQueueItems, sameTechnicianScope } from './offlineQueuePolicy';
import { enqueue, enqueueGps, enqueueTreatment, getQueueLength, syncQueue, clearSafeTechnicianCache, getPendingQueueSummary, getDeadLetters } from './offlineQueue';
import { useAuthStore } from '@/app/store/authStore';

const user: AppUser = { uid: 't1', companyId: 'c1', name: 'Technician', email: 'demo@example.test', role: 'TEKNISI_LAPANGAN', isActive: true };

test('draft ownership keys include user and company; never overlap legacy report-only keys', () => {
  const key = technicianDraftKey('t1', 'c1', 'r1');
  assert.notEqual(key, technicianDraftKey('t2', 'c1', 'r1'));
  assert.notEqual(key, technicianDraftKey('t1', 'c2', 'r1'));
  assert.notEqual(key, 'fw_tech_draft_r1');
  assert.notEqual(technicianDraftKey('t:1', 'c1', 'r1'), technicianDraftKey('t', '1:c1', 'r1'));
  assert.throws(() => technicianDraftKey('', 'c1', 'r1'));
  assert.throws(() => technicianDraftKey('t1', '', 'r1'));
});

test('queue ownership excludes anonymous, inactive, non-technician, ownerless and other account/company records', () => {
  const records = [
    { id: 'own', ownerUid: 't1', companyId: 'c1' },
    { id: 'wrong-company', ownerUid: 't1', companyId: 'c2' },
    { id: 'wrong-user', ownerUid: 't2', companyId: 'c1' },
    { id: 'ownerless' },
    { id: 'no-company', ownerUid: 't1' },
  ];
  assert.deepEqual(ownedQueueItems(records, technicianScope(user)).map(r => r.id), ['own']);
  assert.deepEqual(ownedQueueItems(records, technicianScope(null)), []);
  assert.deepEqual(ownedQueueItems(records, technicianScope({ ...user, isActive: false })), []);
  assert.deepEqual(ownedQueueItems(records, technicianScope({ ...user, role: 'ADMIN' })), []);
  assert.equal(sameTechnicianScope(technicianScope(user), technicianScope({ ...user, companyId: 'c2' })), false);
});

test('every new evidence or treatment enqueue is disabled and reconnect never replays, drops or touches storage', async () => {
  const evidence = { photoBlob: new Blob(['photo']), latitude: -6, longitude: 106, accuracy: 5 };
  for (const action of ['CHECK_IN', 'CHECK_OUT', 'PROGRESS', 'GPS'] as const) {
    await assert.rejects(enqueue(action, 'r1', evidence), /memerlukan internet/);
  }
  await assert.rejects(enqueueGps(-6, 106, 5), /memerlukan internet/);
  await assert.rejects(enqueueTreatment('r1', { applicationMethod: 'SPRAYING', chemicalName: 'test', dosage: 'test' }), /belum dikirim/);
  let progressCalled = false;
  const result = await syncQueue(() => { progressCalled = true; });
  assert.deepEqual({ synced: result.synced, dropped: result.dropped, failed: result.failed }, { synced: 0, dropped: 0, failed: true });
  assert.equal(progressCalled, false);
  assert.equal(await getQueueLength(), 0);
  assert.deepEqual(await getPendingQueueSummary(), []);
  assert.equal(await clearSafeTechnicianCache(), 0);
});

test('without active session legacy queue read discloses nothing', async () => {
  useAuthStore.getState().setUser(null);
  assert.deepEqual(await getDeadLetters(), []);
});

test('legacy IndexedDB inspection cannot disclose records after account changes during the read', async () => {
  const rows = [
    { id: 'own', ownerUid: 't1', companyId: 'c1', reportId: 'r1', action: 'GPS', queuedAt: '2026-12-14T00:00:00Z', customerFeedback: 'must not be returned' },
    { id: 'ownerless', reportId: 'secret', action: 'CHECK_OUT', queuedAt: '2026-12-14T00:00:00Z' },
    { id: 'other', ownerUid: 't2', companyId: 'c1', reportId: 'r2', action: 'TREATMENT', queuedAt: '2026-12-14T00:00:00Z' },
  ];
  let release: () => void = () => { throw new Error('read not started'); };
  let readStarted: () => void = () => {};
  const db = {
    transaction: (_table: string, mode: string) => {
      assert.equal(mode, 'readonly');
      return { objectStore: () => ({ getAll: () => {
        const req = { result: rows, onsuccess: () => {} };
        release = () => req.onsuccess();
        readStarted();
        return req;
      } }) };
    },
  };
  const oldIdb = globalThis.indexedDB;
  Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: {
    open: () => {
      const req = { result: db, onsuccess: () => {} };
      queueMicrotask(() => req.onsuccess());
      return req;
    },
  }});
  try {
    useAuthStore.getState().setUser(user);
    const started = new Promise<void>(resolve => { readStarted = resolve; });
    const pending = getDeadLetters();
    await started;
    // A→B→A before read returns must still invalidate the operation.
    useAuthStore.getState().setUser({ ...user, uid: 't2' });
    useAuthStore.getState().setUser(user);
    release();
    assert.deepEqual(await pending, []);

    const startedAgain = new Promise<void>(resolve => { readStarted = resolve; });
    const ownRead = getDeadLetters();
    await startedAgain;
    release();
    const result = await ownRead;
    assert.deepEqual(result.map(row => row.id), ['own']);
    assert.equal(Object.hasOwn(result[0], 'customerFeedback'), false);
    assert.equal(rows.length, 3); // no rows purged
  } finally {
    useAuthStore.getState().setUser(null);
    Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: oldIdb });
  }
});
