import test from 'node:test';
import assert from 'node:assert/strict';
import type { WorkReportListItem } from '@/entities/types';
import { EMPTY_CALC_INPUT, EMPTY_NARRATIVES, EMPTY_RECAP_TOGGLES, currentWibMonth, matchesRecapVisit, replacePulledRows, verifiedMetricToggles, evidenceNarratives } from './recapIntegrity';
import { buildFilteredRecapMatrix, type RoomPestEntry } from './permenkesRecapEngine';
import { generateMonthlyRecapPDF } from './monthlyRecapPdf';
const visit = {status:'COMPLETED',checkOutAt:'2026-11-30T17:30:00Z',project:{clientName:'Klien Uji',serviceType:'GENERAL_PEST_CONTROL'}} as WorkReportListItem;
const entry: RoomPestEntry={id:'1',buildingName:'Gedung QA',floorOrZone:'A',roomName:'Ruang Uji',pestName:'Tikus',quantity:1,source:'manual'};
test('recap scope requires exact client, completed/reviewed, service and WIB checkout month',()=>{
 assert.equal(currentWibMonth(new Date(visit.checkOutAt!)),'2026-12');
 assert.equal(matchesRecapVisit(visit,' klien uji ','2026-12','PCO'),true);
 for(const r of [{...visit,status:'READY'},{...visit,status:'FLAGGED'},{...visit,checkOutAt:null},{...visit,project:{...visit.project,clientName:'Klien Uji 2'}}] as WorkReportListItem[]) assert.equal(matchesRecapVisit(r,'Klien Uji','2026-12','PCO'),false);
 assert.equal(matchesRecapVisit(visit,'Klien Uji','2026-11','PCO'),false);
 assert.equal(matchesRecapVisit(visit,'Klien Uji','2026-12','AR'),false);
});
test('stale pulled rows removed while manual rows retained; no fictional narrative',()=>{
 const old={...entry,id:'old',source:'visit_pull' as const};
 assert.deepEqual(replacePulledRows([old,entry],[]),[entry]);
 assert.deepEqual(replacePulledRows([old,entry],[{...old,id:'new'}]).map(e=>e.id),['new','1']);
 const narrative=evidenceNarratives(buildFilteredRecapMatrix([]),[],'Desember 2026','PCO');
 assert.equal(narrative.saranRekomendasi,''); assert.equal(narrative.rencanaTindakLanjut,'');
 assert.match(narrative.analisaTikusDanKucing,/bukan bukti/);
});
test('metric requires actual denominators and explicit sampling including real zeros',()=>{
 const toggles={...EMPTY_RECAP_TOGGLES,enableRatSuccessTrap:true,enableTermiteDrillingRealization:true};
 assert.equal(verifiedMetricToggles(EMPTY_CALC_INPUT,toggles).enableRatSuccessTrap,false);
 const data={...EMPTY_CALC_INPUT,workDaysInMonth:10,ratTrapsPerDay:2,ratCaughtCount:0,plannedDrillingPoints:5,completedDrillingPoints:0,termiticideLitersUsed:0};
 const valid=verifiedMetricToggles(data,toggles);
 assert.equal(valid.enableRatSuccessTrap,true); assert.equal(valid.enableTermiteDrillingRealization,true);
 assert.equal(verifiedMetricToggles({...data,ratCaughtCount:21},toggles).enableRatSuccessTrap,false);
});
test('actual PCO and AR PDF builders produce PDF, reject technician and unattested empty recap',async()=>{
 const base={userRole:'ADMIN',customerName:'Klien Uji',periodLabel:'Desember 2026',compilerName:'Penyusun QA',supervisorName:'Supervisor QA',entries:[entry],toggles:EMPTY_RECAP_TOGGLES,calcInput:EMPTY_CALC_INPUT,narratives:EMPTY_NARRATIVES};
 for(const categoryMode of ['PCO','AR'] as const){
  const entries=categoryMode==='AR'?[{...entry,pestName:'Jalur Kembara / Mud Tubes Aktif' as const}]:[entry];
  const blob=generateMonthlyRecapPDF({...base,entries,categoryMode});
  assert.equal(blob.type,'application/pdf'); assert.ok(blob.size>500); assert.equal(Buffer.from(await blob.arrayBuffer()).subarray(0,4).toString(),'%PDF');
 }
 assert.throws(()=>generateMonthlyRecapPDF({...base,userRole:'TEKNISI_LAPANGAN'}),/FORBIDDEN/);
 assert.throws(()=>generateMonthlyRecapPDF({...base,entries:[]}),/Konfirmasi/);
 assert.ok(generateMonthlyRecapPDF({...base,entries:[],noPositiveFindingsVerified:true}).size>500);
});
