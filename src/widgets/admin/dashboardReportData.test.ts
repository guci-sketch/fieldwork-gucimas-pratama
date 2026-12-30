import test from 'node:test';
import assert from 'node:assert/strict';
import { dashboardPriorityKind, fetchDashboardReportData } from './dashboardReportData';
import type { supabase } from '@/shared/lib/supabase';

type Row = {
  id: string; company_id: string; status: string; risk_score: number; risk_level?: string;
  created_at: string; check_out_at?: string | null;
};

function fakeClient(rows: Row[], failField?: string): typeof supabase {
  return { from(table: string) {
    assert.equal(table, 'work_reports');
    const predicates: ((r: Row) => boolean)[] = [];
    const orders: { field: keyof Row; ascending: boolean }[] = [];
    let companyScoped = false, size = Infinity, isCount = false, fails = false;
    const query = {
      select(_fields: string, options?: { head?: boolean }) { isCount = Boolean(options?.head); return query; },
      eq(field: keyof Row, value: string) {
        companyScoped ||= field === 'company_id';
        fails ||= field === failField;
        predicates.push(r => r[field] === value); return query;
      },
      in(field: 'status', values: string[]) {
        assert.equal(field, 'status'); predicates.push(r => values.includes(r[field])); return query;
      },
      not(field: keyof Row, op: string, value: null | string) {
        if(op==='in' && typeof value==='string') {
          assert.equal(field,'id'); const ids=value.slice(1,-1).split(',');
          predicates.push(r => !ids.includes(r.id)); return query;
        }
        assert.equal(op, 'is'); assert.equal(value, null);
        predicates.push(r => r[field] !== null && r[field] !== undefined); return query;
      },
      gte(field: 'risk_score', value: number) {
        predicates.push(r => r[field] >= value); return query;
      },
      order(field: keyof Row, { ascending }: { ascending: boolean }) {
        orders.push({field, ascending}); return query;
      },
      limit(n: number) { size = n; return query; },
      then(resolve: (result: unknown) => unknown) {
        assert.ok(companyScoped, 'every query must use company scope');
        const result = rows.filter(r => predicates.every(predicate => predicate(r))).sort((a, b) => {
          for (const {field, ascending} of orders) {
            const av = a[field], bv = b[field];
            const cmp = typeof av === 'number' && typeof bv === 'number'
              ? av - bv : String(av ?? '').localeCompare(String(bv ?? ''));
            if (cmp) return ascending ? cmp : -cmp;
          }
          return 0;
        });
        return Promise.resolve(resolve({ error: fails ? { code: '42501' } : null,
          count: isCount ? result.length : null, data: isCount ? null : result.slice(0, size) }));
      },
    };
    return query;
  }} as unknown as typeof supabase;
}

for (const finishedStatuses of [['COMPLETED','REVIEWED'], ['COMPLETED'], ['REVIEWED'], []]) {
  test(`dashboard counts selected company independently of page: ${finishedStatuses.join('+') || 'no finished reports'}`, async () => {
    const rows: Row[] = Array.from({ length: 30 + (finishedStatuses.length ? 5 : 0) }, (_, i) => ({
      id: `a${i}`, company_id: 'a', status: i < 30 ? 'READY' : finishedStatuses[(i-30) % finishedStatuses.length],
      risk_score: 0, check_out_at: i < 30 ? null : '2026-12-22T00:30:00Z',
      created_at: `2026-12-${String((i % 28) + 1).padStart(2, '0')}T00:00:00Z`,
    })).concat([{ id: 'other', company_id: 'b', status: 'WORKING', risk_score: 80,
      created_at: '2026-12-11T00:00:00Z', check_out_at: null }]);
    const data = await fetchDashboardReportData('a', fakeClient(rows));
    assert.equal(data.ready, 30);
    assert.equal(data.completed, finishedStatuses.length ? 5 : 0);
    assert.equal(data.working, 0);
    assert.equal(data.flagged, 0);
    assert.equal(data.recent.length, 7);
    assert.deepEqual(data.priority, []);
    assert.ok(data.recent.every(r => r.id !== 'other'));
  });
}

test('AD-16: old critical/high-risk reports outrank newer normal work; historical reviewed/drafts and other companies excluded', async () => {
  const row = (id: string, status: string, level: string, score: number, date: string, company = 'a', checkout?: string): Row => ({
    id, company_id: company, status, risk_level: level, risk_score: score, created_at: date, check_out_at: checkout ?? null,
  });
  const old = '2026-10-01T00:00:00Z';
  const newer = '2026-12-01T00:00:00Z';
  const rows = [
    ...Array.from({ length: 25 }, (_, i) => row(`working-${i}`, 'WORKING', 'NORMAL', 0, newer)),
    row('old-critical', 'FLAGGED', 'CRITICAL', 30, old),
    row('old-high-b', 'COMPLETED', 'HIGH_RISK', 5, old),
    row('old-high-a', 'COMPLETED', 'HIGH_RISK', 5, old),
    row('newer-high', 'WORKING', 'HIGH_RISK', 5, newer),
    row('flagged', 'FLAGGED', 'NORMAL', 40, newer),
    row('other-company', 'FLAGGED', 'CRITICAL', 100, old, 'b'),
    row('already-reviewed', 'REVIEWED', 'CRITICAL', 99, newer),
    row('draft', 'DRAFT', 'CRITICAL', 100, newer),
  ];
  const data = await fetchDashboardReportData('a', fakeClient(rows));
  assert.deepEqual(data.priority.map(r => r.id), ['old-critical', 'old-high-a', 'old-high-b', 'newer-high']);
  assert.equal(dashboardPriorityKind(data.priority[0])?.label, 'Risiko kritis');
  assert.equal(dashboardPriorityKind(data.priority[1])?.label, 'Risiko tinggi');
  assert.equal(data.completed, 0, 'statuses without evidence do not count as checked out');
  assert.equal(data.flagged, 2);
});

test('AD-16: flagged checkout counts as finished while evidence-less reviewed/flagged and checked-in-only work do not', async () => {
  const date = '2026-12-01T00:00:00Z';
  const rows: Row[] = [
    { id: 'flagged-finished', company_id: 'a', status: 'FLAGGED', risk_score: 40, created_at: date, check_out_at: date },
    { id: 'flagged-pending', company_id: 'a', status: 'FLAGGED', risk_score: 40, created_at: date },
    { id: 'reviewed-pending', company_id: 'a', status: 'REVIEWED', risk_score: 80, created_at: date },
    { id: 'working-normal', company_id: 'a', status: 'WORKING', risk_score: 0, created_at: date },
    { id: 'review-risk', company_id: 'a', status: 'READY', risk_score: 1, risk_level: 'REVIEW', created_at: date },
  ];
  const data = await fetchDashboardReportData('a', fakeClient(rows));
  assert.equal(data.completed, 1);
  assert.equal(data.flagged, 2);
  assert.deepEqual(data.priority.map(r => r.id), ['flagged-finished','flagged-pending','review-risk','working-normal']);
});

test('dashboard refuses an empty tenant or failed severity query instead of returning an incomplete queue', async () => {
  await assert.rejects(() => fetchDashboardReportData('', {} as typeof supabase), /Perusahaan aktif/);
  await assert.rejects(() => fetchDashboardReportData('a', fakeClient([], 'risk_level')), /Data dashboard belum dapat dimuat/);
});

test('AJ: archived verified terminal fixture excluded from all operational dashboard queries; other tenant and active work stay scoped', async () => {
  const archived='00000000-0000-4000-8000-000000000001';
  const active='00000000-0000-4000-8000-000000000002';
  const date='2026-12-29T00:00:00Z';
  const rows:Row[]=[
    {id:archived,company_id:'a',status:'COMPLETED',risk_level:'HIGH_RISK',risk_score:60,created_at:date,check_out_at:date},
    {id:active,company_id:'a',status:'WORKING',risk_score:0,created_at:date},
    {id:'other',company_id:'b',status:'READY',risk_score:0,created_at:date}
  ];
  const existing=await fetchDashboardReportData('a',fakeClient(rows));
  assert.equal(existing.completed,1);
  const clean=await fetchDashboardReportData('a',fakeClient(rows),[archived]);
  assert.equal(clean.completed,0); assert.equal(clean.working,1); assert.equal(clean.ready,0);
  assert.deepEqual(clean.recent.map(r=>r.id),[active]); assert.deepEqual(clean.priority.map(r=>r.id),[active]);
  assert.equal(rows.length,3);
});
