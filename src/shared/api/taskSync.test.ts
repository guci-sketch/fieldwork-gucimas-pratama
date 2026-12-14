import test from 'node:test';
import assert from 'node:assert/strict';
import type { Project, WorkReport } from '@/entities/types';
import { collectTechnicianTaskBundle, TaskSyncError, taskSyncError, teamMemberContainment } from './taskSync';
import { isNetworkOfflineError, withNetworkTimeout } from '@/widgets/executor/offlineSyncUtils';

const company = 'company-a';
const uid = 'technician-a';
type Row = {
  id: string; company_id: string; project_id: string; executor_id: string | null;
  projects: { id: string; company_id: string } | null;
  users: { id: string; company_id: string; is_active: boolean; role: string } | null;
  team_members: NonNullable<WorkReport['teamMembers']>;
};

function fixture(i: number, executor = uid): Row {
  return {
    id: `report-${i}`, company_id: company, project_id: `project-${i}`, executor_id: executor,
    projects: { id: `project-${i}`, company_id: company },
    users: { id: executor, company_id: company, is_active: true, role: 'TEKNISI_LAPANGAN' },
    team_members: [],
  };
}
const projectMapper = (project: NonNullable<Row['projects']>) => ({ id: project.id }) as Project;
const reportMapper = (row: Row) => ({
  id: row.id, projectId: row.project_id, executorId: row.executor_id,
  executorRole: row.users?.role ?? null, teamMembers: row.team_members,
}) as WorkReport;
const bundle = (rows: Row[]) => collectTechnicianTaskBundle(rows, uid, company, reportMapper, projectMapper);

test('task bundle preserves empty response without fabricating project or work report', () => {
  assert.deepEqual(bundle([]), { reports: [], projects: [] });
});

test('task bundle keeps all 125 projects, deduplicates owner/team overlap, excludes unrelated/manual entries', () => {
  const own = Array.from({ length: 123 }, (_, i) => fixture(i));
  const team = { ...fixture(123, 'technician-b'), team_members: [{ id: uid, name: 'Member' }] };
  const sharedProject = { ...fixture(124), project_id: own[0].project_id, projects: own[0].projects };
  const unrelated = fixture(125, 'technician-b');
  const manual = { ...fixture(126, 'technician-b'), users: null, team_members: [{ id: uid, name: 'Manual', isManual: true }] };
  const additional = fixture(127);
  const actual = bundle([...own, team, sharedProject, unrelated, manual, additional, own[0]]);
  assert.equal(actual.reports.length, 126);
  assert.equal(actual.projects.length, 125);
  assert.equal(actual.reports.some(r => r.id === team.id), true);
  assert.equal(actual.reports.some(r => r.id === unrelated.id || r.id === manual.id), false);
  assert.equal(actual.reports.every(r => actual.projects.some(p => p.id === r.projectId)), true);
});

test('missing or mismatched project must fail the refresh rather than appear to be an empty schedule', () => {
  const row = fixture(1);
  for (const projects of [null, { id: 'wrong-id', company_id: company }, { id: row.project_id, company_id: 'other-tenant' }]) {
    assert.throws(() => bundle([{ ...row, projects }]), (error: unknown) => error instanceof TaskSyncError && error.code === 'PROJECT_UNAVAILABLE');
  }
});

test('tenant mismatch or unavailable lead fails closed', () => {
  const row = fixture(1);
  assert.throws(() => bundle([{ ...row, company_id: 'other-tenant' }]), (error: unknown) => error instanceof TaskSyncError && error.code === 'INVALID_SCOPE');
  for (const users of [null, { ...row.users!, role: 'ADMIN' }, { ...row.users!, is_active: false }, { ...row.users!, company_id: 'other-tenant' }, { ...row.users!, id: 'other-id' }]) {
    assert.throws(() => bundle([{ ...row, users }]), (error: unknown) => error instanceof TaskSyncError && error.code === 'EXECUTOR_UNAVAILABLE');
  }
  const team = { ...fixture(2, 'technician-b'), users: null, team_members: [{ id: uid, name: 'Assigned team' }] };
  assert.throws(() => bundle([team]), (error: unknown) => error instanceof TaskSyncError && error.code === 'EXECUTOR_UNAVAILABLE');
});

test('legacy admin-owned or unassigned team-only tasks remain inaccessible without blocking valid assignments', () => {
  const member = [{ id: uid, name: 'Assigned team' }];
  const legacy = fixture(2, 'administrator');
  const adminOwned = { ...legacy, users: { ...legacy.users!, role: 'ADMIN' }, team_members: member };
  const unassigned = { ...fixture(3), executor_id: null, users: null, team_members: member };
  const valid = fixture(1);
  assert.deepEqual(bundle([valid, adminOwned, unassigned]).reports.map(r => r.id), [valid.id]);
});

test('PostgREST/SQLSTATE stage is actionable but error details and malformed codes are never displayed', () => {
  const detail = 'private@email.invalid token=do-not-display';
  const owner = taskSyncError('owner', { code: '42501', message: detail, details: detail }, 403);
  assert.match(owner.message, /tugas sendiri.*FW-SYNC-OWNER-42501/);
  assert.equal(owner.message.includes(detail), false);
  assert.equal(isNetworkOfflineError(owner, true), false);
  const team = taskSyncError('team', { code: 'PGRST200', message: detail }, 400);
  assert.match(team.message, /tugas tim.*FW-SYNC-TEAM-PGRST200/);
  assert.equal(taskSyncError('sync', team), team);
  assert.equal(taskSyncError('owner', { code: detail, message: detail }, 500).code, 'HTTP_500');
  assert.equal(new TaskSyncError('validation', detail).code, 'UNKNOWN');
});

test('network and timeout are classified for stale sync UI without disclosing raw location/URLs', async () => {
  const failure = taskSyncError('owner', new TypeError('Failed to fetch https://private.invalid/token'));
  assert.equal(failure.code, 'NETWORK');
  assert.equal(failure.message.includes('private.invalid'), false);
  assert.equal(isNetworkOfflineError(failure, true), true);
  assert.equal(taskSyncError('team', { status: 503 }).code, 'NETWORK');
  await assert.rejects(withNetworkTimeout(new Promise(() => {}), 5), (error: unknown) => {
    const timed = taskSyncError('sync', error);
    return timed.code === 'TIMEOUT' && isNetworkOfflineError(timed, true);
  });
});


test('RUN-O: actual Supabase SDK sends a JSONB array operand, not a PostgreSQL array literal', async () => {
  const { createClient } = await import('@supabase/supabase-js');
  const seen: URL[] = [];
  const techId = '11111111-1111-4111-8111-111111111111';
  const client = createClient('https://example.test', 'test-anon-key', {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: async input => {
      const url = new URL(String(input));
      seen.push(url);
      const filter = url.searchParams.get('team_members') ?? '';
      try {
        const decoded = JSON.parse(filter.slice(3));
        assert.deepEqual(decoded, [{ id: techId }]);
        return new Response('[]', { status: 200, headers: { 'content-type': 'application/json' } });
      } catch {
        // Emulate the JSON parser error observed on staging, no live request.
        return new Response(JSON.stringify({ code: '22P02', message: 'invalid input syntax for type json' }), {
          status: 400, headers: { 'content-type': 'application/json' },
        });
      }
    } },
  });
  // Reproduce the fault using the same version of the installed SDK.
  const oldResult = await client.from('work_reports').select('id')
    .eq('company_id', company).contains('team_members', [{ id: techId }]).range(0, 199);
  assert.equal(oldResult.error?.code, '22P02');
  assert.equal(seen[0]?.searchParams.get('team_members'), 'cs.{[object Object]}');
  // Exercise the exact production operand, tenant filter and pagination.
  const fixedResult = await client.from('work_reports').select('id')
    .eq('company_id', company).contains('team_members', teamMemberContainment(techId)).range(0, 199);
  assert.equal(fixedResult.error, null);
  assert.deepEqual(fixedResult.data, []);
  assert.equal(seen[1]?.searchParams.get('company_id'), 'eq.company-a');
  assert.equal(seen[1]?.searchParams.get('team_members'), 'cs.[{"id":"' + techId + '"}]');
});

test('RUN-O: JSON containment operand preserves only the requested actor ID', () => {
  const id = 'id-with-quote"and-backslash\\';
  assert.deepEqual(JSON.parse(teamMemberContainment(id)), [{ id }]);
});
