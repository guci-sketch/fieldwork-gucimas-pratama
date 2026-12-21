import assert from 'node:assert/strict';
import test from 'node:test';
import { effectiveRiskConfig, RISK_CONFIG_KEYS, RISK_CONFIG_COLUMNS } from './riskConfigRead';

const row: Record<string, unknown> = Object.fromEntries(Object.values(RISK_CONFIG_KEYS).map((key, n) => [key, n + 1]));
Object.assign(row, { require_progress_photo: false, short_duration_critical_minutes: 30, short_duration_warning_minutes: 60,
  review_threshold: 45, high_risk_threshold: 60, critical_threshold: 75, low_risk_threshold: 22 });

test('risk config reads complete persisted global values not client defaults', () => {
  const config = effectiveRiskConfig(row, null);
  assert.equal(config.reviewThreshold, 45);
  assert.equal(config.criticalThreshold, 75);
  assert.equal(config.requireProgressPhoto, false);
  assert.equal(config.outsideRadiusPoints, row.outside_radius_points);
  assert.equal(Object.keys(config).length, 19);
  assert.equal(RISK_CONFIG_COLUMNS.split(',').length, 19);
});

test('only recognized bounded scalar tenant overrides match the attendance RPC', () => {
  const config = effectiveRiskConfig(row, {
    outsideRadiusPoints: 49, requireProgressPhoto: true, minTotalPhotos: -1,
    reviewThreshold: '50', shortDurationWarningMinutes: 1.5, lateCheckinPoints: 1000001,
    unrecognized: 77,
  });
  assert.equal(config.outsideRadiusPoints, 49);
  assert.equal(config.requireProgressPhoto, true);
  assert.equal(config.reviewThreshold, 45);
  assert.equal(config.shortDurationWarningMinutes, 60);
  assert.equal(config.lateCheckinPoints, row.late_checkin_points);
  assert.equal(config.minTotalPhotos, row.min_total_photos);
  assert.equal(Object.prototype.hasOwnProperty.call(config, 'unrecognized'), false);
});

test('missing global values and invalid effective thresholds fail closed', () => {
  assert.throws(() => effectiveRiskConfig(null, {}));
  assert.throws(() => effectiveRiskConfig({...row, require_progress_photo: null}, {}));
  assert.throws(() => effectiveRiskConfig(row, { reviewThreshold: 0 }));
  assert.throws(() => effectiveRiskConfig(row, { shortDurationCriticalMinutes: 61 }));
  assert.throws(() => effectiveRiskConfig(row, { highRiskThreshold: 100 }));
});
