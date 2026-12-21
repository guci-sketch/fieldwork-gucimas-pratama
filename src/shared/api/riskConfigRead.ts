import type { RiskConfig } from '@/entities/types';

/** Same recognized key mapping as the RUN-K attendance function (global row + company overrides). */
export const RISK_CONFIG_KEYS: Record<keyof RiskConfig, string> = {
  lateCheckinThresholdMinutes: 'late_checkin_threshold_minutes',
  lateCheckinPoints: 'late_checkin_points',
  outsideRadiusPoints: 'outside_radius_points',
  shortDurationCriticalMinutes: 'short_duration_critical_minutes',
  shortDurationCriticalPoints: 'short_duration_critical_points',
  shortDurationWarningMinutes: 'short_duration_warning_minutes',
  shortDurationWarningPoints: 'short_duration_warning_points',
  minTotalPhotos: 'min_total_photos',
  minTotalPhotosPoints: 'min_total_photos_points',
  requireProgressPhoto: 'require_progress_photo',
  noProgressPhotoPoints: 'no_progress_photo_points',
  locationDriftThresholdMeters: 'location_drift_threshold_meters',
  locationDriftPoints: 'location_drift_points',
  missingTreatmentRecordPoints: 'missing_treatment_record_points',
  fumigationMissingAerationPoints: 'fumigation_missing_aeration_points',
  reviewThreshold: 'review_threshold',
  highRiskThreshold: 'high_risk_threshold',
  criticalThreshold: 'critical_threshold',
  lowRiskThreshold: 'low_risk_threshold',
};
export const RISK_CONFIG_COLUMNS = Object.values(RISK_CONFIG_KEYS).join(',');

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isValidScalar(key: keyof RiskConfig, value: unknown): boolean {
  return key === 'requireProgressPhoto' ? typeof value === 'boolean'
    : typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 1000000;
}

/** Build the display from persisted values, never from hardcoded defaults.
 * Invalid override keys are ignored exactly as in RUN-K. Invalid base data or
 * inverted thresholds cannot be shown as a usable config; RUN-K also rejects
 * these effective threshold inversions at attendance commit.
 */
export function effectiveRiskConfig(globalRow: unknown, override: unknown): RiskConfig {
  if (!isObject(globalRow)) throw new Error('Konfigurasi risiko global tidak tersedia.');
  const base: Record<string, unknown> = {};
  for (const key of Object.keys(RISK_CONFIG_KEYS) as (keyof RiskConfig)[]) {
    const value = globalRow[RISK_CONFIG_KEYS[key]];
    const candidate = isObject(override) ? override[key] : undefined;
    if (isValidScalar(key, candidate)) base[key] = candidate;
    else if (isValidScalar(key, value)) base[key] = value;
    else throw new Error('Konfigurasi risiko belum valid.');
  }
  const config = base as unknown as RiskConfig;
  if (config.reviewThreshold <= 0 || config.criticalThreshold < config.highRiskThreshold ||
    config.highRiskThreshold < config.reviewThreshold || config.reviewThreshold < config.lowRiskThreshold ||
    config.shortDurationCriticalMinutes > config.shortDurationWarningMinutes) {
    throw new Error('Ambang batas risiko sistem belum valid.');
  }
  return config;
}
