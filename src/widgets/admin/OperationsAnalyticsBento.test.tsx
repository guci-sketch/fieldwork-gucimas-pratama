import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { OperationsAnalyticsBento } from './OperationsAnalyticsBento';
import type { DashboardReportData } from './dashboardReportData';
import type { KPIStats, WorkReportListItem } from '@/entities/types';

const summary: KPIStats = { totalJobs: 1, completedJobs: 9, workingJobs: 9, flaggedJobs: 9,
  highRiskCount: 0, avgDurationMinutes: 0, avgRiskScore: 0 };
const data: DashboardReportData = { ready: 42, working: 0, completed: 0, flagged: 0, recent: [], priority: [] };
const unrelatedFilterResult = [{ id: 'other', status: 'WORKING' }] as WorkReportListItem[];
const noop = () => {};

test('dashboard uses its independent all-period counts even when report filter contains other data', () => {
  const html = renderToStaticMarkup(<OperationsAnalyticsBento summary={summary} dashboardData={data}
    reports={unrelatedFilterResult} isLoading={false} error={null} activeStatusFilter="ALL"
    onRetry={noop} onRefresh={noop} onSelectStatusFilter={noop}
    onOpenReportDetail={noop} />);
  assert.match(html, /42/);
  assert.match(html, /semua periode, perusahaan aktif/i);
  assert.doesNotMatch(html, />9</); // summary is from another (30-day) scope, zero is authoritative
  assert.doesNotMatch(html, /other/);
});

test('dashboard displays a visible failure when its independent data cannot be read', () => {
  const html = renderToStaticMarkup(<OperationsAnalyticsBento summary={summary} dashboardData={null}
    isLoading={false} error="Data dashboard belum dapat dimuat" activeStatusFilter="ALL"
    onRetry={noop} onRefresh={noop} onSelectStatusFilter={noop}
    onOpenReportDetail={noop} />);
  assert.match(html, /Data dashboard belum dapat dimuat/);
});

test('dashboard renders all four KPI cards with the aligned mobile layout and no ambiguous action cue', () => {
  const html = renderToStaticMarkup(<OperationsAnalyticsBento summary={summary} dashboardData={data}
    isLoading={false} error={null} activeStatusFilter="ALL"
    onRetry={noop} onRefresh={noop} onSelectStatusFilter={noop} onOpenReportDetail={noop} />);
  for (const status of ['ready', 'working', 'completed', 'flagged']) {
    assert.match(html, new RegExp(`operations-kpi-card ${status}`));
  }
  assert.doesNotMatch(html, /Filter ›|Pantau ›|Rekap ›|Tinjau ›/);
});
