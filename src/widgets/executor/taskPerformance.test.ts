import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateTechnicianCompletionStats, formatTaskElapsedTime, hasActualCheckout, terminalReportLabel } from './taskPerformance';
test('two simultaneous working tasks show distinct elapsed times rather than the first report timer', () => {
  const now = Date.parse('2026-12-21T03:05:08Z');
  assert.equal(formatTaskElapsedTime({status:'WORKING',checkInAt:'2026-12-21T02:00:00Z'}, now),'01:05:08');
  assert.equal(formatTaskElapsedTime({status:'WORKING',checkInAt:'2026-12-21T03:00:00Z'}, now),'05:08');
  assert.equal(formatTaskElapsedTime({status:'WORKING',checkInAt:null}, now),'—');
  assert.equal(formatTaskElapsedTime({status:'WORKING',checkInAt:'2026-12-21T04:00:00Z'}, now),'—');
  assert.equal(formatTaskElapsedTime({status:'COMPLETED',checkInAt:'2026-12-21T02:00:00Z'}, now),'—');
});
test('month completion uses recorded checkout in WIB, not device time, schedule or missing timestamp', () => {
  const now = new Date('2026-12-31T17:05:00Z');
  const reports = [
    {status:'COMPLETED' as const, checkOutAt:'2026-12-31T17:00:00Z', createdAt:'2026-11-01T00:00:00Z'},
    {status:'FLAGGED' as const, checkOutAt:'2026-12-31T16:59:59Z'},
    {status:'REVIEWED' as const, checkOutAt:null},
    {status:'WORKING' as const, checkOutAt:'2026-12-31T17:01:00Z'},
  ];
  assert.deepEqual(calculateTechnicianCompletionStats(reports, now),{monthlyTasks:1,totalCompleted:2});
});

test('terminal field issues are not completion receipts; checkout timestamp must be valid', () => {
  for (const status of ['FLAGGED','REVIEWED'] as const) {
    assert.equal(hasActualCheckout({status,checkOutAt:null}),false);
    assert.equal(hasActualCheckout({status,checkOutAt:'invalid'}),false);
    assert.match(terminalReportLabel({status,checkOutAt:null}),/^Kendala/);
    assert.equal(hasActualCheckout({status,checkOutAt:'2026-12-21T03:00:00Z'}),true);
    assert.match(terminalReportLabel({status,checkOutAt:'2026-12-21T03:00:00Z'}),/^Selesai/);
  }
  assert.equal(hasActualCheckout({status:'COMPLETED',checkOutAt:'invalid'}),false);
  assert.equal(hasActualCheckout({status:'WORKING',checkOutAt:'2026-12-21T03:00:00Z'}),false);
});
