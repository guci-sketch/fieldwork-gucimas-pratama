import { isUsableLocation } from './locationEvidence';

/** Deterministic RUN-AH reference/test model. This must never be used by the
 * client to authorize attendance. SQL uses authenticated committed actor,
 * tenant-scoped history and its own server clock. */
export const AH_TRAVEL_POLICY = {
  maxAccuracyM: 100,
  minElapsedS: 30,
  maxElapsedS: 6 * 60 * 60,
  minDistanceM: 1000,
  maxSpeedKmh: 160,
} as const;

type Point = { latitude: number; longitude: number; accuracy: number; serverTimeMs: number };
type Baseline = Point & { historyBound: boolean }; // actor/session provenance, NOT proof of GPS authenticity
type InconclusiveReason = 'NO_HISTORY' | 'UNTRUSTED_HISTORY' | 'WEAK_ACCURACY' | 'SHORT_INTERVAL' | 'HISTORY_TOO_OLD';
export type TravelResult =
  | { result: 'INCONCLUSIVE'; reason: InconclusiveReason; distanceLowerBoundM: null; speedLowerBoundKmh: null }
  | { result: 'NO_ANOMALY' | 'SUSPECTED_ANOMALY'; reason: 'TRAVEL_WITHIN_THRESHOLD' | 'TRAVEL_THRESHOLD';
      distanceLowerBoundM: number; speedLowerBoundKmh: number };

const inconclusive = (reason: InconclusiveReason): TravelResult =>
  ({ result: 'INCONCLUSIVE', reason, distanceLowerBoundM: null, speedLowerBoundKmh: null });

/** Same clamped Haversine formula and radius as fieldwork_k_distance in SQL. */
export function ahHaversineMeters(a: Pick<Point, 'latitude' | 'longitude'>, b: Pick<Point, 'latitude' | 'longitude'>): number {
  const radians = Math.PI / 180;
  const component = Math.sin((b.latitude - a.latitude) * radians / 2) ** 2 +
    Math.cos(a.latitude * radians) * Math.cos(b.latitude * radians) *
    Math.sin((b.longitude - a.longitude) * radians / 2) ** 2;
  return 6371000 * 2 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, component))));
}

/** Assess already validated server metrics. Uncertainty may remove the apparent
 * movement; strict thresholds are conservative and never prove fraud. */
export function evaluateTravelMetrics(distanceM: number, priorAccuracy: number, currentAccuracy: number, elapsedSeconds: number): TravelResult {
  if (!Number.isFinite(currentAccuracy) || currentAccuracy <= 0) return inconclusive('UNTRUSTED_HISTORY');
  if (currentAccuracy > AH_TRAVEL_POLICY.maxAccuracyM) return inconclusive('WEAK_ACCURACY');
  if (![distanceM, priorAccuracy, elapsedSeconds].every(Number.isFinite) ||
      distanceM < 0 || priorAccuracy <= 0 || elapsedSeconds < 0) {
    return inconclusive('UNTRUSTED_HISTORY');
  }
  if (priorAccuracy > AH_TRAVEL_POLICY.maxAccuracyM) return inconclusive('WEAK_ACCURACY');
  if (elapsedSeconds < AH_TRAVEL_POLICY.minElapsedS) return inconclusive('SHORT_INTERVAL');
  if (elapsedSeconds > AH_TRAVEL_POLICY.maxElapsedS) return inconclusive('HISTORY_TOO_OLD');
  const distanceLowerBoundM = Math.max(0, distanceM - priorAccuracy - currentAccuracy);
  const speedLowerBoundKmh = distanceLowerBoundM / elapsedSeconds * 3.6;
  const suspect = distanceLowerBoundM > AH_TRAVEL_POLICY.minDistanceM && speedLowerBoundKmh > AH_TRAVEL_POLICY.maxSpeedKmh;
  return {
    result: suspect ? 'SUSPECTED_ANOMALY' : 'NO_ANOMALY',
    reason: suspect ? 'TRAVEL_THRESHOLD' : 'TRAVEL_WITHIN_THRESHOLD',
    distanceLowerBoundM, speedLowerBoundKmh,
  };
}

export function evaluateTravel(previous: Baseline | null, current: Point): TravelResult {
  // SQL must reject invalid current persisted evidence before assessment. For
  // this non-authoritative reference, invalid fixtures only yield inconclusive.
  if (!Number.isFinite(current.serverTimeMs) || !isUsableLocation(current.latitude, current.longitude, current.accuracy)) {
    return inconclusive('UNTRUSTED_HISTORY');
  }
  // Match SQL ordering: a weak current sample is inconclusive even when
  // there is no previous observation, or previous evidence is untrusted.
  if (current.accuracy > AH_TRAVEL_POLICY.maxAccuracyM) return inconclusive('WEAK_ACCURACY');
  if (!previous) return inconclusive('NO_HISTORY');
  if (!previous.historyBound || !Number.isFinite(previous.serverTimeMs) ||
      !isUsableLocation(previous.latitude, previous.longitude, previous.accuracy)) {
    return inconclusive('UNTRUSTED_HISTORY');
  }
  return evaluateTravelMetrics(ahHaversineMeters(previous, current), previous.accuracy, current.accuracy,
    (current.serverTimeMs - previous.serverTimeMs) / 1000);
}
