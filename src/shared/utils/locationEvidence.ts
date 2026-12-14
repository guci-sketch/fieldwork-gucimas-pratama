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
