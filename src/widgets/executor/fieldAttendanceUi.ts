import type { WorkReport } from '@/entities/types';
import { isUsableLocation } from '@/shared/utils/locationEvidence';
import { calculatePreciseDistanceMeters } from '@/shared/utils/geo';
import { resolveSyncStatus, type SyncStatusInput } from './offlineSyncUtils';

export type AttendanceAnchor = {
  latitude: number;
  longitude: number;
  provisional: boolean;
  radius: number;
};

/** A provisional pin is report-local. It never confers validation, including at checkout. */
export function resolveAttendanceAnchor(report: Pick<WorkReport,
  'projectLatitude' | 'projectLongitude' | 'projectRadius' |
  'checkInLatitude' | 'checkInLongitude' | 'checkInAccuracy' | 'riskEvents'>): AttendanceAnchor {
  const radius = Number.isFinite(report.projectRadius) && report.projectRadius > 0 ? report.projectRadius : 100;
  const canonical = isUsableLocation(report.projectLatitude, report.projectLongitude, 1);
  const provisional = !canonical || (report.riskEvents || []).some(event => event.eventType === 'PROVISIONAL_PIN');
  if (provisional) {
    return isUsableLocation(report.checkInLatitude, report.checkInLongitude, report.checkInAccuracy)
      ? { latitude: report.checkInLatitude!, longitude: report.checkInLongitude!, radius, provisional }
      : { latitude: 0, longitude: 0, radius, provisional };
  }
  return { latitude: report.projectLatitude, longitude: report.projectLongitude, radius, provisional };
}

export function assessAttendancePreview(anchor: AttendanceAnchor, gps: { latitude: number; longitude: number; accuracy: number }) {
  const hasAnchor = isUsableLocation(anchor.latitude, anchor.longitude, 1);
  const usableGps = isUsableLocation(gps.latitude, gps.longitude, gps.accuracy);
  const distance = hasAnchor && usableGps
    ? calculatePreciseDistanceMeters(gps, anchor)
    : null;
  const provisional = anchor.provisional || !hasAnchor;
  const withinRadius = usableGps && !provisional && distance !== null && distance <= anchor.radius;
  return { distance, provisional, withinRadius };
}

export function attendanceSavedMessage(operation: 'CHECK_IN' | 'CHECK_OUT' | 'PROGRESS', refreshed: boolean, review: boolean) {
  const base = operation === 'CHECK_IN' ? 'Check-in tercatat.'
    : operation === 'CHECK_OUT' ? 'Pekerjaan tersimpan.'
    : 'Foto progres tersimpan.';
  return [base, review ? 'Wajib tinjauan Admin.' : '', refreshed ? '' : 'Daftar terbaru belum dapat dimuat; coba muat ulang.']
    .filter(Boolean).join(' ');
}

/** Network availability is not evidence of a successful schedule refresh. */
export function resolveFieldSyncStatus(input: SyncStatusInput & { freshness: 'loading' | 'fresh' | 'stale' }) {
  const base = resolveSyncStatus(input);
  if (!input.isOnline) return { ...base, detail: 'Offline. Jadwal terakhir mungkin sudah berubah; bukti GPS dan foto tidak dikirim offline.' };
  if (input.isSyncing || input.freshness === 'loading') {
    return { ...base, state: 'syncing' as const, label: 'Memuat...', shortLabel: 'Memuat...', detail: 'Memuat ulang jadwal dan laporan.', showManualSync: false };
  }
  if (input.freshness === 'stale') {
    return { ...base, state: 'unstable' as const, label: 'Data belum terbaru', shortLabel: 'Belum terbaru', detail: 'Gagal memuat data terbaru. Coba muat ulang sebelum memulai pekerjaan.', showManualSync: true };
  }
  if (input.pendingCount > 0) {
    return { ...base, state: 'unstable' as const, label: `Antrean lama · ${input.pendingCount}`, shortLabel: 'Antrean lama', detail: 'Jadwal termuat. Antrean lama tidak dikirim ulang otomatis; koordinasikan dengan Admin.', showManualSync: true };
  }
  return base;
}
