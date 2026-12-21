import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { RiskConfigPanel } from './RiskConfigPanel';
import { effectiveRiskConfig, RISK_CONFIG_KEYS } from '../../shared/api/riskConfigRead';

test('RiskConfigPanel reflects loaded values and contains no fake save/reset inputs', () => {
  const row: Record<string, unknown> = Object.fromEntries(Object.values(RISK_CONFIG_KEYS).map(key => [key, 12]));
  Object.assign(row, { require_progress_photo: false, short_duration_critical_minutes: 30, short_duration_warning_minutes: 60,
    review_threshold: 41, high_risk_threshold: 61, critical_threshold: 81, low_risk_threshold: 22 });
  const config = effectiveRiskConfig(row, { highRiskThreshold: 73, outsideRadiusPoints: 99 });
  const markup = renderToStaticMarkup(<RiskConfigPanel config={config} error={null} onRetry={() => {}} />);
  assert.match(markup, /Aturan Risiko Aktif/);
  assert.match(markup, /73 skor/);
  assert.match(markup, /99 poin/);
  assert.match(markup, /Tidak<\/dd>/);
  assert.doesNotMatch(markup, /<input|<select|Simpan|Reset/);
});
test('RiskConfigPanel reports loading and unavailable separately and offers recovery', () => {
  const loading = renderToStaticMarkup(<RiskConfigPanel config={null} error={null} onRetry={() => {}} />);
  const failure = renderToStaticMarkup(<RiskConfigPanel config={null} error="Belum tersedia" onRetry={() => {}} />);
  assert.match(loading, /Memuat aturan risiko/);
  assert.match(failure, /Belum tersedia/);
  assert.match(failure, /Muat Ulang/);
});
