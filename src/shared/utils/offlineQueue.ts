/**
 * Legacy evidence quarantine. No remote writes, no replay or deletion.
 * Keeping the original IndexedDB name/version preserves old items for controlled recovery;
 * records without a verified owner and company are never shown to another user.
 */
import type { EvidencePayload, TreatmentInput } from '@/shared/api/workReports';
import { useAuthStore } from '@/app/store/authStore';
import {
  technicianScope, sameTechnicianScope, ownedQueueItems,
  OFFLINE_FIELD_EVIDENCE_ERROR, OFFLINE_TREATMENT_ERROR, OFFLINE_REPLAY_DISABLED,
  type QueueOwnership,
} from './offlineQueuePolicy';

export type QueuedAction = 'CHECK_IN' | 'PROGRESS' | 'CHECK_OUT' | 'TREATMENT' | 'GPS';

interface LegacyQueuedItem extends QueueOwnership {
  id: string;
  action: QueuedAction;
  reportId: string;
  queuedAt: string;
  // A legacy record may contain sensitive evidence; never return its payload.
}

const DB_NAME = 'fieldwork_offline_v2';
const STORE = 'queue';
let dbPromise: Promise<IDBDatabase> | undefined;

function openDb(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(STORE)) {
          req.result.createObjectStore(STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => {
        req.result.onversionchange = () => {
          req.result.close();
          dbPromise = undefined;
        };
        resolve(req.result);
      };
      req.onerror = () => reject(req.error);
    }).catch(err => { dbPromise = undefined; throw err; });
  }
  return dbPromise;
}

let sessionEpoch = 0;
const getScope = () => {
  const state = useAuthStore.getState();
  return state.loading ? null : technicianScope(state.user);
};
useAuthStore.subscribe((state, previous) => {
  const a = state.loading ? null : technicianScope(state.user);
  const b = previous.loading ? null : technicianScope(previous.user);
  if (!sameTechnicianScope(a, b)) sessionEpoch++;
});

async function readOwned(): Promise<LegacyQueuedItem[]> {
  const scope = getScope();
  const epoch = sessionEpoch;
  if (!scope) return [];
  const db = await openDb();
  if (epoch !== sessionEpoch || !sameTechnicianScope(scope, getScope())) return [];
  const records = await new Promise<LegacyQueuedItem[]>((resolve, reject) => {
    const req = db.transaction(STORE, 'readonly').objectStore(STORE).getAll();
    req.onsuccess = () => resolve(req.result as LegacyQueuedItem[]);
    req.onerror = () => reject(req.error);
  });
  if (epoch !== sessionEpoch || !sameTechnicianScope(scope, getScope())) return [];
  return ownedQueueItems(records, scope);
}

export async function enqueue(_action: QueuedAction, _reportId: string, _evidence: EvidencePayload): Promise<void> {
  throw new Error(OFFLINE_FIELD_EVIDENCE_ERROR);
}
export async function enqueueGps(_latitude: number, _longitude: number, _accuracy: number): Promise<void> {
  throw new Error(OFFLINE_FIELD_EVIDENCE_ERROR);
}
export async function enqueueTreatment(_reportId: string, _input: TreatmentInput): Promise<void> {
  throw new Error(OFFLINE_TREATMENT_ERROR);
}

/** No queued items are eligible for automatic replay, even after reconnect. */
export async function getQueueLength(): Promise<number> { return 0; }

export async function syncQueue(_onProgress?: (remaining: number) => void): Promise<{
  synced: number; failed: boolean; dropped: number; reason: string;
}> {
  return { synced: 0, failed: true, dropped: 0, reason: OFFLINE_REPLAY_DISABLED };
}

export async function getDeadLetters(): Promise<Array<{
  id: string; action: QueuedAction; reportId: string; queuedAt: string; reason: string;
}>> {
  return (await readOwned()).map(({ id, action, reportId, queuedAt }) => ({
    id, action, reportId, queuedAt, reason: OFFLINE_REPLAY_DISABLED,
  }));
}

/** There is no active mutation queue. Quarantined scoped records are listed above. */
export async function getPendingQueueSummary(): Promise<Array<{
  id: string; action: QueuedAction; reportId: string; queuedAt: string;
}>> { return []; }

/** Old queues and drafts may contain the only copy of unsent work. Never purge them implicitly. */
export async function clearSafeTechnicianCache(): Promise<number> { return 0; }
