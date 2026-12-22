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
  assert.match(code, /formatAdminReportDateTimeWib\(selectedReport\.checkInAt/);
  assert.match(code, /formatAdminReportDateTimeWib\(photo\.capturedAt/);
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
  assert.match(code, /formatAdminRecordedDuration\(report\.durationSeconds/);
  assert.match(code, /attendanceValidationLabel\(report\.checkInValid/);
  assert.doesNotMatch(code, /Math\.round\(\(selectedReport\.durationSeconds \|\| 0\)/);
});

test('AE-R02 Admin photo thumbnail and viewer use the same stage entry and stable selected ID', () => {
  const code = read('src/widgets/admin/AdminDashboard.tsx');
  const viewer = read('src/widgets/common/PhotoViewerModal.tsx');
  const executor = read('src/widgets/executor/ExecutorHome.tsx');
  assert.match(code, /reportPhotoEntries\(selectedReport\?\.photos \?\? \[\]\)/);
  assert.match(code, /reportPhotoDisplayEntries\.find\(entry => entry\.photo\.id === viewingPhotoId\)/);
  assert.match(code, /reportPhotoDisplayEntries\.map\(\(\{ photo, label, isGallery \}\)/);
  assert.match(code, /onClick=\{\(\) => setViewingPhotoId\(photo\.id\)\}/);
  assert.match(code, /photo=\{viewingPhoto\.photo\}\s+stageLabel=\{viewingPhoto\.label\}/);
  assert.match(code, /Unggah galeri · /);
  assert.match(viewer, /stageLabel \?\? \(fromGallery \? 'Foto galeri' : photo\.photoType\.replace/);
  assert.match(viewer, /stageLabel \? parseRecordedInstant\(photo\.capturedAt\)/);
  assert.doesNotMatch(executor, /stageLabel=/);
});
