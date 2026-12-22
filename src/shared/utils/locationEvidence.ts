import type { WorkReport } from '@/entities/types';

/** Check reported GPS values; this validates their shape, not their authenticity. */
export function isUsableLocation(latitude: unknown, longitude: unknown, accuracy: unknown): boolean {
  return typeof latitude === 'number' && Number.isFinite(latitude) && latitude >= -90 && latitude <= 90 &&
    typeof longitude === 'number' && Number.isFinite(longitude) && longitude >= -180 && longitude <= 180 &&
    !(latitude === 0 && longitude === 0) &&
    typeof accuracy === 'number' && Number.isFinite(accuracy) && accuracy > 0;
}

export function requireUsableLocation(evidence: {latitude: unknown; longitude: unknown; accuracy: unknown}): void {
  if (!isUsableLocation(evidence.latitude, evidence.longitude, evidence.accuracy)) {
    throw new Error('Lokasi perangkat tidak valid. Aktifkan GPS lalu coba lagi.');
  }
}

/** A missing project anchor cannot yet be safely bootstrapped with mandatory review. */
export function requireProjectAnchor(latitude: unknown, longitude: unknown): void {
  if (!isUsableLocation(latitude, longitude, 1)) {
    throw new Error('Pin lokasi proyek belum ditetapkan. Hubungi Admin; check-in sementara belum tersedia.');
  }
}

/** Respect persisted check-in evidence; adding a canonical project pin cannot
 * retroactively validate a report that started with a provisional anchor. */
export function hasProvisionalReportAnchor(report: Pick<WorkReport, 'projectLatitude' | 'projectLongitude' | 'riskEvents'> & Partial<Pick<WorkReport, 'photos' | 'projectAnchorVerification'>>): boolean {
  return report.projectAnchorVerification === 'PROVISIONAL' || !isUsableLocation(report.projectLatitude, report.projectLongitude, 1) ||
    (report.riskEvents || []).some(event => event.eventType === 'PROVISIONAL_PIN') ||
    (report.photos || []).some(photo => photo.photoType === 'CHECK_IN' &&
      (photo.metadata?.anchorProvisional === true || photo.metadata?.anchorProvisional === 'true'));
}

/** For user-facing previews, an unknown creator must not confer a valid radius.
 * Do not overwrite recorded server attendance or classify a report as actually provisional just from uncertainty. */
export function isReportAnchorUnverified(report: Parameters<typeof hasProvisionalReportAnchor>[0]): boolean {
  return hasProvisionalReportAnchor(report) || report.projectAnchorVerification === 'UNKNOWN';
}
