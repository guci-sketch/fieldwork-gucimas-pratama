import test from 'node:test';
import assert from 'node:assert/strict';
import { addCalendarMonths, eligibleWarrantyProjects, eligibleWarrantyQuotations, readControlHistory, validCalendarDate } from './monitoringData';

const completed = { id: 'p1', client_name: 'QA demo', service_type: 'TERMITE_CONTROL', warranty_months: 6, work_date: '2026-10-23', work_reports: [{status: 'REVIEWED'}] };
test('monitor includes completed projects of different services but not incomplete, invalid or duplicate contracts', () => {
  const rows = eligibleWarrantyProjects([
    completed,
    {...completed, id:'p2', service_type:'GENERAL_PEST_CONTROL'},
    {...completed, id:'p3', work_reports:[{status:'READY'}]},
    {...completed, id:'p4', warranty_months:0},
    {...completed, id:'p5', quotation_id:'q1'},
    {...completed, id:'p6', quotation_id:'q2'},
    {...completed, id:'p7', work_date:'bad'},
  ], new Set(['q1']));
  assert.deepEqual(rows.map(r => r.id), ['p1', 'p2', 'p6']);
});
test('calendar validation rejects impossible dates and accepts leap days', () => {
  assert.equal(validCalendarDate('2024-02-29'), true);
  assert.equal(validCalendarDate('2025-02-29'), false);
  assert.equal(validCalendarDate('2026-13-01'), false);
  assert.equal(validCalendarDate(''), false);
});
test('monitor follow-up remains a follow-up in customer history and preserves note, date and author', () => {
  const result = readControlHistory({nextControlDate:'2027-01-01', note:'Scheduled', handledBy:'Admin QA', handledAt:'2026-12-09T02:00:00.000Z'}, null);
  assert.equal(result.tanggal?.toISOString(), '2026-12-09T02:00:00.000Z');
  assert.equal(result.teknisi, 'Admin QA');
  assert.equal(result.catatan, 'Scheduled');
  assert.equal(result.hasilKontrol, 'perlu_tindak_lanjut');
  assert.equal(result.actionOnly, true);
});
test('a recorded finished inspection keeps its real result', () => {
  const result = readControlHistory({tanggal:'2026-12-09', teknisi:'Teknisi', catatan:'Baik', hasilKontrol:'baik'}, null);
  assert.equal(result.hasilKontrol, 'baik');
  assert.equal(result.actionOnly, false);
});

test('month addition clamps month ends and preserves leap days when available', () => {
  const d = (value: string) => new Date(`${value}T12:00:00`);
  const parts = (v: Date) => [v.getFullYear(), v.getMonth() + 1, v.getDate()];
  assert.deepEqual(parts(addCalendarMonths(d('2025-01-31'), 1)), [2025, 2, 28]);
  assert.deepEqual(parts(addCalendarMonths(d('2024-01-31'), 1)), [2024, 2, 29]);
  assert.deepEqual(parts(addCalendarMonths(d('2024-02-29'), 12)), [2025, 2, 28]);
  assert.deepEqual(parts(addCalendarMonths(d('2026-10-23'), 6)), [2027, 4, 23]);
});

test('active warranty deals include both Pest Control and Anti Rayap, not drafts or invalid dates', () => {
  const base = {status: 'deal', garansiNilai: 6, dealAt: '2026-10-23'};
  const q = [ {...base, id:'pco', kategori:'PCO'}, {...base, id:'ar', kategori:'AR'},
    {...base, id:'draft', status:'draft'}, {...base, id:'no-warranty', garansiNilai:0},
    {...base, id:'bad-date', dealAt:'invalid'} ];
  assert.deepEqual(eligibleWarrantyQuotations(q).map(x => x.id), ['pco', 'ar']);
});
