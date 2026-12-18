import test from 'node:test';
import assert from 'node:assert/strict';
import { createReportSelection, isCurrentReportSelection, type ReportSelectionTicket } from './reportSelectionGuard';

test('late A detail/review/assignment response cannot replace B or enable B with A data', async () => {
  const a = createReportSelection('admin:company-a', 'a');
  const b = createReportSelection('admin:company-a', 'b');
  let selected: ReportSelectionTicket | null = a;
  const commits: string[] = [];
  let resolve!: (value: string) => void;
  const deferred = new Promise<string>(r => { resolve = r; });
  const response = deferred.then(reportId => {
    if (isCurrentReportSelection(selected, a, 'admin:company-a', reportId)) commits.push(reportId);
  });
  selected = b;
  assert.equal(isCurrentReportSelection(selected, b, 'admin:company-a', 'a'), false);
  assert.equal(isCurrentReportSelection(selected, b, 'admin:company-a', 'b'), true);
  resolve('a');
  await response;
  assert.deepEqual(commits, []);
});
test('same report reopened, closed, swapped tenant or swapped user rejects previous ticket', () => {
  const a1 = createReportSelection('admin:company-a','a');
  const a2 = createReportSelection('admin:company-a','a');
  assert.equal(isCurrentReportSelection(a2, a1, 'admin:company-a', 'a'), false);
  assert.equal(isCurrentReportSelection(null, a2, 'admin:company-a', 'a'), false);
  assert.equal(isCurrentReportSelection(a2, a2, 'admin:company-b', 'a'), false);
  assert.equal(isCurrentReportSelection(a2, a2, 'other-admin:company-a', 'a'), false);
  assert.equal(isCurrentReportSelection(a2, a2, 'admin:company-a', 'a'), true);
});
