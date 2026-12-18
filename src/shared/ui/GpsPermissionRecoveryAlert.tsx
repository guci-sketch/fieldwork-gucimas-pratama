import { MapPin, RefreshCw } from 'lucide-react';
import { gpsHelp, type GpsFailureKind } from '@/shared/utils/deviceGps';

export type GpsAlertStatus = 'checking' | 'prompt' | GpsFailureKind;

export function gpsAlertCopy(status: GpsAlertStatus) {
  if (status === 'checking') return { title: 'Memeriksa lokasi', description: 'Tunggu sebentar. GPS sedang mencari lokasi perangkat.', action: 'Memeriksa GPS...' };
  if (status === 'prompt') return { title: 'Izinkan akses lokasi', description: 'Ketuk Izinkan saat permintaan lokasi muncul.', action: 'Izinkan GPS' };
  if (status === 'permission') return { title: 'Akses lokasi terputus', description: 'GPS HP bisa aktif, tetapi izin lokasi situs belum tersedia.', action: 'Sambungkan Kembali' };
  return { title: 'Lokasi belum tersedia', description: status === 'invalid' ? 'Sampel lokasi tidak valid. Aktifkan lokasi akurat lalu coba lagi.' : gpsHelp(status), action: 'Coba Lagi' };
}

/** A user gesture requests real browser geolocation; the app cannot reset OS/site permissions. */
export function GpsPermissionRecoveryAlert({ status, onRetry, onCancel, cancelLabel = 'Batal', titleId, dark = false }: {
  status: GpsAlertStatus;
  onRetry: () => void;
  onCancel?: () => void;
  cancelLabel?: string;
  titleId?: string;
  dark?: boolean;
}) {
  const copy = gpsAlertCopy(status);
  return <div data-testid="gps-recovery-alert" data-gps-status={status} className={`w-full space-y-3 rounded-2xl border p-4 ${dark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-[var(--bg-primary)] border-[var(--border-subtle)] text-[var(--text-primary)]'}`}>
    <div className="flex items-start gap-3">
      <MapPin size={24} className="shrink-0 text-emerald-600" aria-hidden="true" />
      <div className="min-w-0" role={status === 'checking' || status === 'prompt' ? 'status' : 'alert'}>
        <h2 id={titleId} className="text-base font-bold">{copy.title}</h2>
        <p className="text-sm leading-relaxed mt-1">{copy.description}</p>
      </div>
    </div>
    <button type="button" data-testid="gps-recovery-action" disabled={status === 'checking'} onClick={onRetry}
      className="w-full min-h-12 px-3 rounded-xl bg-[#1A5C38] text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60">
      <RefreshCw size={16} aria-hidden="true" className={status === 'checking' ? 'animate-spin motion-reduce:animate-none' : ''} />{copy.action}
    </button>
    {status === 'permission' && <div className="text-xs leading-relaxed">
      <p>Masih diblokir? Buka pengaturan situs di samping alamat web, pilih <strong>Lokasi → Izinkan</strong>, lalu kembali ke sini.</p>
      <p className="mt-1">Jika perlu, izinkan lokasi untuk aplikasi browser di pengaturan HP. Tidak perlu memuat ulang.</p>
    </div>}
    {onCancel && <button type="button" onClick={onCancel} className={`w-full min-h-11 rounded-xl border text-sm font-semibold ${dark ? 'border-slate-700 bg-slate-800 text-white' : 'border-[var(--border-subtle)]'}`}>{cancelLabel}</button>}
  </div>;
}
