import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {qaReasonLabel,qaTypeLabel,qaImpact,QA_BATCH_LIMIT} from '../src/pages/qa-cleanup/qaCleanupModel';
const read=(p:string)=>readFileSync(p,'utf8');
const dash=read('src/widgets/admin/OperationsAnalyticsBento.tsx');
const reports=read('src/widgets/admin/AdminDashboard.tsx');
const table=reports.slice(reports.indexOf('data-testid="wide-report-table"'),reports.indexOf('data-testid="compact-report-cards"'));
const recent=dash.slice(dash.indexOf('className="fw-recent-table'),dash.indexOf('className="fw-recent-compact'));
const customers=read('src/pages/customers/CustomersPage.tsx');
const detail=customers.slice(customers.indexOf('export function CustomerDetails'),customers.indexOf('function CustomerCard'));
const qa=read('src/pages/qa-cleanup/QaCleanupPage.tsx');

test('AK1 both report tables use name buttons and pointer rows, no action column, native keyboard trigger',()=>{
 for(const layout of [table,recent]){
  assert.doesNotMatch(layout,/<th[^>]*>Aksi<\/th>|>\s*(Buka Detail|Detail)\s*<\/button>/);
  assert.match(layout,/onClick=\{\(\) => (onOpenReportDetail|setSelectedReportId)\(/);
  assert.match(layout,/<button type="button"[^>]*[\s\S]*?aria-label=\{'Buka detail laporan '/);
  assert.match(layout,/e\.stopPropagation\(\); (onOpenReportDetail|setSelectedReportId)\(/);
 }
 assert.equal([...recent.matchAll(/<th /g)].length,4);
 assert.equal([...table.matchAll(/<th /g)].length,9);
 assert.equal([...table.matchAll(/colSpan=\{9\}/g)].length,2);
});
test('AK2 customer details shared, contextual actions retained, original permission and sort logic intact',()=>{
 assert.match(customers,/expandedId===c\.id&&<tr><td colSpan=\{5\} className="p-0"><CustomerDetails/);
 assert.match(customers,/expanded&&<div[^>]*><CustomerDetails/);
 assert.match(customers,/function CustomerQuickActions[\s\S]*?e\.stopPropagation\(\)/);
 assert.match(detail,/customer\.directoryProfile\?\.archived_at \|\| customer\.legacyAmbiguous/);
 for(const term of ['Kontak dan lokasi','Layanan dan garansi','Riwayat penawaran dan pekerjaan','Kontrol berkala','onAddChecklist','onEditProfile','customer.totalDeal','customer.warranties','customer.lastServiceDate','customerQuotationStatusLabel','https://wa.me/','google.com/maps/dir/','readCustomerPin']) assert.ok(detail.includes(term),term);
 assert.match(detail,/\[\.\.\.customer\.services\]\.sort/);
 assert.match(detail,/\[\.\.\.customer\.checklists\]\.sort/);
 assert.doesNotMatch(detail,/onScheduleTechnician|onArchive/);
});
test('AK3 understandable data-uji vocabulary, protected full ID and confirm flow retained',()=>{
 assert.match(qa,/Kelola Data Uji/);
 assert.match(reports,/label: 'Kelola Data Uji'/);
 assert.match(qa,/Rincian ID data/);
 assert.match(qa,/ID: \{row.entityId\} · Versi data: \{row.revision\}/);
 assert.match(qa,/Jika satu data berubah, seluruh proses dibatalkan/);
 assert.match(qa,/disabled=\{!ack\|\|busy\}/);
 assert.match(qa,/if\(!preview\|\|!ack\|\|opInFlight.current\)return/);
 assert.match(qa,/applyQaCleanup\(scope,preview\)/);
 assert.doesNotMatch(qa,/fixture|manifest|per batch|Pratinjau cleanup|Risk event/);
 assert.equal(QA_BATCH_LIMIT,20);
 assert.equal(qaTypeLabel.CUSTOMER,'Pelanggan Fieldwork');
 assert.match(qaImpact('USER','archive'),/dinonaktifkan di ERP/);
 assert.match(qaImpact('REPORT','archive'),/tetap tersimpan/);
 assert.match(qaReasonLabel('Proyek belum memiliki seluruh laporan QA terverifikasi dan terminal'),/laporan uji.*selesai/);
 assert.match(qaReasonLabel('unknown server value'),/Hubungi pemilik data/);
});
