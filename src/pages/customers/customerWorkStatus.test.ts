import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { customerWorkStatus, parseScheduleCoordinates, mergeCustomerServices, countCompletedCustomerVisits, type CustomerVisitEvidence } from './customerWorkStatus';

test('a schedule is not represented as completed without a completed report', () => {
  assert.equal(customerWorkStatus('READY'), 'pending');
  assert.equal(customerWorkStatus('WORKING'), 'working');
  assert.equal(customerWorkStatus('FLAGGED'), 'flagged');
  assert.equal(customerWorkStatus(undefined), 'unknown');
  assert.equal(customerWorkStatus('COMPLETED'), 'deal');
  assert.equal(customerWorkStatus('REVIEWED'), 'deal');
});

test('schedule coordinates are explicit or unanchored, never an invented location', () => {
  assert.deepEqual(parseScheduleCoordinates('', ''), { latitude: 0, longitude: 0 });
  assert.deepEqual(parseScheduleCoordinates('-6.2', '106.8'), { latitude: -6.2, longitude: 106.8 });
  for (const [lat, lng] of [['1', ''], ['91', '1'], ['0', '0'], ['abc', '2'], ['1', '181']]) {
    assert.equal(parseScheduleCoordinates(lat, lng), null);
  }
});

test('a quotation deal is not labelled as a completed field visit', async () => {
  const { customerQuotationStatusLabel } = await import('./customerWorkStatus');
  assert.equal(customerQuotationStatusLabel('deal'), 'Penawaran Disepakati');
  assert.equal(customerQuotationStatusLabel('sent_to_client'), 'Penawaran Dikirim');
  assert.equal(customerQuotationStatusLabel('unknown'), 'Status Penawaran Belum Diketahui');
});


const checkout = '2026-12-14T06:15:00.000Z';
const visit = (reportId: string, reportStatus: CustomerVisitEvidence['reportStatus'], checkOutAt: CustomerVisitEvidence['checkOutAt']) =>
  ({ source: 'project', reportId, reportStatus, checkOutAt } as const);

test('completed customer visits use actual checkout evidence without changing review badges', () => {
  const rows = [
    visit('r-flagged-with-checkout', 'FLAGGED', checkout),
    visit('r-flagged-no-checkout', 'FLAGGED', null),
    visit('r-completed-with-checkout', 'COMPLETED', checkout),
    visit('r-completed-invalid-checkout', 'COMPLETED', 'not-a-date'),
    visit('r-completed-no-checkout', 'COMPLETED', null),
    visit('r-reviewed-with-checkout', 'REVIEWED', checkout),
    visit('r-reviewed-no-checkout', 'REVIEWED', null),
    visit('r-ready-with-checkout', 'READY', checkout),
    visit('r-working-with-checkout', 'WORKING', checkout),
    visit('r-draft-with-checkout', 'DRAFT', checkout),
    visit('r-completed-no-timezone', 'COMPLETED', '2026-12-14T13:15:00'),
    visit('r-invalid-calendar-date', 'COMPLETED', '2026-02-30T00:00:00.000Z'),
    visit('', 'COMPLETED', checkout),
    { source: 'project' },
    { source: 'quotation', reportId: 'quote-deal', reportStatus: 'COMPLETED', checkOutAt: checkout },
  ] satisfies CustomerVisitEvidence[];
  assert.equal(countCompletedCustomerVisits(rows), 3);
  assert.equal(customerWorkStatus('FLAGGED'), 'flagged');
  assert.equal(customerWorkStatus('REVIEWED'), 'deal');
  assert.equal(countCompletedCustomerVisits([]), 0);
});

test('all unique reports count across projects, including second reports and duplicates', () => {
  const quotation = { source: 'quotation', status: 'deal', noSurat: 'LKP-QUOTATION' } as const;
  const project1 = [
    visit('same-prefix-report-1', 'READY', null),
    visit('same-prefix-report-2', 'FLAGGED', checkout),
    visit('same-prefix-report-2', 'FLAGGED', checkout),
  ] as const;
  const project2 = [
    visit('same-prefix-report-3', 'COMPLETED', checkout),
    visit('same-prefix-report-2', 'FLAGGED', checkout),
    visit('same-prefix-report-4', 'REVIEWED', checkout),
  ] as const;
  const standalone = mergeCustomerServices<CustomerVisitEvidence>([], project1);
  assert.equal(standalone.length, 2);
  assert.equal(countCompletedCustomerVisits(standalone), 1);
  const fromQuotes = mergeCustomerServices<CustomerVisitEvidence>([quotation], project1);
  const merged = mergeCustomerServices(fromQuotes, project2);
  assert.equal(merged.length, 5);
  assert.equal(countCompletedCustomerVisits(merged), 3);
  assert.equal(countCompletedCustomerVisits([...project1, ...project2]), 3);
  assert.deepEqual(merged.map(row => row.reportId), [undefined, 'same-prefix-report-1', 'same-prefix-report-2', 'same-prefix-report-3', 'same-prefix-report-4']);
  assert.equal(fromQuotes.length, 3, 'merge must not mutate the existing list');
  assert.equal(project1.length, 3, 'merge must not mutate input rows');
});


test('customer read projection and both merge paths wire one checkout metric to card, detail and export', () => {
  const page = readFileSync(new URL('./CustomersPage.tsx', import.meta.url), 'utf8');
  assert.match(page, /work_reports\(id, status, check_in_at, check_out_at\)/);
  assert.match(page, /checkOutAt: r\.check_out_at/);
  assert.match(page, /matchingReports\.map\(\(rep, idx\)/);
  assert.match(page, /totalDeal: countCompletedCustomerVisits\(uniqueServiceEntries\)/);
  assert.match(page, /existing\.services = mergeCustomerServices\(existing\.services, uniqueServiceEntries\)/);
  assert.match(page, /existing\.totalDeal = countCompletedCustomerVisits\(existing\.services\)/);
  assert.match(page, /customer\.totalDeal\} kunjungan selesai/);
  assert.match(page, /c\.totalDeal\} Kunjungan selesai/);
  assert.match(page, /Total_Kunjungan: c\.totalDeal/);
  assert.match(page, /warrantyYears > 0 && matchingReports\.some\(\(r: any\) => \["COMPLETED", "REVIEWED"\]\.includes\(r\.status\)\)/);
});
