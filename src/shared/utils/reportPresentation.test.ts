import assert from 'node:assert/strict';
import test from 'node:test';
import { reportExecutorLabel, formatReportDateWib, formatReportClockWib, formatReportDateTimeWib, formatRecordedDuration, formatAdminRecordedDuration, formatAdminReportDateTimeWib, attendanceValidationLabel, formatRecordedMeters } from './reportPresentation';

test('unassigned and assigned-but-hidden profile are not conflated', () => {
  assert.equal(reportExecutorLabel(null, 'stale name'), 'Belum ditetapkan');
  assert.equal(reportExecutorLabel('', null), 'Belum ditetapkan');
  assert.equal(reportExecutorLabel('actor', ' Rafi '), 'Rafi');
  assert.equal(reportExecutorLabel('actor', null), 'Nama pelaksana belum tersedia');
});
test('WIB formatting crosses midnight regardless of device timezone, including seconds and invalid values', () => {
  const raw = '2026-12-20T17:05:09Z';
  assert.equal(formatReportDateWib(raw), '21/12/2026');
  assert.equal(formatReportClockWib(raw), '00.05 WIB');
  assert.equal(formatReportClockWib(raw,true), '00.05.09 WIB');
  assert.equal(formatReportDateTimeWib(raw), '21/12/2026 00.05.09 WIB');
  assert.equal(formatReportDateWib('2026-12-20T19:00:00'), '—');
  assert.equal(formatReportClockWib(null), '—');
  assert.equal(formatReportClockWib('bogus'), '—');
});
test('duration and GPS validity preserve unknown, zero, and provisional state', () => {
  assert.equal(formatRecordedDuration(null), 'Belum tercatat');
  assert.equal(formatRecordedDuration(-1), 'Belum tercatat');
  assert.equal(formatRecordedDuration(0), '0 menit');
  assert.equal(formatRecordedDuration(3660,true), '1j 1m');
  assert.equal(attendanceValidationLabel(null), 'Validasi belum tercatat');
  assert.equal(attendanceValidationLabel(false), 'Perlu tinjauan GPS');
  assert.equal(attendanceValidationLabel(false,'canonical'), 'Di luar radius proyek');
  assert.equal(attendanceValidationLabel(false,'provisional'), 'Pin sementara · perlu tinjauan');
  assert.equal(attendanceValidationLabel(true,'provisional'), 'Pin sementara · perlu tinjauan');
  assert.equal(formatRecordedMeters(null), 'Belum tercatat');
  assert.equal(formatRecordedMeters(0), '0 m');
});

test('AE-R04 Admin chronology shows WIB dates across midnight and never assumes a missing or zoneless timestamp', () => {
  assert.equal(formatAdminReportDateTimeWib('2026-12-20T16:59:59Z'), '20/12/2026 23.59.59 WIB');
  assert.equal(formatAdminReportDateTimeWib('2026-12-20T17:00:00Z'), '21/12/2026 00.00.00 WIB');
  assert.equal(formatAdminReportDateTimeWib('2026-12-23T08:30:00+07:00'), '23/12/2026 08.30.00 WIB');
  for (const input of [null, undefined, '', 'bad', '2026-12-20T17:00:00', '2026-02-31T17:00:00Z']) {
    assert.equal(formatAdminReportDateTimeWib(input), 'Belum tercatat');
  }
});

test('AE-R04 Admin-only duration keeps unknown, zero and positive sub-minute evidence distinct', () => {
  for (const input of [null, undefined, NaN, Infinity, -1]) {
    assert.equal(formatAdminRecordedDuration(input), 'Belum tercatat');
  }
  assert.equal(formatAdminRecordedDuration(0), '0 menit');
  assert.equal(formatAdminRecordedDuration(0.5), 'Kurang dari 1 detik');
  assert.equal(formatAdminRecordedDuration(30), '30 detik');
  assert.equal(formatAdminRecordedDuration(60), '1 menit');
  assert.equal(formatAdminRecordedDuration(3660, true), '1j 1m');
  assert.equal(formatAdminRecordedDuration(86400), '1 hari');
  assert.equal(formatAdminRecordedDuration(86400 + 7200 + 180), '1 hari 2 jam 3 menit');
  assert.equal(formatAdminRecordedDuration(86400 + 7200 + 180, true), '1 hari 2j 3m');
  assert.equal(formatAdminRecordedDuration(4593 * 60), '3 hari 4 jam 33 menit');
  // Non-Admin consumers keep their already-verified established format.
  assert.equal(formatRecordedDuration(4593 * 60), '4593 menit');
});
