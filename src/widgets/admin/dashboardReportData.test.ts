import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchDashboardReportData } from './dashboardReportData';
import type { supabase } from '@/shared/lib/supabase';

for (const finishedStatuses of [['COMPLETED','REVIEWED'], ['COMPLETED'], ['REVIEWED'], []]) {
test(`dashboard counts selected company independently of page: ${finishedStatuses.join('+') || 'no finished reports'}`, async () => {
  const rows = Array.from({ length: 30 + (finishedStatuses.length ? 5 : 0) }, (_, i) => ({
    id: `a${i}`, company_id: 'a', status: i < 30 ? 'READY' : finishedStatuses[(i-30) % finishedStatuses.length], risk_score: 0,
    created_at: `2026-12-${String((i % 28) + 1).padStart(2, '0')}T00:00:00Z`,
    projects: { id: 'p', project_name: `Task ${i}` }, users: { id: 'u', name: 'Tech' },
  })).concat([{ id: 'other', company_id: 'b', status: 'WORKING', risk_score: 80,
    created_at: '2026-12-11T00:00:00Z', projects: { id: 'p', project_name: 'Other' },
    users: { id: 'u', name: 'Tech' } }]);
  const fakeClient = { from(table: string) {
    assert.equal(table, 'work_reports');
    let company = '', statuses: string[] | null = null, size = Infinity, isCount = false, priority = false;
    const query = {
      select(_fields: string, options?: { head?: boolean }) { isCount = Boolean(options?.head); return query; },
      eq(field: string, value: string) { assert.equal(field, 'company_id'); company = value; return query; },
      in(field: string, values: string[]) { assert.equal(field, 'status'); statuses = values; return query; },
      order() { return query; },
      limit(n: number) { size = n; return query; },
      or() { priority = true; return query; },
      then(resolve: (result: unknown) => unknown) {
        let result = rows.filter(r => r.company_id === company && (!statuses || statuses.includes(r.status)));
        if (priority) result = result.filter(r => r.status === 'WORKING' || r.status === 'FLAGGED' || r.risk_score >= 40);
        return Promise.resolve(resolve({ error: null, count: isCount ? result.length : null, data: isCount ? null : result.slice(0, size) }));
      },
    };
    return query;
  }};
  const data = await fetchDashboardReportData('a', fakeClient as unknown as typeof supabase);
  assert.equal(data.ready, 30);
  assert.equal(data.completed, finishedStatuses.length ? 5 : 0);
  assert.equal(data.working, 0);
  assert.equal(data.flagged, 0);
  assert.equal(data.recent.length, 7);
  assert.deepEqual(data.priority, []);
  assert.ok(data.recent.every(r => r.id !== 'other'));
});

}

test('dashboard refuses an empty tenant', async () => {
  await assert.rejects(() => fetchDashboardReportData('', {} as typeof supabase), /Perusahaan aktif/);
});
