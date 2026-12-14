import test from 'node:test';
import assert from 'node:assert/strict';
import { isAssignedTechnician, scopeTechnicianData, resolveSelectedTask } from './taskAccess';
import type { WorkReport, Project } from '@/entities/types';

test('access uses account identity and refuses a matching manually entered name', () => {
  const report = { executorId: 'owner', executorRole: 'TEKNISI_LAPANGAN' as const, teamMembers: [{ id: 'member', name: 'Teknisi' }, { name: 'Budi', isManual: true }] };
  assert.equal(isAssignedTechnician(report, 'owner'), true);
  assert.equal(isAssignedTechnician(report, 'member'), true);
  assert.equal(isAssignedTechnician(report, 'Budi'), false);
  assert.equal(isAssignedTechnician(report, ''), false);
  assert.equal(isAssignedTechnician({ ...report, executorRole: 'ADMIN' }, 'member'), false);
});

test('old cached projects without an assigned report are not shown', () => {
  const reports = [{ id: 'a', projectId: 'pa', executorId: 'owner' }, { id: 'b', projectId: 'pb', executorId: 'other' }] as WorkReport[];
  const projects = [{ id: 'pa' }, { id: 'pb' }, { id: 'orphan' }] as Project[];
  const result = scopeTechnicianData(reports, projects, 'owner');
  assert.deepEqual(result.reports.map(r => r.id), ['a']);
  assert.deepEqual(result.projects.map(p => p.id), ['pa']);
});

test('a missing or mismatched selection never resolves to the first task', () => {
  const reports = [{ id: 'a', projectId: 'pa' }, { id: 'b', projectId: 'pb' }] as WorkReport[];
  assert.equal(resolveSelectedTask(reports, 'b', 'pb')?.id, 'b');
  assert.equal(resolveSelectedTask(reports, 'b', 'pa'), undefined);
  assert.equal(resolveSelectedTask(reports, 'unknown'), undefined);
  assert.equal(resolveSelectedTask(reports, null), undefined);
});
