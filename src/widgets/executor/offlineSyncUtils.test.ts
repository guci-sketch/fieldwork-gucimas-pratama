import test from 'node:test';
import assert from 'node:assert/strict';
import type { AppUser, Project, WorkReport } from '@/entities/types';
import {
  clearCachedAuthProfile,
  clearTechnicianDataCache,
  getDataCacheKey,
  isConnectionSnapshotUnstable,
  isNetworkOfflineError,
  loadCachedAuthProfile,
  loadTechnicianDataCache,
  resolveSyncStatus,
  saveCachedAuthProfile,
  saveTechnicianDataCache,
  withNetworkTimeout,
} from './offlineSyncUtils';

class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  get length() {
    return this.map.size;
  }
  clear() {
    this.map.clear();
  }
  getItem(key: string) {
    return this.map.has(key) ? this.map.get(key)! : null;
  }
  key(index: number) {
    return Array.from(this.map.keys())[index] ?? null;
  }
  removeItem(key: string) {
    this.map.delete(key);
  }
  setItem(key: string, value: string) {
    this.map.set(key, value);
  }
}

const sampleReport: WorkReport = {
  id: 'rep-1',
  projectId: 'proj-1',
  projectName: 'Gudang Cikarang',
  clientName: 'PT Sinar Logistik',
  projectAddress: 'Jl. Industri Raya 12',
  projectLatitude: -6.28,
  projectLongitude: 107.15,
  projectRadius: 200,
  scheduledStartTime: '09:00',
  serviceType: 'GENERAL_PEST_CONTROL',
  focusTarget: null,
  targetFocus: [],
  buildingAreaSqm: 500,
  contractType: 'ONE_TIME',
  warrantyMonths: 0,
  nextServiceDate: null,
  executorId: 'tech-1',
  executorName: 'Andi Pratama',
  executorEmail: 'andi@gucimas.co.id',
  status: 'READY',
  checkInAt: null,
  checkInLatitude: null,
  checkInLongitude: null,
  checkInAccuracy: null,
  checkInDistance: null,
  checkInValid: null,
  checkOutAt: null,
  checkOutLatitude: null,
  checkOutLongitude: null,
  checkOutAccuracy: null,
  checkOutDistance: null,
  checkOutValid: null,
  durationSeconds: null,
  riskScore: 0,
  riskLevel: 'NORMAL',
  riskEvents: [],
  treatmentRecord: null,
  reviewedBy: null,
  reviewedAt: null,
  reviewNotes: null,
  customerName: null,
  customerPhone: null,
  customerFeedback: null,
  customerSignature: null,
  technicianSignature: null,
  notes: null,
  teamMembers: [],
  photos: [],
  createdAt: '2026-11-23T01:00:00.000Z',
  updatedAt: '2026-11-23T01:00:00.000Z',
};

const sampleProject: Project = {
  id: 'proj-1',
  projectName: 'Gudang Cikarang',
  clientName: 'PT Sinar Logistik',
  address: 'Jl. Industri Raya 12',
  latitude: -6.28,
  longitude: 107.15,
  radius: 200,
  workDate: '2026-11-23',
  workType: 'Pest Control Rutin',
  scheduledStartTime: '09:00',
  serviceType: 'GENERAL_PEST_CONTROL',
  targetFocus: ['Kecoa'],
  contractType: 'ONE_TIME',
  warrantyMonths: 0,
  createdBy: 'admin-1',
  createdAt: '2026-11-23T01:00:00.000Z',
};

test('isNetworkOfflineError classifies offline, fetch TypeError, timeout, and rejects 4xx validation errors', () => {
  assert.equal(isNetworkOfflineError(new Error('Anything'), false), true);
  assert.equal(isNetworkOfflineError(new TypeError('Failed to fetch'), true), true);
  assert.equal(isNetworkOfflineError(new Error('NetworkError when attempting to fetch resource'), true), true);
  assert.equal(isNetworkOfflineError(new Error('Load failed'), true), true);
  assert.equal(isNetworkOfflineError({ status: 0, message: 'Offline' }, true), true);
  assert.equal(isNetworkOfflineError({ status: 503, message: 'Service Unavailable' }, true), true);

  // Genuine server validation / auth rejection should NOT be mistaken for network offline
  assert.equal(isNetworkOfflineError({ status: 400, message: 'Bad Request' }, true), false);
  assert.equal(isNetworkOfflineError({ status: 403, message: 'Forbidden' }, true), false);
  assert.equal(isNetworkOfflineError(new Error('Password salah'), true), false);
});

test('isConnectionSnapshotUnstable detects slow 2g, high RTT, and very low downlink', () => {
  assert.equal(isConnectionSnapshotUnstable({ effectiveType: '4g', rtt: 80, downlink: 10 }), false);
  assert.equal(isConnectionSnapshotUnstable({ effectiveType: '2g', rtt: 300, downlink: 1 }), true);
  assert.equal(isConnectionSnapshotUnstable({ effectiveType: 'slow-2g', rtt: 200, downlink: 1 }), true);
  assert.equal(isConnectionSnapshotUnstable({ effectiveType: '3g', rtt: 950, downlink: 1.5 }), true);
  assert.equal(isConnectionSnapshotUnstable({ effectiveType: '3g', rtt: 150, downlink: 0.25 }), true);
  assert.equal(isConnectionSnapshotUnstable(null), false);
});

test('resolveSyncStatus maps online, unstable, offline, and syncing states cleanly', () => {
  const online = resolveSyncStatus({
    isOnline: true,
    isSyncing: false,
    isNetworkUnstable: false,
    pendingCount: 0,
  });
  assert.equal(online.state, 'online');
  assert.equal(online.showManualSync, false);

  const unstable = resolveSyncStatus({
    isOnline: true,
    isSyncing: false,
    isNetworkUnstable: true,
    pendingCount: 0,
  });
  assert.equal(unstable.state, 'unstable');
  assert.equal(unstable.showManualSync, true);

  const unstableQueued = resolveSyncStatus({
    isOnline: true,
    isSyncing: false,
    isNetworkUnstable: false,
    pendingCount: 2,
  });
  assert.equal(unstableQueued.state, 'unstable');
  assert.equal(unstableQueued.showManualSync, true);
  assert.match(unstableQueued.label, /2/);

  const offline = resolveSyncStatus({
    isOnline: false,
    isSyncing: false,
    isNetworkUnstable: true,
    pendingCount: 3,
  });
  assert.equal(offline.state, 'offline');
  assert.equal(offline.showManualSync, false);
  assert.match(offline.detail, /belum terkirim/i);
  assert.doesNotMatch(offline.detail, /dikirim saat online/i);

  const syncing = resolveSyncStatus({
    isOnline: true,
    isSyncing: true,
    isNetworkUnstable: true,
    pendingCount: 2,
  });
  assert.equal(syncing.state, 'syncing');
  assert.equal(syncing.showManualSync, false);
});

test('read cache is scoped by user and company, strips private fields, signatures and photo URLs', () => {
  const storage = new MemoryStorage();
  const hugeDataUrl = `data:image/jpeg;base64,${'A'.repeat(25_000)}`;
  const reportWithHugePhoto: WorkReport = {
    ...sampleReport,
    customerFeedback: 'private PIC review',
    customerName: 'Private name',
    customerPhone: 'Private phone',
    customerSignature: 'client signature',
    technicianSignature: 'tech signature',
    reviewNotes: 'review notes',
    photos: [
      {
        id: 'p1',
        photoType: 'CHECK_IN',
        photoTag: null,
        latitude: -6.28,
        longitude: 107.15,
        accuracy: 10,
        distanceToProject: 5,
        isWithinRadius: true,
        capturedAt: '2026-11-23T02:00:00.000Z',
        metadata: {},
        purgedAt: null,
        url: hugeDataUrl,
      },
    ],
  };

  const savedAt = saveTechnicianDataCache('tech-1', 'comp-1', [reportWithHugePhoto], [sampleProject], storage);
  assert.ok(savedAt);

  const loaded = loadTechnicianDataCache('tech-1', 'comp-1', storage);
  assert.ok(loaded);
  assert.equal(loaded!.reports.length, 1);
  assert.equal(loaded!.projects.length, 1);
  assert.equal(loaded!.reports[0].photos[0].url, '');

  // Other user should not see tech-1 cache
  assert.equal(loadTechnicianDataCache('tech-2', 'comp-1', storage), null);

  assert.equal(loadTechnicianDataCache('tech-1', 'comp-2', storage), null);
  assert.equal(loaded!.reports[0].customerFeedback, null);
  assert.equal(loaded!.reports[0].customerSignature, null);
  assert.equal(loaded!.reports[0].technicianSignature, null);
  assert.equal(loaded!.reports[0].customerName, null);
  assert.equal(loaded!.reports[0].customerPhone, null);
  assert.doesNotMatch(storage.getItem(getDataCacheKey('tech-1', 'comp-1'))!, /private PIC review|client signature|tech signature/);
  const legacyKey = 'fw_tech_data_cache_v1_tech-1';
  storage.setItem(legacyKey, JSON.stringify({ version: 1, reports: [sampleReport], projects: [] }));
  clearTechnicianDataCache('tech-1', 'comp-1', storage);
  assert.ok(storage.getItem(legacyKey));
  assert.equal(loadTechnicianDataCache('tech-1', 'comp-1', storage), null);
});

test('auth profile offline cache round-trips and clears cleanly', () => {
  const storage = new MemoryStorage();
  const user: AppUser = {
    uid: 'tech-1',
    name: 'Andi Pratama',
    email: 'andi@gucimas.co.id',
    role: 'TEKNISI_LAPANGAN',
    companyId: 'comp-1',
    isActive: true,
  };
  saveCachedAuthProfile(user, storage);
  const loaded = loadCachedAuthProfile('tech-1', storage);
  assert.deepEqual(loaded, user);
  assert.equal(loadCachedAuthProfile('other-user', storage), null);
  clearCachedAuthProfile('tech-1', storage);
  assert.equal(loadCachedAuthProfile('tech-1', storage), null);
});

test('mismatched cache ownership is rejected and ownerless v1 remains quarantined', () => {
  const storage = new MemoryStorage();
  const key = getDataCacheKey('tech-1', 'comp-1');
  storage.setItem(key, JSON.stringify({ version: 2, ownerUid: 'tech-2', companyId: 'comp-1', reports: [], projects: [], savedAt: new Date().toISOString() }));
  assert.equal(loadTechnicianDataCache('tech-1', 'comp-1', storage), null);
  storage.setItem('fw_tech_data_cache_v1_tech-1', JSON.stringify({ version: 1, reports: [sampleReport], projects: [] }));
  storage.removeItem(key);
  assert.equal(loadTechnicianDataCache('tech-1', 'comp-1', storage), null);
});

test('withNetworkTimeout resolves fast responses and rejects stalled connections as network errors', async () => {
  const fast = await withNetworkTimeout(Promise.resolve('ok'), 100);
  assert.equal(fast, 'ok');

  const slow = new Promise<string>(() => {
    // intentionally never resolves
  });
  await assert.rejects(
    () => withNetworkTimeout(slow, 25),
    (err: unknown) => isNetworkOfflineError(err, true) === true
  );
});
