import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { reportPhotoEntries } from '../src/shared/utils/pdfReportHelpers';
import type { DocumentationPhoto } from '../src/entities/types';

const source = readFileSync(new URL('../src/widgets/admin/AdminDashboard.tsx', import.meta.url), 'utf8');
const tableStart = source.indexOf('data-testid="wide-report-table"');
const cardsStart = source.indexOf('data-testid="compact-report-cards"');
const paginationStart = source.indexOf('{/* Pagination Controls */}', cardsStart);
const table = source.slice(tableStart, cardsStart);
const cards = source.slice(cardsStart, paginationStart);

test('AF01 metadata and header allow unbroken names to wrap without truncation', () => {
  const metadata = source.slice(source.indexOf('data-testid="report-detail-metadata"'), source.indexOf('Validasi Geografis'));
  assert.match(metadata, /\[overflow-wrap:anywhere\].*\[&>\*\]:min-w-0/);
  assert.match(metadata, /className="block min-w-0[^"]*\[overflow-wrap:anywhere\]"\>\{selectedReport\.clientName\}/);
  assert.match(metadata, /grid-cols-2 sm:grid-cols-4/);
  const modalHeader = source.slice(source.indexOf('{/* Report Detail Modal */}'), source.indexOf('{detailLoading &&', source.indexOf('{/* Report Detail Modal */}')));
  assert.match(modalHeader, /\[overflow-wrap:anywhere\]"\>\s*\{selectedReport\?\.projectName/);
  assert.doesNotMatch(modalHeader, /truncate/);
});

test('AF03 report-only wrapper and content-width responsive table/cards, no horizontal scrolling table', () => {
  assert.match(source, /activeTab === 'reports' \|\| activeTab === 'anomalies'\s*\? 'max-w-none p-3 sm:p-4 lg:px-5 lg:py-4'\s*: 'p-4 sm:p-6 lg:p-8 max-w-7xl'/);
  assert.match(source, /@container\/reports min-w-0/);
  assert.match(table, /hidden @min-\[1100px\]\/reports:block/);
  assert.match(table, /w-full table-fixed[^"]*\[overflow-wrap:anywhere\]/);
  assert.doesNotMatch(table, /overflow-x-auto|min-w-\[960px\]|whitespace-nowrap|truncate block/);
  assert.match(cards, /@min-\[640px\]\/reports:grid-cols-2 @min-\[1100px\]\/reports:hidden/);
  const percentages = [...table.matchAll(/width:'(\d+)%'/g)].map(match => Number(match[1]));
  assert.equal(percentages.length, 10);
  assert.equal(percentages.reduce((a,b) => a+b, 0), 100);
  assert.equal(percentages[percentages.length - 1], 9, 'reserve width for action');
});

test('AF03 adaptive table and cards retain all report fields, same detail action', () => {
  for (const layout of [table, cards]) {
    for (const field of ['report.createdAt','report.executor.name','report.project.name','report.project.clientName','svcMeta.shortLabel','report.treatmentSummary.chemicalName','report.checkInAt','report.checkOutAt','report.checkInValid','report.checkInDistance','report.durationSeconds','statusMeta.label','report.riskLevel','report.riskScore']) {
      assert.ok(layout.includes(field), `missing ${field}`);
    }
    assert.match(layout, /onClick=\{\(\) => setSelectedReportId\(report\.id\)\}/);
    assert.match(layout, /min-h-(?:11|\[44px\])/);
  }
});

test('AF02 gallery renders separate counted groups, same stable selected entry, no slice', () => {
  assert.match(source, /reportPhotoDisplayEntries\.map\(\(\{ photo, label, isGallery \}\) => \(\{\s*photo, label, isGallery, section: photo\.photoType === 'PROGRESS' \? 'work' : 'attendance'/);
  const gallery = source.slice(source.indexOf('Dokumentasi Foto ({selectedReport.photos.length} foto)'), source.indexOf('Catatan Evaluasi &amp; Anomali'));
  assert.match(gallery, /title: 'Bukti Foto Pekerjaan'.*entries: galleryEntries\.filter\(entry => entry\.section === 'work'\)/);
  assert.match(gallery, /title: 'Foto Presensi \(Internal\)'.*entries: galleryEntries\.filter\(entry => entry\.section === 'attendance'\)/);
  assert.match(gallery, /\{group\.title\} \(\{group\.entries\.length\} foto\)/);
  assert.match(gallery, /group\.entries\.map/);
  assert.doesNotMatch(gallery, /\.slice\(/);
  assert.match(gallery, /onClick=\{\(\) => setViewingPhotoId\(photo\.id\)\}/);
  assert.match(gallery, /Unggah galeri · /);
  assert.match(gallery, /handleOpenArchiveForSingleReport\(selectedReport\)/);
  assert.match(source, /photo=\{viewingPhoto\.photo\}\s+stageLabel=\{viewingPhoto\.label\}/);
});

test('AF02 existing photo label helper retains all legacy and expanded internal evidence types', () => {
  const basic: DocumentationPhoto = {id:'base', photoType:'PROGRESS', latitude:1, longitude:2, accuracy:3, distanceToProject:4, isWithinRadius:true, capturedAt:'2026-12-22T01:00:00Z', metadata:{}, url:''};
  const photo = (id: string, minute: number, extras: Partial<DocumentationPhoto> = {}): DocumentationPhoto => ({
    ...basic, id, capturedAt: `2026-12-22T01:${String(minute).padStart(2,'0')}:00Z`, ...extras,
  });
  const attendance = [photo('in',0,{photoType:'CHECK_IN',photoTag:'BEFORE'}),photo('out',59,{photoType:'CHECK_OUT',photoTag:'AFTER'})];
  const progress = [photo('before',1,{photoTag:'BEFORE'}),photo('p1',10),photo('p2',20,{metadata:{source:'GALLERY'}}),photo('p3',30),photo('p4',40), photo('after',55,{photoTag:'AFTER'})];
  for (const n of [2,4]) {
    const inputs = [attendance[1], ...progress.filter(p => n===4 || !['p3','p4'].includes(p.id)).reverse(), attendance[0]];
    const entries = reportPhotoEntries(inputs);
    const internal = entries.filter(e => e.photo.photoType !== 'PROGRESS');
    const work = entries.filter(e => e.photo.photoType === 'PROGRESS');
    assert.deepEqual(internal.map(e => e.label), ['Kehadiran (Check-In)','Penyelesaian (Check-Out)']);
    assert.deepEqual(work.map(e => e.label), ['Kondisi Awal (Before)',...Array.from({length:n},(_,i)=>`Proses Pekerjaan ${i+1}`),'Hasil Akhir (After)']);
    assert.equal(work.length, n+2);
    assert.equal(work.find(e => e.photo.id==='p2')?.isGallery, true);
  }
});
