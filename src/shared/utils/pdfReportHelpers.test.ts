import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPdfPhotoCaption,
  buildReportPdfFilename,
  formatFileSizeKb,
  needsRasterizationForPdf,
  sanitizePdfSegment,
  reportPhotoEntries,
  reportPhotoLocationLabel,
  hasActualCheckout,
} from './pdfReportHelpers';
import { visitReportFromWorkReport } from '@/shared/lib/visitReportPdf';
import type { WorkReport, DocumentationPhoto } from '@/entities/types';

test('buildReportPdfFilename distinguishes Anti Rayap and Pest Control cleanly', () => {
  const arName = buildReportPdfFilename({
    id: 'wr-contoh-lengkap-00',
    status: 'COMPLETED',
    serviceType: 'TERMITE_CONTROL',
    clientName: 'PT Graha Nusantara Mandiri',
    projectName: 'Gedung Graha Nusantara',
    checkOutAt: '2026-11-20T03:17:00.000Z',
    checkInAt: '2026-11-20T01:02:00.000Z',
    createdAt: '2026-11-20T01:00:00.000Z',
  });
  assert.match(arName, /^Laporan_Anti_Rayap_PT_Graha_Nusantara_Mandiri_WO-\d{4}_2026-11-20\.pdf$/);

  const pcoName = buildReportPdfFilename({
    id: 'wr-pln-01',
    status: 'WORKING',
    serviceType: 'GENERAL_PEST_CONTROL',
    clientName: 'PT PLN (Persero) UP3 Bulungan',
    projectName: 'PLN Bulungan',
    checkOutAt: null,
    checkInAt: '2026-11-20T02:00:00.000Z',
    createdAt: '2026-11-20T01:00:00.000Z',
  });
  assert.match(pcoName, /^Draf_Internal_Laporan_Pest_Control_PT_PLN_Persero_UP3_Bulungan_WO-\d{4}_2026-11-20\.pdf$/);
});

test('sanitizePdfSegment strips unsafe characters gracefully', () => {
  assert.equal(sanitizePdfSegment('  Gudang / Lt. 2 & Pantry!  '), 'Gudang_Lt_2_Pantry');
  assert.equal(sanitizePdfSegment('***'), 'Laporan');
});

test('buildPdfPhotoCaption labels check-in, before, process, after, and check-out photos', () => {
  assert.match(
    buildPdfPhotoCaption({ photoType: 'CHECK_IN', capturedAt: '2026-11-20T01:02:00.000Z' }, 0),
    /^Foto 1 - Kehadiran \(Check-In\) \(\d{2}\.\d{2} WIB\)$/
  );
  assert.match(
    buildPdfPhotoCaption({ photoType: 'PROGRESS', photoTag: 'BEFORE', capturedAt: '' }, 1),
    /^Foto 2 - Kondisi Awal \(Before\)$/
  );
  assert.match(
    buildPdfPhotoCaption({ photoType: 'PROGRESS', photoTag: 'AFTER', capturedAt: '' }, 4),
    /^Foto 5 - Hasil Akhir \(After\)$/
  );
  assert.match(
    buildPdfPhotoCaption({ photoType: 'CHECK_OUT', capturedAt: '' }, 5),
    /^Foto 6 - Penyelesaian \(Check-Out\)$/
  );
});

test('needsRasterizationForPdf flags SVG and non-base64 images while passing base64 PNG/JPEG', () => {
  assert.equal(needsRasterizationForPdf('data:image/svg+xml;utf8,%3Csvg%3E%3C/svg%3E'), true);
  assert.equal(needsRasterizationForPdf('https://example.com/photo.jpg'), true);
  assert.equal(needsRasterizationForPdf('data:image/jpeg;base64,/9j/4AAQ'), false);
  assert.equal(needsRasterizationForPdf('data:image/png;base64,iVBORw0KGgo='), false);
  assert.equal(needsRasterizationForPdf(null), false);
});

test('formatFileSizeKb formats kilobytes and megabytes cleanly', () => {
  assert.equal(formatFileSizeKb(150 * 1024), '150 KB');
  assert.equal(formatFileSizeKb(1.5 * 1024 * 1024), '1,5 MB');
  assert.equal(formatFileSizeKb(0), '0 KB');
});

test('visitReportFromWorkReport maps team, signatures, and termite details for offline PDF export', () => {
  const sampleReport: WorkReport = {
    id: 'wr-test-pdf-01',
    projectId: 'proj-test-01',
    projectName: 'Gedung Graha Nusantara',
    projectAddress: 'Jl. TB Simatupang Kav. 22, Jakarta Selatan',
    projectLatitude: -6.29214,
    projectLongitude: 106.81145,
    projectRadius: 100,
    clientName: 'PT Graha Nusantara Mandiri',
    serviceType: 'TERMITE_CONTROL',
    focusTarget: 'Rayap Tanah',
    targetFocus: ['Rayap Tanah'],
    buildingAreaSqm: 450,
    contractType: 'ONE_TIME',
    warrantyMonths: 36,
    scheduledStartTime: '08:00',
    executorId: 'tech-1',
    executorName: 'Budi Santoso',
    executorEmail: 'budi@gucimaspratama.co.id',
    teamMembers: [
      { id: 'tech-1', name: 'Budi Santoso' },
      { id: 'tech-2', name: 'Rian Setiawan' },
    ],
    status: 'COMPLETED',
    riskScore: 0,
    riskLevel: 'LOW_RISK',
    checkInAt: '2026-11-20T01:02:00.000Z',
    checkOutAt: '2026-11-20T03:17:00.000Z',
    durationSeconds: 8100,
    customerName: 'Ibu Nadia Permatasari',
    technicianSignature: 'data:image/png;base64,TECHSIG',
    customerSignature: 'data:image/png;base64,CLIENTSIG',
    notes: 'Selesai injeksi pondasi 120 titik.',
    treatmentRecord: null,
    photos: [],
    riskEvents: [],
    createdAt: '2026-11-20T01:00:00.000Z',
    updatedAt: '2026-11-20T03:17:00.000Z',
  };

  const data = visitReportFromWorkReport(sampleReport, {
    createdBy: 'Budi Santoso',
    saran: 'Jaga ventilasi gudang arsip.',
  });
  assert.equal(data.reportMode, 'AR');
  assert.equal(data.petugas, 'Budi Santoso, Rian Setiawan');
  assert.equal(data.petugasSignature, 'data:image/png;base64,TECHSIG');
  assert.equal(data.customerSignature, 'data:image/png;base64,CLIENTSIG');
  assert.match(data.warrantyStatusLabel || '', /36 Bulan/);
  assert.equal(data.saran, 'Jaga ventilasi gudang arsip.');
});

test('RUN-AD numbering, provenance and strict timestamps are shared across UI/PDF', () => {
  const base: DocumentationPhoto = {
    id: 'base', photoType: 'PROGRESS', latitude: 1, longitude: 1, accuracy: 1,
    distanceToProject: 1, isWithinRadius: true, capturedAt: '2026-12-22T02:00:00Z', metadata: {}, url: '',
  };
  const entries = reportPhotoEntries([
    { ...base, id: 'out', photoType: 'CHECK_OUT', capturedAt: '2026-12-22T05:00:00Z' },
    { ...base, id: 'before', photoTag: 'BEFORE', capturedAt: '2026-12-22T01:55:00Z' },
    { ...base, id: 'in', photoType: 'CHECK_IN', capturedAt: '2026-12-22T01:50:00Z' },
    { ...base, id: 'second', capturedAt: '2026-12-22T04:00:00Z' },
    { ...base, id: 'first', metadata: { source: 'GALLERY' as const }, capturedAt: '2026-12-22T03:00:00Z' },
    { ...base, id: 'after', photoTag: 'AFTER', capturedAt: '2026-12-22T04:30:00Z' },
  ]);
  assert.deepEqual(entries.map(e => [e.photo.id, e.processOrdinal]), [
    ['in', undefined], ['before', undefined], ['first', 1], ['second', 2], ['after', undefined], ['out', undefined],
  ]);
  const p = entries[2];
  assert.equal(p.label, 'Proses Pekerjaan 1');
  assert.equal(p.isGallery, true);
  assert.match(buildPdfPhotoCaption(p.photo, p.index, p.processOrdinal), /^Foto 3 - Proses Pekerjaan 1 · Galeri, waktu unggah \(10\.00 WIB\)$/);
  assert.equal(reportPhotoLocationLabel(p.photo), 'Lokasi unggah dalam radius');
  assert.equal(reportPhotoLocationLabel({ ...p.photo, isWithinRadius: false, metadata: { source: 'GALLERY', provisional: true } }), 'Lokasi unggah sementara');
  assert.equal(reportPhotoLocationLabel({ ...base, isWithinRadius: null }), 'Lokasi belum terverifikasi');
  assert.equal(reportPhotoLocationLabel({ ...base, longitude: null }), 'Lokasi belum terverifikasi');
  assert.doesNotMatch(buildPdfPhotoCaption({ ...base, capturedAt: '2026-12-22T01:00:00' }, 0, 1), /WIB/);
});
test('RUN-AD actual checkout excludes field issue without evidence and zoneless or invalid time', () => {
  assert.equal(hasActualCheckout({ status: 'FLAGGED', checkOutAt: null }), false);
  assert.equal(hasActualCheckout({ status: 'FLAGGED', checkOutAt: '2026-12-22T04:00:00Z' }), true);
  assert.equal(hasActualCheckout({ status: 'REVIEWED', checkOutAt: null }), false);
  assert.equal(hasActualCheckout({ status: 'REVIEWED', checkOutAt: '2026-12-22T04:00:00Z' }), true);
  assert.equal(hasActualCheckout({ status: 'COMPLETED', checkOutAt: '2026-12-22T04:00:00' }), false);
  assert.equal(hasActualCheckout({ status: 'COMPLETED', checkOutAt: '2026-02-31T04:00:00Z' }), false);
});

test('AE-R02 six photo stages retain attendance precedence, stable process ordinals and gallery provenance', () => {
  const base: DocumentationPhoto = {
    id: 'base', photoType: 'PROGRESS', latitude: null, longitude: null, accuracy: null,
    distanceToProject: null, isWithinRadius: null, capturedAt: '', metadata: {}, url: '',
  };
  const photos: DocumentationPhoto[] = [
    { ...base, id: 'out', photoType: 'CHECK_OUT', photoTag: 'AFTER', capturedAt: '2026-12-22T05:00:00Z' },
    { ...base, id: 'before', photoTag: 'BEFORE', capturedAt: '2026-12-22T00:55:00Z' },
    { ...base, id: 'in', photoType: 'CHECK_IN', photoTag: 'BEFORE', capturedAt: '2026-12-22T00:50:00Z' },
    { ...base, id: 'second', capturedAt: '2026-12-22T01:00:00Z' },
    { ...base, id: 'first', metadata: { source: 'GALLERY' }, capturedAt: '2026-12-22T01:00:00Z' },
    { ...base, id: 'after', photoTag: 'AFTER', capturedAt: '2026-12-22T04:30:00Z' },
  ];
  const entries = reportPhotoEntries(photos);
  assert.deepEqual(entries.map(e => [e.photo.id, e.label, e.isGallery]), [
    ['in', 'Kehadiran (Check-In)', false],
    ['before', 'Kondisi Awal (Before)', false],
    ['first', 'Proses Pekerjaan 1', true],
    ['second', 'Proses Pekerjaan 2', false],
    ['after', 'Hasil Akhir (After)', false],
    ['out', 'Penyelesaian (Check-Out)', false],
  ]);
  assert.deepEqual(reportPhotoEntries([...photos].reverse()).map(e=>[e.photo.id,e.label]),entries.map(e=>[e.photo.id,e.label]));
  for (const entry of entries) assert.ok(buildPdfPhotoCaption(entry.photo, entry.index, entry.processOrdinal).includes(entry.label));
  assert.match(buildPdfPhotoCaption(entries[2].photo, 2, 1), /Galeri, waktu unggah/);
  assert.equal(reportPhotoLocationLabel(entries[2].photo), 'Lokasi unggah belum terverifikasi');
  assert.equal(reportPhotoLocationLabel(entries[1].photo), 'Lokasi belum terverifikasi');
  const invalid = reportPhotoEntries([{ ...base, id: 'z', capturedAt: 'bad' }, { ...base, id: 'a', capturedAt: '' }]);
  assert.deepEqual(invalid.map(e => [e.photo.id, e.label]), [['a', 'Proses Pekerjaan 1'], ['z', 'Proses Pekerjaan 2']]);
  assert.doesNotMatch(buildPdfPhotoCaption(invalid[0].photo, 0, 1), /WIB/);
});
