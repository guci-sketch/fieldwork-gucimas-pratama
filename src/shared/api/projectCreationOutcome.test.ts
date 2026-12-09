import test from 'node:test';
import assert from 'node:assert/strict';
import { PartialProjectCreationError, requireCreatedWorkReport } from './projectCreationOutcome';

test('a project is not reported as a successful task without its work report', () => {
  assert.equal(requireCreatedWorkReport('project-1', {id:'report-1'}, null), 'report-1');
  for (const [report, error] of [[null, {message:'RLS'}], [null, null], [{id:'report-1'}, {message:'error'}]] as const) {
    assert.throws(() => requireCreatedWorkReport('project-1', report, error), (err: unknown) =>
      err instanceof PartialProjectCreationError && err.projectId === 'project-1' && /Jangan kirim ulang/.test(err.message));
  }
});
