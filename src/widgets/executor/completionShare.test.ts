import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { WorkReport } from '@/entities/types';
import { buildCompletionShare } from './completionShare';
import { requireCompletionDetail } from './completionReportDetail';
const report = {
  id:'qa-report-001',status:'COMPLETED',checkOutAt:'2026-12-18T13:00:00Z',
  createdAt:'2026-12-18T12:00:00Z',projectName:'QA Lokasi',customerName:'PIC QA',
  customerPhone:'081234567890',serviceType:'GENERAL_PEST_CONTROL',executorName:'Teknisi QA',
  customerFeedback:'PRIVATE_REVIEW',notes:'PRIVATE_INTERNAL_NOTE',technicianSignature:'tech_signature',
  customerSignature:'pic_signature',photos:[{id:'photo'}],
} as unknown as WorkReport;
test('WhatsApp goes only to validated PIC with the exact preview message',()=>{
 const share=buildCompletionShare(report);
 assert.equal(share.phone,'+6281234567890');
 const url=new URL(share.href!);
 assert.equal(url.origin,'https://wa.me'); assert.equal(url.pathname,'/6281234567890');
 assert.equal(url.searchParams.get('text'),share.message);
 assert.match(share.message,/PIC QA/); assert.doesNotMatch(share.message,/PRIVATE_REVIEW|PRIVATE_INTERNAL_NOTE|tech_signature|pic_signature/);
});
test('legacy missing or invalid phone never falls back to an unspecified contact picker',()=>{
 for (const customerPhone of [null,'','0812','garbage']) {
   const share=buildCompletionShare({...report,customerPhone}); assert.equal(share.href,null);
   assert.match(share.message,/QA Lokasi/);
 }
});
test('full completed report is selected by exact id and completed status; signatures survive intact',()=>{
 const full=requireCompletionDetail(report,report.id);
 assert.equal(full.technicianSignature,'tech_signature'); assert.equal(full.customerSignature,'pic_signature');
 assert.throws(()=>requireCompletionDetail(report,'other-id'));
 assert.throws(()=>requireCompletionDetail({...report,status:'WORKING'},report.id));
 assert.throws(()=>requireCompletionDetail({...report,checkOutAt:null},report.id));
});
test('completion screen reads full server detail independently of periodic list and gates all actions until loaded',()=>{
 const read=(name:string)=>readFileSync(new URL(name,import.meta.url),'utf8');
 const home=read('./ExecutorHome.tsx'), screen=read('./CompletionReportScreen.tsx'), sheet=read('./CompletionPdfWaSheet.tsx');
 assert.match(home,/<CompletionReportScreen\b/);
 assert.match(home,/key=\{\x60\$\{identity\}:\$\{activeTaskReport.id\}\x60\}/);
 assert.match(screen,/fetchWorkReport\(reportId\)/);
 assert.match(screen,/if \(active\) setResult/);
 assert.match(screen,/if \(online && current\?\.report\) return <CompletionPdfWaSheet/);
 assert.match(sheet,/src=\{resolvedTechSig\}/); assert.match(sheet,/src=\{resolvedCustomerSig\}/);
 assert.match(sheet,/signatureImageSource\(report.technicianSignature\)/); assert.match(sheet,/signatureImageSource\(report.customerSignature\)/);
 assert.match(sheet,/signature-evidence-surface/); assert.match(sheet,/buildPdfWorkTimes\(report\)/); assert.match(sheet,/onError=\{\(\) => setFailedTechSig\(resolvedTechSig\)\}/); assert.match(sheet,/onError=\{\(\) => setFailedCustomerSig\(resolvedCustomerSig\)\}/);
 assert.match(sheet,/disabled=\{isOffline \|\| !waHref\}/);
 assert.match(sheet,/navigator.clipboard.writeText\(waText\)/);
});

test('share summary never presents createdAt as completion date', () => {
  assert.match(buildCompletionShare({...report, checkOutAt: null}).message, /Tanggal: Belum tercatat/);
  assert.match(buildCompletionShare({...report, checkOutAt: '2026-12-18T17:01:00Z'}).message, /19 Desember 2026/);
});

test('RUN-AF outward WhatsApp summary counts work documentation only; never counts internal attendance', () => {
  const photos = [
    {id:'in',photoType:'CHECK_IN'},
    ...Array.from({length:6},(_,i)=>({id:'work-'+i,photoType:'PROGRESS'})),
    {id:'out',photoType:'CHECK_OUT'},
  ] as WorkReport['photos'];
  const share = buildCompletionShare({...report, photos});
  assert.match(share.message,/Dokumentasi: 6 foto pekerjaan/);
  assert.doesNotMatch(share.message,/8 foto|CHECK_IN|CHECK_OUT/);
});
