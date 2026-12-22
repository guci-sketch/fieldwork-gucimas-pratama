import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveAttendanceAnchor, assessAttendancePreview, attendanceSavedMessage } from './fieldAttendanceUi';
import { groupAssignedReportTasks, fieldTaskDate } from './fieldTaskList';
import { selectDayItems } from './techLiteUtils';
import type { WorkReport, Project } from '../../entities/types';

function report(overrides: Partial<WorkReport> = {}): WorkReport {
  return {
    id: 'report-1', projectId: 'proj-1', projectLatitude: -6.2, projectLongitude: 106.85,
    projectRadius: 100, riskEvents: [], createdAt: '2026-12-10', ...overrides,
  } as WorkReport;
}
const gps = { latitude: -6.2, longitude: 106.85, accuracy: 8 };

test('missing canonical pin has no zero-distance claim and requires review', () => {
  const anchor = resolveAttendanceAnchor(report({ projectLatitude: 0, projectLongitude: 0 }));
  assert.deepEqual(assessAttendancePreview(anchor, gps), { distance: null, provisional: true, withinRadius: false });
});

test('provisional pin uses first check-in even when canonical pin is subsequently added', () => {
  const anchor = resolveAttendanceAnchor(report({
    projectLatitude: -6.1, projectLongitude: 106.7,
    checkInLatitude: gps.latitude, checkInLongitude: gps.longitude, checkInAccuracy: 8,
    riskEvents: [{ eventType: 'PROVISIONAL_PIN' } as WorkReport['riskEvents'][number]],
  }));
  assert.equal(anchor.latitude, gps.latitude);
  assert.equal(anchor.longitude, gps.longitude);
  assert.deepEqual(assessAttendancePreview(anchor, gps), { distance: 0, provisional: true, withinRadius: false });
});

test('inside and outside 100m classification uses exact Haversine before rounding', () => {
  const anchor = resolveAttendanceAnchor(report());
  assert.equal(assessAttendancePreview(anchor, gps).withinRadius, true);
  const outside = assessAttendancePreview(anchor, { ...gps, latitude: gps.latitude + 0.001 });
  assert.equal(outside.withinRadius, false);
  assert.equal(outside.provisional, false);
  assert.ok(outside.distance! > 100);
});

test('a single zero coordinate is a legitimate canonical pin', () => {
  const anchor = resolveAttendanceAnchor(report({projectLatitude: 0, projectLongitude: 106.85}));
  assert.equal(anchor.provisional, false);
  assert.equal(assessAttendancePreview(anchor, {latitude: 0, longitude: 106.85, accuracy: 5}).withinRadius, true);
});

test('a saved attendance with failed list refresh acknowledges commit, warns refresh and review', () => {
  const message = attendanceSavedMessage('CHECK_OUT', false, true);
  assert.match(message, /Pekerjaan tersimpan/);
  assert.match(message, /Wajib tinjauan Admin/);
  assert.match(message, /belum dapat dimuat/);
});

test('multiple assigned visits in the same project remain separate and date filter uses each report date', () => {
  const project = { id: 'proj-1', workDate: '2026-12-14', createdAt: '2026-11-20' } as Project;
  const reports = [
    report({id:'archive', workDate:'2026-12-01'}),
    report({id:'today', workDate:'2026-12-14'}),
    report({id:'future', workDate:'2026-12-15'}),
    report({id:'unavailable', projectId:'unlisted'}),
  ];
  const groups = groupAssignedReportTasks(reports, [project], new Date(2026,11,14,10));
  assert.equal(groups.all.length, 3);
  assert.equal(groups.archive[0].report.id,'archive');
  assert.equal(groups.today[0].report.id,'today');
  assert.equal(groups.tomorrow[0].report.id,'future');
  assert.deepEqual(selectDayItems(groups,'today','2026-12-15',item=>fieldTaskDate(item.report,item.project)).map(item=>item.report.id),['future']);
});

test('online status must not imply successful reload or automatic replay', async () => {
  const { resolveFieldSyncStatus } = await import('./fieldAttendanceUi');
  const base = { isOnline: true, isSyncing: false, isNetworkUnstable: false, pendingCount: 0 };
  assert.equal(resolveFieldSyncStatus({ ...base, freshness: 'loading' }).state, 'syncing');
  assert.equal(resolveFieldSyncStatus({ ...base, freshness: 'stale' }).state, 'unstable');
  assert.equal(resolveFieldSyncStatus({ ...base, freshness: 'fresh' }).state, 'online');
  const pending = resolveFieldSyncStatus({ ...base, freshness: 'fresh', pendingCount: 3 });
  assert.match(pending.detail, /tidak dikirim ulang otomatis/);
  assert.equal(resolveFieldSyncStatus({ ...base, freshness:'loading', isOnline:false }).state, 'offline');
});

test('check-in photo preserves provisional status when event is missing and pin was added', () => {
  for (const marker of [true, 'true']) {
    const anchor = resolveAttendanceAnchor(report({
      projectLatitude: -6.1, projectLongitude: 106.7,
      checkInLatitude: gps.latitude, checkInLongitude: gps.longitude, checkInAccuracy: 8,
      photos: [{ photoType:'CHECK_IN', metadata:{ anchorProvisional: marker } } as WorkReport['photos'][number]],
    }));
    assert.equal(anchor.latitude, gps.latitude);
    assert.deepEqual(assessAttendancePreview(anchor, gps), { distance: 0, provisional: true, withinRadius: false });
  }
});

test('a progress photo cannot itself mark the original attendance provisional', () => {
  const anchor = resolveAttendanceAnchor(report({ photos: [{ photoType:'PROGRESS', metadata:{ anchorProvisional:true } } as WorkReport['photos'][number]] }));
  assert.equal(anchor.provisional,false);
});

test('AD-07 technician-created and unresolved creator anchors cannot claim canonical attendance on first check-in', () => {
  for(const projectAnchorVerification of ['PROVISIONAL','UNKNOWN'] as const) {
    const anchor = resolveAttendanceAnchor(report({projectAnchorVerification}));
    assert.equal(anchor.provisional,true);
    assert.equal(assessAttendancePreview(anchor,gps).withinRadius,false);
  }
  assert.equal(resolveAttendanceAnchor(report({projectAnchorVerification:'CANONICAL'})).provisional,false);
});
