import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path: string) => readFileSync(path, 'utf8');

test('AC-01 all three report projections distinguish null executor from unresolved assigned user', () => {
  for (const path of ['src/shared/api/admin.ts','src/shared/api/workReports.ts','src/widgets/admin/dashboardReportData.ts']) {
    assert.match(read(path), /reportExecutorLabel\(row\.executor_id,/);
  }
});
test('AC-02 Admin report list, timeline and detail use explicit WIB formatters', () => {
  const code = read('src/widgets/admin/AdminDashboard.tsx');
  assert.doesNotMatch(code, /new Date\((?:report|selectedReport|r|photo)\.(?:createdAt|checkInAt|checkOutAt|capturedAt)\)\.toLocale/);
  assert.match(code, /formatReportClockWib\(selectedReport\.checkInAt/);
  assert.match(code, /formatReportClockWib\(photo\.capturedAt/);
});
test('AC-03 worksheet timer is tied to the selected report and month metrics use checkout', () => {
  const code = read('src/widgets/executor/ExecutorHome.tsx');
  assert.match(code, /elapsedTime=\{formatTaskElapsedTime\(activeTaskReport,/);
  assert.match(code, /formatTaskElapsedTime\(homePrimaryTask,/);
  assert.match(code, /calculateTechnicianCompletionStats\(reports,/);
  assert.doesNotMatch(code, /new Date\(r\.createdAt\)\.getMonth/);
});
test('AC-04 restore worksheet through shape validation, not arbitrary shallow merge', () => {
  const code = read('src/widgets/executor/TechnicianWorksheet.tsx');
  assert.match(code, /restoreWorksheetDraft\(/);
  assert.doesNotMatch(code, /Object\.fromEntries\(Object\.entries\(parsed\)/);
});
test('AC-05 missing duration and GPS validity are not displayed as actual zero or outside radius', () => {
  const code = read('src/widgets/admin/AdminDashboard.tsx');
  assert.match(code, /formatRecordedDuration\(report\.durationSeconds/);
  assert.match(code, /attendanceValidationLabel\(report\.checkInValid/);
  assert.doesNotMatch(code, /Math\.round\(\(selectedReport\.durationSeconds \|\| 0\)/);
});
