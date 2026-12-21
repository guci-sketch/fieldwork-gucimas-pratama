import type { AppUser, Project, WorkReport } from '@/entities/types';
import { technicianNamespace } from '@/shared/utils/offlineQueuePolicy';

export type SyncConnectivityState = 'online' | 'unstable' | 'offline' | 'syncing';

export interface NetworkConnectionSnapshot {
  effectiveType?: string;
  rtt?: number;
  downlink?: number;
  saveData?: boolean;
}

export interface SyncStatusInput {
  isOnline: boolean;
  isSyncing: boolean;
  isNetworkUnstable: boolean;
  pendingCount: number;
  lastSyncedAt?: string | null;
}

export interface SyncStatusDescriptor {
  state: SyncConnectivityState;
  label: string;
  shortLabel: string;
  detail: string;
  showManualSync: boolean;
}

export interface TechnicianDataCacheSnapshot {
  version: 2;
  ownerUid: string;
  companyId: string;
  savedAt: string;
  reports: WorkReport[];
  projects: Project[];
}

const DATA_CACHE_PREFIX = 'fw_tech_data_cache_v2:';
const AUTH_PROFILE_CACHE_PREFIX = 'fw_auth_profile_cache_v1_';

export function getDataCacheKey(uid: string, companyId: string): string {
  return `${DATA_CACHE_PREFIX}${technicianNamespace(uid, companyId)}`;
}

export function getAuthProfileCacheKey(uid: string): string {
  return `${AUTH_PROFILE_CACHE_PREFIX}${uid}`;
}

/**
 * Menentukan apakah error berasal dari jaringan terputus / tidak stabil
 * (mencakup browser offline, Supabase fetch TypeError, timeout, dan ApiError status 0/5xx).
 */
export function isNetworkOfflineError(err: unknown, navigatorOnline?: boolean): boolean {
  const online =
    typeof navigatorOnline === 'boolean'
      ? navigatorOnline
      : typeof navigator !== 'undefined'
        ? navigator.onLine
        : true;

  if (!online) return true;
  if (!err) return false;

  const status = typeof err === 'object' && 'status' in err ? Number((err as { status?: unknown }).status) : NaN;
  if (!Number.isNaN(status)) {
    if (status === 0 || status === 408 || status === 502 || status === 503 || status === 504) {
      return true;
    }
    if (status >= 400 && status < 500) {
      return false;
    }
  }

  const name = typeof err === 'object' && 'name' in err ? String((err as { name?: unknown }).name) : '';
  const message =
    err instanceof Error
      ? err.message
      : typeof err === 'object' && 'message' in err
        ? String((err as { message?: unknown }).message)
        : String(err);

  const normalized = `${name} ${message}`.toLowerCase();
  const networkMarkers = [
    'failed to fetch',
    'networkerror',
    'network request failed',
    'load failed',
    'fetch failed',
    'err_internet_disconnected',
    'err_network',
    'timeout',
    'timed out',
    'aborterror',
    'offline',
    'tidak ada koneksi',
    'connection refused',
    'socket hang up',
  ];

  return networkMarkers.some(marker => normalized.includes(marker));
}

/**
 * Menjaga agar panggilan jaringan tidak menggantung terlalu lama pada sinyal seluler yang tidak stabil.
 * Jika melewati batas waktu, melempar Error timeout yang otomatis dikenali oleh isNetworkOfflineError().
 */
export function withNetworkTimeout<T>(promise: Promise<T>, timeoutMs = 5000): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('Request timed out'));
    }, timeoutMs);

    promise.then(
      val => {
        clearTimeout(timer);
        resolve(val);
      },
      err => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

/**
 * Evaluasi Network Information API (jika tersedia pada browser mobile/Android)
 * untuk mendeteksi jaringan sangat lambat / tidak stabil.
 */
export function isConnectionSnapshotUnstable(conn?: NetworkConnectionSnapshot | null): boolean {
  if (!conn) return false;
  const eff = (conn.effectiveType || '').toLowerCase();
  if (eff === 'slow-2g' || eff === '2g') return true;
  if (typeof conn.rtt === 'number' && conn.rtt >= 800) return true;
  if (typeof conn.downlink === 'number' && conn.downlink > 0 && conn.downlink <= 0.4) return true;
  return false;
}

export function readBrowserConnectionSnapshot(): NetworkConnectionSnapshot | null {
  if (typeof navigator === 'undefined') return null;
  const nav = navigator as Navigator & {
    connection?: NetworkConnectionSnapshot;
    mozConnection?: NetworkConnectionSnapshot;
    webkitConnection?: NetworkConnectionSnapshot;
  };
  const conn = nav.connection || nav.mozConnection || nav.webkitConnection;
  if (!conn) return null;
  return {
    effectiveType: conn.effectiveType,
    rtt: conn.rtt,
    downlink: conn.downlink,
    saveData: conn.saveData,
  };
}

export function formatSyncTimeWib(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Jakarta' });
}

/**
 * Mengubah sinyal konektivitas & antrean lokal menjadi status UI yang jelas dan konsisten.
 */
export function resolveSyncStatus(input: SyncStatusInput): SyncStatusDescriptor {
  const { isOnline, isSyncing, isNetworkUnstable, pendingCount, lastSyncedAt } = input;
  const syncedTime = formatSyncTimeWib(lastSyncedAt);

  if (!isOnline) {
    return {
      state: 'offline',
      label: pendingCount > 0 ? `Offline · ${pendingCount}` : 'Offline',
      shortLabel: 'Offline',
      detail:
        pendingCount > 0
          ? `${pendingCount} data lama belum terkirim. Hubungi Admin jika perlu.`
          : 'Mode offline · Draf lokal saja; kirim secara manual saat online.',
      showManualSync: false,
    };
  }

  if (isSyncing) {
    return {
      state: 'syncing',
      label: 'Sinkron...',
      shortLabel: 'Sinkron...',
      detail:
        pendingCount > 0
          ? `Memuat ulang jadwal. ${pendingCount} data lama tidak dikirim otomatis.`
          : 'Memuat ulang jadwal dan laporan terbaru...',
      showManualSync: false,
    };
  }

  if (isNetworkUnstable || pendingCount > 0) {
    const label = pendingCount > 0 ? `Tidak Stabil · ${pendingCount}` : 'Tidak Stabil';
    const detail =
      pendingCount > 0
        ? `Koneksi tidak stabil · ${pendingCount} data lama belum terkirim.`
        : 'Koneksi tidak stabil · Periksa hasil pengiriman sebelum mencoba lagi.';
    return {
      state: 'unstable',
      label,
      shortLabel: 'Tidak Stabil',
      detail,
      showManualSync: true,
    };
  }

  return {
    state: 'online',
    label: 'Online',
    shortLabel: 'Online',
    detail: syncedTime ? `Tersinkron pukul ${syncedTime}` : 'Koneksi tersedia; muat ulang untuk memastikan data terbaru.',
    showManualSync: false,
  };
}

function getStorage(storage?: Storage | null): Storage | null {
  if (storage !== undefined) return storage;
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Read-only snapshot of server data; omit private PIC/risk notes, signatures and
 * any inline or signed photo URLs. No optimistic local attendance/treatment.
 */
function sanitizeReportsForReadCache(reports: WorkReport[]): WorkReport[] {
  return reports.map(rep => ({
    ...rep,
    customerFeedback: null,
    customerSignature: null,
    customerName: null,
    customerPhone: null,
    technicianSignature: null,
    reviewNotes: null,
    riskEvents: [],
    photos: (rep.photos || []).filter(p => !p.id.startsWith('offline-photo-')).map(p => ({
      ...p,
      metadata: {},
      pdfSnapshotUrl: null,
      url: '',
    })),
  }));
}

export function saveTechnicianDataCache(
  uid: string,
  companyId: string,
  reports: WorkReport[],
  projects: Project[],
  storage?: Storage | null
): string | null {
  const store = getStorage(storage);
  if (!store || !uid || !companyId) return null;
  const savedAt = new Date().toISOString();
  const payload: TechnicianDataCacheSnapshot = {
    version: 2,
    ownerUid: uid,
    companyId,
    savedAt,
    reports: sanitizeReportsForReadCache(reports),
    projects,
  };
  try {
    store.setItem(getDataCacheKey(uid, companyId), JSON.stringify(payload));
    return savedAt;
  } catch {
    // Return no timestamp: caller must not claim the snapshot was persisted.
    return null;
  }
}

export function loadTechnicianDataCache(
  uid: string,
  companyId: string,
  storage?: Storage | null
): TechnicianDataCacheSnapshot | null {
  const store = getStorage(storage);
  if (!store || !uid || !companyId) return null;
  try {
    const raw = store.getItem(getDataCacheKey(uid, companyId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<TechnicianDataCacheSnapshot>;
    if (!parsed || parsed.version !== 2 || parsed.ownerUid !== uid || parsed.companyId !== companyId
        || !Array.isArray(parsed.reports) || !Array.isArray(parsed.projects)
        || typeof parsed.savedAt !== 'string' || !Number.isFinite(Date.parse(parsed.savedAt))) return null;
    return {
      version: 2,
      ownerUid: uid,
      companyId,
      savedAt: parsed.savedAt,
      reports: sanitizeReportsForReadCache(parsed.reports),
      projects: parsed.projects,
    };
  } catch {
    return null;
  }
}

export function clearTechnicianDataCache(uid?: string | null, companyId?: string | null, storage?: Storage | null): void {
  const store = getStorage(storage);
  if (!store || !uid || !companyId) return;
  try {
    store.removeItem(getDataCacheKey(uid, companyId));
  } catch {
    // Preserve everything else, including unknown-owner legacy snapshots.
  }
}

export function saveCachedAuthProfile(user: AppUser, storage?: Storage | null): void {
  const store = getStorage(storage);
  if (!store || !user?.uid) return;
  try {
    store.setItem(getAuthProfileCacheKey(user.uid), JSON.stringify(user));
  } catch {
    // ignore storage errors
  }
}

export function loadCachedAuthProfile(uid: string, storage?: Storage | null): AppUser | null {
  const store = getStorage(storage);
  if (!store || !uid) return null;
  try {
    const raw = store.getItem(getAuthProfileCacheKey(uid));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AppUser>;
    if (!parsed || parsed.uid !== uid || !parsed.role || !parsed.name) return null;
    return parsed as AppUser;
  } catch {
    return null;
  }
}

export function clearCachedAuthProfile(uid?: string | null, storage?: Storage | null): void {
  const store = getStorage(storage);
  if (!store) return;
  try {
    if (uid) {
      store.removeItem(getAuthProfileCacheKey(uid));
      return;
    }
    const keys: string[] = [];
    for (let i = 0; i < store.length; i++) {
      const k = store.key(i);
      if (k && k.startsWith(AUTH_PROFILE_CACHE_PREFIX)) keys.push(k);
    }
    keys.forEach(k => store.removeItem(k));
  } catch {
    // ignore storage errors
  }
}

