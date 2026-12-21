import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { matchesProjectSearch, projectLockFilter } from './adminProjectFilters';

test('Admin project status maps to actual lock timestamp, not synthetic status', () => {
  assert.equal(projectLockFilter('OPEN'), 'open');
  assert.equal(projectLockFilter('LOCKED'), 'locked');
  assert.equal(projectLockFilter('ALL'), null);
  assert.equal(projectLockFilter(), null);
});
test('Admin project search uses actual name, client or address, insensitive to case', () => {
  const row = { projectName: 'Inspeksi', clientName: 'Rumah Sakit ABC', address: 'Jalan Contoh' };
  for (const keyword of ['', ' inspeKsi ', 'abc', 'JALAN']) assert.ok(matchesProjectSearch(row, keyword));
  assert.ok(!matchesProjectSearch(row, 'tidak ada'));
});
test('Admin project listing applies lock filters before server pagination with exact count; history has independent filter', () => {
  const source = readFileSync(new URL('./admin.ts', import.meta.url), 'utf8');
  const projects = source.slice(source.indexOf('export async function fetchAdminProjects'), source.indexOf('export async function fetchAuditLogs'));
  assert.match(projects, /count: 'exact'/);
  assert.match(projects, /if \(lock === 'open'\) q = q\.is\('locked_at', null\)/);
  assert.match(projects, /if \(lock === 'locked'\) q = q\.not\('locked_at', 'is', null\)/);
  assert.match(projects, /fetchReportPageRows/);
  const dashboard = readFileSync(new URL('../../widgets/admin/AdminDashboard.tsx', import.meta.url), 'utf8');
  assert.match(dashboard, /fetchAllAdminReports\(\{ \.\.\.DEFAULT_FILTERS, projectId: selectedProject.id \}\)/);
});
