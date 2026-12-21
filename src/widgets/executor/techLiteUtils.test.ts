import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatWoCode,
  formatTaskDisplayCode,
  matchesTaskReference,
  getDayBucket,
  selectDayItems,
  taskDateKey,
  formatDurationId,
  formatTimeWib,
  extractSeverityFromFindings,
  extractColonyFromFindings,
  getTechnicianTeamList,
  resolveLockedWorksheetMode,
  isSampleCompleteReport,
  SAMPLE_COMPLETE_REPORT_ID,
} from './techLiteUtils';

test('formatWoCode produces stable WO-xxxx codes', () => {
  assert.equal(formatWoCode('WO-8492'), 'WO-8492');
  assert.equal(formatWoCode('abc-123456'), 'WO-3456');
  assert.match(formatWoCode('uuid-alpha-beta'), /^WO-\d{4}$/);
  assert.equal(formatWoCode(''), 'WO-0000');
});

test('task display reference changes only the label and accepts legacy searches', () => {
  assert.equal(formatTaskDisplayCode('WO-8492'), 'Tugas #8492');
  assert.equal(formatTaskDisplayCode('abc-123456'), 'Tugas #3456');
  assert.match(formatTaskDisplayCode('uuid-alpha-beta'), /^Tugas #\d{4}$/);
  assert.equal(formatTaskDisplayCode('WO-012345'), 'Tugas #012345');
  for (const query of ['Tugas #8492', 'WO-8492', '#8492', '8492', '  wO-8492  ']) {
    assert.equal(matchesTaskReference('WO-8492', query), true);
  }
  assert.equal(matchesTaskReference('WO-8492', 'Tugas #1234'), false);
});

test('getDayBucket classifies yesterday, today, tomorrow, and other accurately', () => {
  const ref = new Date(2026, 4, 15, 10, 30, 0); // 2026-05-15
  assert.equal(getDayBucket('2026-05-14', ref), 'yesterday');
  assert.equal(getDayBucket('2026-05-15', ref), 'today');
  assert.equal(getDayBucket('2026-05-16', ref), 'tomorrow');
  assert.equal(getDayBucket('2026-05-20', ref), 'tomorrow');
  assert.equal(getDayBucket(null, ref), 'other');
  // The device may be UTC or elsewhere, but midnight WIB controls task buckets.
  const midnightWib = new Date('2026-05-14T17:01:00Z');
  assert.equal(taskDateKey('2026-05-14T17:00:00Z'), '2026-05-15');
  assert.equal(getDayBucket('2026-05-14T16:59:59Z', midnightWib), 'yesterday');
  assert.equal(getDayBucket('2026-05-15', midnightWib), 'today');
});

test('formatDurationId formats seconds and check-in/out deltas cleanly', () => {
  assert.equal(formatDurationId(6300), '1 Jam 45 Menit');
  assert.equal(formatDurationId(3600), '1 Jam');
  assert.equal(formatDurationId(1800), '30 Menit');
  assert.equal(
    formatDurationId(null, '2026-05-15T08:00:00Z', '2026-05-15T09:15:00Z'),
    '1 Jam 15 Menit'
  );
  assert.equal(formatDurationId(null, null, null), '-');
});

test('formatTimeWib handles HH:mm strings and ISO timestamps', () => {
  assert.equal(formatTimeWib('08:30'), '08.30 WIB');
  assert.equal(formatTimeWib('14.15'), '14.15 WIB');
  assert.equal(formatTimeWib(null), 'Belum tercatat');
  assert.equal(formatTimeWib('2026-05-15T17:30:00Z'), '00.30 WIB');
  assert.equal(formatTimeWib('8:30:00'), '08.30 WIB');
  assert.equal(formatTimeWib('29:99'), 'Belum tercatat');
  assert.equal(formatTimeWib('2026-05-15T09:00:00'), 'Belum tercatat');
  assert.equal(formatTimeWib('2026-05-15'), 'Belum tercatat');
});

test('extractSeverityFromFindings and extractColonyFromFindings parse bracket metadata', () => {
  const findings = [
    { notes: '[Keparahan: Kritis | Koloni: > 5.000 | Sarang/Mud Tube]' },
  ];
  assert.equal(extractSeverityFromFindings(findings), 'Kritis');
  assert.equal(extractColonyFromFindings(findings), '> 5.000');
  assert.equal(extractSeverityFromFindings([{ notes: 'Normal' }]), null);
});

test('getTechnicianTeamList falls back to solo executor cleanly', () => {
  const solo = getTechnicianTeamList({ executorName: 'Budi Santoso', teamMembers: [] });
  assert.equal(solo.length, 1);
  assert.equal(solo[0].name, 'Budi Santoso');

  const team = getTechnicianTeamList({
    executorName: 'Budi Santoso',
    teamMembers: [
      { name: 'Budi Santoso', role: 'Ketua Tim' },
      { name: 'Rendi Pratama' },
    ],
  });
  assert.equal(team.length, 2);
  assert.equal(team[1].role, 'Anggota Tim');
});

test('resolveLockedWorksheetMode strictly locks AR to TERMITE_CONTROL and PCO to others', () => {
  assert.equal(resolveLockedWorksheetMode('TERMITE_CONTROL'), 'AR');
  assert.equal(resolveLockedWorksheetMode('GENERAL_PEST_CONTROL'), 'PCO');
  assert.equal(resolveLockedWorksheetMode('FUMIGATION'), 'PCO');
  assert.equal(resolveLockedWorksheetMode(undefined), 'PCO');
});

test('isSampleCompleteReport identifies the complete sample report id', () => {
  assert.equal(isSampleCompleteReport(SAMPLE_COMPLETE_REPORT_ID), true);
  assert.equal(isSampleCompleteReport('wr-pln-bulungan-01'), false);
  assert.equal(isSampleCompleteReport(null), false);
});

test('an empty today tab does not pull in overdue or future work', () => {
  const buckets = { today: [], yesterday: ['yesterday'], tomorrow: ['tomorrow'], archive: ['overdue'], other: [], all: ['yesterday', 'tomorrow', 'overdue'] };
  assert.deepEqual(selectDayItems(buckets, 'today'), []);
  assert.deepEqual(selectDayItems(buckets, 'all'), ['yesterday', 'tomorrow', 'overdue']);
});

test('archive and future dates follow calendar boundaries across months and years', () => {
  const ref = new Date(2027, 0, 1, 12);
  assert.equal(getDayBucket('2026-12-30', ref), 'archive');
  assert.equal(getDayBucket('2026-12-31', ref), 'yesterday');
  assert.equal(getDayBucket('2027-01-01', ref), 'today');
  assert.equal(getDayBucket('2027-01-02', ref), 'tomorrow');
  assert.equal(getDayBucket('2027-03-01', ref), 'tomorrow');
  assert.equal(taskDateKey('2026-02-30'), null);
});

test('explicit date filters all tasks regardless of selected tab and can be cleared', () => {
  const archived = { date: '2026-12-30' }, current = { date: '2027-01-01' };
  const buckets = { archive: [archived], today: [current], yesterday: [], tomorrow: [], other: [], all: [archived, current] };
  assert.deepEqual(selectDayItems(buckets, 'today', '2026-12-30', item => item.date), [archived]);
  assert.deepEqual(selectDayItems(buckets, 'today', '', item => item.date), [current]);
  assert.deepEqual(selectDayItems(buckets, 'archive', '2028-01-01', item => item.date), []);
});

test('home prioritizes today, excludes stale ready tasks and keeps future work visible', async () => {
  const { selectHomeSchedule } = await import('./techLiteUtils');
  const ref = new Date(2026, 11, 9, 12);
  const tasks = [
    {id:'old', status:'READY', date:'2026-10-29', scheduledStartTime:'08:00'},
    {id:'future', status:'READY', date:'2026-12-10', scheduledStartTime:'08:00'},
    {id:'today-late', status:'READY', date:'2026-12-09', scheduledStartTime:'11:00'},
    {id:'today-early', status:'READY', date:'2026-12-09', scheduledStartTime:'09:00'},
  ];
  const result = selectHomeSchedule(tasks, t => t.date, ref);
  assert.equal(result.primary?.id, 'today-early');
  assert.deepEqual(result.upcoming.map(t => t.id), ['today-late', 'future']);
});
test('home keeps an in-progress task resumable and does not call past tasks today', async () => {
  const { selectHomeSchedule } = await import('./techLiteUtils');
  const ref = new Date(2026, 11, 9, 12);
  const tasks = [{id:'ongoing', status:'WORKING', date:'2026-10-29'}, {id:'today', status:'READY', date:'2026-12-09'}];
  const result = selectHomeSchedule(tasks, t => t.date, ref);
  assert.equal(result.primary?.id, 'ongoing');
  assert.deepEqual(result.upcoming.map(t => t.id), ['today']);
  const empty = selectHomeSchedule([{id:'stale', status:'READY', date:'2026-10-29'}], t => t.date, ref);
  assert.equal(empty.primary, undefined);
});
