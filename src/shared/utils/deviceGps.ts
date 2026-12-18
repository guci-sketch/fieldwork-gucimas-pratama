import { isUsableLocation } from './locationEvidence';

export type GpsFailureKind = 'permission' | 'unavailable' | 'timeout' | 'unsupported' | 'insecure' | 'offline' | 'invalid' | 'unknown';
export class DeviceGpsError extends Error {
  constructor(readonly kind: GpsFailureKind) { super(gpsHelp(kind)); this.name = 'DeviceGpsError'; }
}
export function gpsHelp(kind: GpsFailureKind): string {
  switch (kind) {
    case 'permission': return 'Izin lokasi situs belum diizinkan, meskipun GPS HP menyala. Buka ikon pengaturan situs di samping alamat web → Izin → Lokasi → Izinkan. Pastikan Chrome juga memiliki izin lokasi di Pengaturan HP, lalu coba lagi.';
    case 'unavailable': return 'Lokasi belum ditemukan. Nyalakan layanan lokasi HP, aktifkan lokasi akurat jika tersedia, dan coba di area terbuka.';
    case 'timeout': return 'Pencarian lokasi terlalu lama. Pastikan GPS aktif dan sinyal cukup, lalu coba lagi.';
    case 'unsupported': return 'Peramban ini tidak mendukung lokasi. Gunakan Chrome atau Safari versi terbaru.';
    case 'insecure': return 'Akses lokasi membutuhkan koneksi HTTPS. Buka alamat Fieldwork yang resmi.';
    case 'offline': return 'Internet wajib untuk melanjutkan. Sambungkan internet lalu coba lagi.';
    case 'invalid': return 'Perangkat tidak memberikan sampel lokasi yang valid. Aktifkan lokasi akurat lalu coba lagi.';
    default: return 'Lokasi belum dapat dibaca. Periksa izin situs, izin lokasi aplikasi browser, dan GPS HP, lalu coba lagi.';
  }
}
export function gpsFailureKind(error: unknown): GpsFailureKind {
  if (error instanceof DeviceGpsError) return error.kind;
  const e = error as { code?: number; name?: string } | undefined;
  if (e?.code === 1 || e?.name === 'NotAllowedError' || e?.name === 'SecurityError') return 'permission';
  if (e?.code === 2) return 'unavailable';
  if (e?.code === 3 || e?.name === 'TimeoutError') return 'timeout';
  return 'unknown';
}
export async function queryLocationPermission(nav: Pick<Navigator, 'permissions'> = navigator): Promise<PermissionStatus | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    if (!nav.permissions?.query) return null;
    return await Promise.race([nav.permissions.query({ name: 'geolocation' }),
      new Promise<null>(resolve => { timer = setTimeout(() => resolve(null), 2000); })]);
  } catch { return null; } // Safari/older browsers: actual geolocation callback is authoritative.
  finally { clearTimeout(timer); }
}
export const validGpsSample = (pos: GeolocationPosition, now = Date.now()) =>
  Boolean(pos?.coords) && isUsableLocation(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy) &&
  Number.isFinite(pos.timestamp) && Math.abs(now - pos.timestamp) <= 120_000;

type GpsEnvironment = Pick<Navigator, 'geolocation' | 'onLine'>;
type ReadOptions = { signal?: AbortSignal; env?: GpsEnvironment; secure?: boolean; highTimeout?: number; fallbackTimeout?: number; refineMs?: number };
/** Permission denial never falls back or manufactures coordinates. Each attempt has a wall-clock limit. */
export async function readFreshDeviceLocation(options: ReadOptions = {}): Promise<GeolocationPosition> {
  const { signal, env = navigator, secure = globalThis.isSecureContext !== false,
    highTimeout = 10_000, fallbackTimeout = 15_000, refineMs = 0 } = options;
  const aborted = () => new DOMException('Cancelled', 'AbortError');
  if (signal?.aborted) throw aborted();
  if (!secure) throw new DeviceGpsError('insecure');
  if (!env.onLine) throw new DeviceGpsError('offline');
  if (!env.geolocation?.getCurrentPosition) throw new DeviceGpsError('unsupported');

  const attempt = (enableHighAccuracy: boolean, timeout: number) => new Promise<GeolocationPosition>((resolve, reject) => {
    let settled = false;
    const finish = (err?: unknown, pos?: GeolocationPosition) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', cancel);
      if (err) reject(err); else resolve(pos!);
    };
    const cancel = () => finish(aborted());
    const timer = setTimeout(() => finish(new DeviceGpsError('timeout')), timeout + 1000);
    signal?.addEventListener('abort', cancel, { once: true });
    if (signal?.aborted) { cancel(); return; }
    try {
      env.geolocation.getCurrentPosition(pos => {
        if (!env.onLine) finish(new DeviceGpsError('offline'));
        else if (!validGpsSample(pos)) finish(new DeviceGpsError('invalid'));
        else finish(undefined, pos);
      }, error => finish(new DeviceGpsError(gpsFailureKind(error))),
      { enableHighAccuracy, timeout, maximumAge: 0 });
    } catch (error) { finish(new DeviceGpsError(gpsFailureKind(error))); }
  });
  let best: GeolocationPosition;
  try { best = await attempt(true, highTimeout); }
  catch (error) {
    if (signal?.aborted) throw aborted();
    if (!['unavailable','timeout','invalid'].includes(gpsFailureKind(error))) throw error;
    best = await attempt(false, fallbackTimeout);
  }
  if (signal?.aborted) throw aborted();
  if (!refineMs || best.coords.accuracy <= 30 || !env.geolocation.watchPosition) return best;
  // Brief accuracy improvement, never replacing a valid sample with an invalid one.
  return new Promise((resolve, reject) => {
    let settled = false;
    let watch: number | undefined;
    const finish = (error?: unknown) => {
      if (settled) return;
      settled = true; clearTimeout(timer);
      if (watch !== undefined) env.geolocation.clearWatch(watch);
      signal?.removeEventListener('abort', cancel);
      if (error) reject(error); else if (!env.onLine) reject(new DeviceGpsError('offline')); else resolve(best);
    };
    const cancel = () => finish(aborted());
    const timer = setTimeout(() => finish(), refineMs);
    signal?.addEventListener('abort', cancel, { once: true });
    if (signal?.aborted) { cancel(); return; }
    try {
      watch = env.geolocation.watchPosition(pos => {
        if (settled || !validGpsSample(pos)) return;
        if (pos.coords.accuracy < best.coords.accuracy) best = pos;
        if (best.coords.accuracy <= 20) finish();
      }, error => {
        if (gpsFailureKind(error) === 'permission') finish(new DeviceGpsError('permission'));
      }, { enableHighAccuracy: true, maximumAge: 0, timeout: refineMs });
      if (settled) env.geolocation.clearWatch(watch);
    } catch (error) {
      finish(gpsFailureKind(error) === 'permission' ? new DeviceGpsError('permission') : undefined);
    }
  });
}
