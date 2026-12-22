import assert from 'node:assert/strict';
import test from 'node:test';
import { reportExecutorLabel, formatReportDateWib, formatReportClockWib, formatReportDateTimeWib, formatRecordedDuration, attendanceValidationLabel, formatRecordedMeters } from './reportPresentation';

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
