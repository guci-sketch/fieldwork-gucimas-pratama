/** Strict projection of the private Admin assessment RPC; unknown/unverified is never success. */
export const assessmentReasons = {
  NO_HISTORY: 'Belum ada riwayat presensi yang dapat dibandingkan.',
  WEAK_ACCURACY: 'Akurasi lokasi belum cukup untuk membandingkan perpindahan.',
  SHORT_INTERVAL: 'Selang waktu terlalu singkat untuk penilaian perjalanan.',
  HISTORY_TOO_OLD: 'Riwayat presensi sebelumnya terlalu lama.',
  TRAVEL_THRESHOLD: 'Perpindahan lokasi perlu diperiksa berdasarkan jarak dan waktu server.',
  TRAVEL_WITHIN_THRESHOLD: 'Tidak ada indikasi perpindahan tidak wajar pada sampel yang dinilai.',
  UNTRUSTED_HISTORY: 'Riwayat presensi belum cukup tepercaya untuk dibandingkan.',
} as const;

export type LocationAssessment = {
  action: 'CHECK_IN' | 'CHECK_OUT';
  assessedAt: string;
  result: 'INCONCLUSIVE' | 'NO_ANOMALY' | 'SUSPECTED_ANOMALY';
  reason: keyof typeof assessmentReasons;
  provenance: 'WEB_UNVERIFIED';
  deviceIntegrity: 'WEB_UNVERIFIED';
  evidenceIntegrity: 'CHALLENGE_BOUND' | 'UNBOUND';
  policyMode: 'OBSERVE' | 'REVIEW';
  policyVersion: number;
  distanceLowerBoundM: number | null;
  speedLowerBoundKmh: number | null;
};

function nonnegativeMetric(value: unknown): value is number | null {
  return value === null || (typeof value === 'number' && Number.isFinite(value) && value >= 0);
}

export function parseLocationAssessments(value: unknown): LocationAssessment[] {
  if (!Array.isArray(value) || value.length > 2) throw new Error('Ringkasan evaluasi lokasi tidak valid.');
  const actions = new Set<string>();
  return value.map((item: unknown) => {
    if (!item || typeof item !== 'object') throw new Error('Ringkasan evaluasi lokasi tidak valid.');
    const row = item as Record<string, unknown>;
    if ((row.action !== 'CHECK_IN' && row.action !== 'CHECK_OUT') || actions.has(row.action) ||
      typeof row.assessedAt !== 'string' || !Number.isFinite(Date.parse(row.assessedAt)) ||
      (row.result !== 'INCONCLUSIVE' && row.result !== 'NO_ANOMALY' && row.result !== 'SUSPECTED_ANOMALY') ||
      typeof row.reason !== 'string' || !Object.hasOwn(assessmentReasons, row.reason) ||
      row.provenance !== 'WEB_UNVERIFIED' || row.deviceIntegrity !== 'WEB_UNVERIFIED' ||
      (row.evidenceIntegrity !== 'CHALLENGE_BOUND' && row.evidenceIntegrity !== 'UNBOUND') ||
      (row.policyMode !== 'OBSERVE' && row.policyMode !== 'REVIEW') ||
      typeof row.policyVersion !== 'number' || !Number.isSafeInteger(row.policyVersion) || row.policyVersion < 1 ||
      !nonnegativeMetric(row.distanceLowerBoundM) || !nonnegativeMetric(row.speedLowerBoundKmh) ||
      (row.result === 'NO_ANOMALY' && row.reason !== 'TRAVEL_WITHIN_THRESHOLD') ||
      (row.result === 'SUSPECTED_ANOMALY' && row.reason !== 'TRAVEL_THRESHOLD') ||
      (row.result === 'INCONCLUSIVE' && (row.reason === 'TRAVEL_WITHIN_THRESHOLD' || row.reason === 'TRAVEL_THRESHOLD' ||
        row.distanceLowerBoundM !== null || row.speedLowerBoundKmh !== null)) ||
      (row.result !== 'INCONCLUSIVE' && (row.distanceLowerBoundM === null || row.speedLowerBoundKmh === null))) {
      throw new Error('Ringkasan evaluasi lokasi tidak valid.');
    }
    actions.add(row.action);
    return {
      action: row.action, assessedAt: row.assessedAt, result: row.result,
      reason: row.reason as keyof typeof assessmentReasons, provenance: row.provenance,
      deviceIntegrity: row.deviceIntegrity, evidenceIntegrity: row.evidenceIntegrity,
      policyMode: row.policyMode, policyVersion: row.policyVersion,
      distanceLowerBoundM: row.distanceLowerBoundM, speedLowerBoundKmh: row.speedLowerBoundKmh,
    };
  });
}

/** Only missing RPC/schema cache indicates pre-AH server. Other errors remain explicit. */
export function isMissingLocationAssessmentRpc(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const e = error as { code?: string; message?: string };
  if (typeof e.message !== 'string') return false;
  const signature = '(?:"?public"?\\.)?"?fieldwork_ah_read_assessment"?\\([^\\r\\n]*\\)';
  return (e.code === 'PGRST202' && new RegExp(`^Could not find the function ${signature} in the schema cache\\.?$`, 'i').test(e.message)) ||
    (e.code === '42883' && new RegExp(`^function ${signature} does not exist\\.?$`, 'i').test(e.message));
}

/** Import only on actual detail load, keeping this adapter independently testable. */
export async function loadAdminLocationAssessment(reportId: string, companyId: string): Promise<LocationAssessment[] | null> {
  const { getActor } = await import('./workReports');
  const actor = await getActor();
  if (!['ADMIN', 'SUPERADMIN'].includes(actor.user.role) || actor.companyId !== companyId) {
    throw new Error('Akses ringkasan evaluasi lokasi tidak tersedia.');
  }
  actor.ensureActor();
  const { data, error } = await actor.client.rpc('fieldwork_ah_read_assessment', { p_report_id: reportId });
  actor.ensureActor();
  if (isMissingLocationAssessmentRpc(error)) return null;
  if (error) throw new Error('Ringkasan evaluasi lokasi belum dapat dimuat.');
  return parseLocationAssessments(data);
}
