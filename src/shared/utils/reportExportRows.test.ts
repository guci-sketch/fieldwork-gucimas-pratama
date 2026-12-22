import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import type { WorkReportListItem } from '@/entities/types';
import { reportExportRows, reportRowsToCsv, csvCell } from './reportExportRows';
import { buildTablePdf, buildTableWorkbook } from './exportUtils';
export const sample = {
 id:'QA-TEST-01', status:'REVIEWED', riskScore:0, riskLevel:'NORMAL',
 checkInAt:'2026-11-30T17:01:00Z', checkOutAt:'2026-11-30T18:01:00Z',
 durationSeconds:3600, createdAt:'2026-11-30T17:00:00Z', checkInValid:true, checkOutValid:true,
 checkInDistance:0, checkOutDistance:0,
 project:{id:'p', name:'Proyek Uji', clientName:'Klien Uji', address:'', serviceType:'GENERAL_PEST_CONTROL', focusTarget:null},
 executor:{id:'e',name:'Teknisi Uji'}, treatmentSummary:null
} satisfies WorkReportListItem;
test('summary export flattens nested values, preserves zero and displays WIB', () => {
 const [row] = reportExportRows([sample]);
 assert.equal(row.Proyek,'Proyek Uji'); assert.equal(row.Klien,'Klien Uji'); assert.equal(row.Teknisi,'Teknisi Uji');
 assert.equal(row['Skor Risiko'],0); assert.equal(row["Tanggal Pembuatan"],'2026-12-01 00:00:00 WIB');
 const pdf=buildTablePdf([row],['Tanggal Pembuatan','Proyek','Klien','Teknisi','Layanan','Status','Skor Risiko','Level Risiko'],'QA Synthetic').output();
 assert.ok(pdf.startsWith('%PDF')); assert.ok(pdf.includes('Proyek Uji')); assert.ok(pdf.includes('Klien Uji'));
 const bytes=XLSX.write(buildTableWorkbook([row]),{type:'buffer',bookType:'xlsx'});
 const workbook=XLSX.read(bytes,{type:'buffer'});
 const [actual]=XLSX.utils.sheet_to_json(workbook.Sheets.Laporan);
 assert.deepEqual(actual,row);
});
test('CSV escapes formulas, quotes and preserves fields; all formats reject empty results', () => {
 assert.equal(csvCell('=1+1'),'"\'=1+1"'); assert.equal(csvCell(' \t@SUM(A1)'),'"\' \t@SUM(A1)"');
 assert.equal(csvCell('A,"B"'),'"A,""B"""'); assert.equal(csvCell(0),'"0"');
 assert.match(reportRowsToCsv(reportExportRows([sample])),/"Proyek Uji","Klien Uji","Teknisi Uji"/);
 assert.throws(()=>reportRowsToCsv([])); assert.throws(()=>buildTableWorkbook([])); assert.throws(()=>buildTablePdf([],['ID'],'QA'));
});

test('RUN-AD strict WIB timestamp, invalid or absent values, zero duration and formula-safe CSV', () => {
  const [row] = reportExportRows([{...sample, createdAt:'2026-12-01T09:00:00', checkInAt:'2026-02-31T09:00:00Z', checkOutAt:'2026-12-01T09:00:00+07:00', durationSeconds:0}]);
  assert.equal(row['Tanggal Pembuatan'], '');
  assert.equal(row['Check-in'], '');
  assert.equal(row['Check-out'], '2026-12-01 09:00:00 WIB');
  assert.equal(row['Durasi (detik)'], 0);
  assert.equal(reportExportRows([{...sample, durationSeconds:null}])[0]['Durasi (detik)'], '');
  for (const v of ['\uFEFF=FORMULA()', '  -FORMULA()', '\rTEXT', '\tTEXT', '\nTEXT']) assert.equal(csvCell(v), '"' + "'" + v + '"');
});
