import test from 'node:test';
import assert from 'node:assert/strict';
import { allPeriodReportFilters, fetchReportPageRows, FINISHED_STATUS_FILTER, FINISHED_REPORT_STATUSES, isReviewableStatus, reportCheckInTimeMatches, reportDateBounds, reportDatePreset, reportStatusesForFilter } from './adminReportFilters';

test('aggregate completed drilldown maps to terminal statuses with recorded checkout, not a synthetic database enum', () => {
  assert.deepEqual(reportStatusesForFilter(FINISHED_STATUS_FILTER), [...FINISHED_REPORT_STATUSES]);
  assert.deepEqual(reportStatusesForFilter('COMPLETED'), ['COMPLETED']);
  assert.deepEqual(reportStatusesForFilter('REVIEWED'), ['REVIEWED']);
  assert.deepEqual(reportStatusesForFilter('FLAGGED'), ['FLAGGED']);
  assert.equal(reportStatusesForFilter('ALL'), null);
});
test('all-period drilldown discards previous search, service, risk, owner, project and date constraints', () => {
  const result = allPeriodReportFilters(FINISHED_STATUS_FILTER);
  assert.deepEqual(result, { status: FINISHED_STATUS_FILTER, executorId: 'ALL', projectId: 'ALL', riskLevel: 'ALL', serviceType: 'ALL', search: '' });
  assert.equal(result.startDate, undefined);
  assert.equal(result.endDate, undefined);
});
test('page count remains exact beyond the 1000-row server response cap', async () => {
  const all = Array.from({length: 1324}, (_, id) => ({id, status: id % 2 ? 'COMPLETED' : 'REVIEWED'}));
  const calls: number[][] = [];
  const get = (from: number, to: number) => {
    calls.push([from, to]);
    return Promise.resolve({ rows: all.slice(from, Math.min(to + 1, from + 1000)), totalCount: all.length });
  };
  const drilldown = await fetchReportPageRows(get, {page: 60, limit: 20, localFiltering: false});
  assert.equal(drilldown.totalCount, 1324);
  assert.deepEqual(drilldown.rows, all.slice(1180,1200));
  assert.deepEqual(calls, [[1180,1199]]);
  calls.length = 0;
  const searched = await fetchReportPageRows(get, {page: 3, limit: 20, localFiltering: true});
  assert.equal(searched.totalCount, 1324);
  assert.deepEqual(searched.rows, all);
  assert.deepEqual(calls, [[0,999],[1000,1999]]);
});
test('only completed and flagged reports are reviewable', () => {
  for (const status of ['DRAFT', 'READY', 'WORKING', 'REVIEWED']) assert.equal(isReviewableStatus(status), false);
  for (const status of ['COMPLETED', 'FLAGGED']) assert.equal(isReviewableStatus(status), true);
});

test('date preset uses WIB calendar and all period never retains custom dates', () => {
  const now = new Date('2026-12-13T17:05:00Z'); // 14 Dec 00:05 WIB
  assert.deepEqual(reportDatePreset('today', now), {startDate:'2026-12-14', endDate:'2026-12-14'});
  assert.deepEqual(reportDatePreset('last7days', now), {startDate:'2026-12-08', endDate:'2026-12-14'});
  const custom = {startDate:'2026-11-01',endDate:'2026-11-30'};
  assert.deepEqual(reportDatePreset('custom', now, custom), custom);
  assert.deepEqual(reportDatePreset('all', now, custom), {startDate: undefined,endDate: undefined});
  assert.deepEqual(reportDateBounds('2026-12-14','2026-12-14'), {from:'2026-12-13T17:00:00.000Z',before:'2026-12-14T17:00:00.000Z'});
});
test('check-in hour filter uses inclusive WIB clock range and excludes missing evidence', () => {
  assert.equal(reportCheckInTimeMatches('2026-12-14T01:30:00Z','08:30','09:00'), true);
  assert.equal(reportCheckInTimeMatches('2026-12-14T02:01:00Z','08:30','09:00'), false);
  assert.equal(reportCheckInTimeMatches(null,'08:30','09:00'), false);
  assert.equal(reportCheckInTimeMatches(null), true);
  assert.equal(reportCheckInTimeMatches('2026-12-14T16:59:00Z','22:00','02:00'), true);
});
