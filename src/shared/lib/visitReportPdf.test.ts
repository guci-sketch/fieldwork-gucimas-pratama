import test from 'node:test';
import assert from 'node:assert/strict';
import type { WorkReport, DocumentationPhoto, PhotoTag } from '@/entities/types';
import { buildActualWorksheetSubmission, type ActualWorksheetInput, type WorksheetMethod } from '@/widgets/executor/worksheetDataIntegrity';
import { buildPdfWorkTimes, buildReportPdfFilename, prepareVisitReportWorkPhotos, splitReportPhotoEntries } from '@/shared/utils/pdfReportHelpers';
import { generateVisitReportPDF, visitReportFromWorkReport, recordedVisitEvidence, reportObservedPestLabels, reportPlannedTargets, reportRoster } from './visitReportPdf';

const TECH_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAKAAAAAwCAIAAAAZy+Y5AAACS0lEQVR4nO2bzW3DMAxGk6I7ZJtMk7E8jbfxFOlBgCDYskzxR/7E8qGHHgKb9BNpKVKe3+/3Efjl5+4AAltCsHNCsHNCsHNCsHNCsHNCsHN+7w7glNf7k/7Z1uXeSKYGtIKz3UAIqOBEqt2QLQFRcBhVpE/w6/1Jf0bRlKTyjRewEGYF2zmuXhm5plNssBF2CE45mJbUdDPn0i6mY/472C6fnV3YqdZxOAIGSRVclq9RPoBPh4LpM5HDrGC7FjpXcy7BdEwS3Hj7aiXTvg5alz6bKwCOTv47WHHAzjW3okSLMxavBTfKV7cpte0aue9d1l/avbFRV+8o3WzY1kWYSe/zZZse1mnyM5FEy4iqyoVg+tpXmIz6g6imfTaN6Aqe8skBjssEG7dQ2C6UJNNVVelGx7vQXUrobQBGjoleMy3B9PLlNWr23KqxRDGCF6qi416vGeUNf0Ym1p+nXLDdpSWTfKFjttfMqeDeb557M+FNecavo+RLOEZ7k3vNaFYwI5MpFr4PpTgvh76i18yz+tsk9sYRcbwDfrNRTVkxzsalLLxmlE90UJb5gHar6MZ5fDLl6YltXdKf/EY7Ki1auO9LbNT/ym6+1G7neMBDMDyTNdfZjHI/w05A3ls0qtcje8EqxzYuGzVy+VqX1+DcrSq46hi2fI8gD8Eu9oIVW4fdjNQI2MAkjDgXbboMUAR/CDKwFYx5iuUMlyex61906OKyMmYB8acrgSIjBLtsfbMwokUHNxIt2jkh2Dkh2Dkh2Dkh2Dkh2Dkh2Dl/BBGHK99UbEIAAAAASUVORK5CYII=';
const PIC_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAKAAAAAwCAIAAAAZy+Y5AAACTElEQVR4nO2cTY7DMAiF3VHv0Nv0ND1WT9Pb9BSdhaUosvMDhGcw4lt10XEwjwdJrM7t9/uVJC5/1gEkWFLg4KTAwUmBg5MCBycFDs7dOoBSSnk8X/XD9/O2jSQe9g5e1E0QGAvceDfFVseyRUfqzG73Yt+il4zMa2LPMW8I/Hi+BkTsOSksnE8ZGwe7bWhc/G9kQ2B0JR4kxacJ9ug34jD+0Q72X/JEZtnItsCgSqQkxaEJeiZqQgYzGFTyNafozK7vQJ17t7IrsHol0pcSJG6t7pi7hynULcMcLKh6uk794giN6Vtw1aWPBNYKFNrTmsWh/R+3Pg64g2WpodTWMg6bhokbLvQt+DExVmBc4VNWVsnvvN6tnAisUomy1Bxc+jTpWsP4irpOTAx08NI/Ecuernxd40m92+z3/Ljw+3nXacfaJ6hyWUmvkde/4oqkou4SgAyVHELOg7Vqv6kt2c2OIE263hWUl2IMpBbNGieIzrZ3w0yBOws9dGbFGJRnsHp2+ucfMRSNQfGzuohuDFSBiQ+m6y+roDULm9U2LxTMuxX9u2jd7Gi9nzrWGPqSmW5iRIWpCYx74FPv9k2oHoyLC4Mh8JU3D07owxsT+amJcWEoOHgWdSvrXDuJHBoGT+C+Ep3kSICTyNFhXHKwkxxxUXz04l50/PhnC9wHOpe6FejhMZEx9pA72Pyc5CLj1TUZ/xKBTVpcJEaONonAk45eD4z3htzBqa6A8d645T9CG4zs9FBMChwc+98HJ1BS4OCkwMFJgYOTAgfnH/hhq/oTSycgAAAAAElFTkSuQmCC';
const report: WorkReport = {
  id: 'qa-pdf', projectId: 'qa-project', projectName: 'Proyek QA', clientName: 'Pelanggan QA',
  projectAddress: 'Jakarta', projectLatitude: 0, projectLongitude: 0, projectRadius: 100,
  serviceType: 'GENERAL_PEST_CONTROL', focusTarget: 'Kecoa', targetFocus: ['Kecoa'], contractType: 'RECURRING',
  workDate: '2026-12-13', scheduledStartTime: '08:00', warrantyMonths: 0, executorId: 'qa-technician',
  executorName: 'Teknisi Utama QA Nama Panjang', executorEmail: '', teamMembers: [{ name: 'Anggota Teknisi Tambahan yang Memiliki Nama Lengkap Panjang Sekali' }],
  status: 'COMPLETED', checkInAt: '2026-12-15T01:41:00Z', checkOutAt: '2026-12-18T06:14:00Z',
  durationSeconds: 4593 * 60, riskScore: 0, riskLevel: 'LOW_RISK', riskEvents: [], treatmentRecord: null,
  customerName: 'Perwakilan Pelanggan dengan Nama Lengkap yang Sangat Panjang untuk Pemeriksaan Kotak Tanda Tangan',
  technicianSignature: TECH_PNG, customerSignature: PIC_PNG, photos: [],
  createdAt: '2026-12-10T12:00:00Z', updatedAt: '2026-12-18T06:14:00Z',
};
const options = {
  createdBy: 'QA', jenisPekerjaan: 'Treatment',
  letterhead: { companyName: 'PT QA', brandName: 'QA', kota: 'Jakarta', footerLines: ['Head Office: Jakarta'] }
};
const monitoring: ActualWorksheetInput = {
  serviceMode: 'PCO', operationMode: 'MONITORING', findingsMode: 'FOUND', termiteEntries: [],
  pestEntries: [{ name: 'Tikus', selected: true, quantity: 2, locationNote: 'Gudang' }],
  methods: [], customMethods: [], chemicalName: '', dosage: '', treatmentAreaSqm: '',
  selectedAreas: ['Gudang'], priorityAreas: [], recommendations: 'Perbaiki sanitasi',
};
const method: WorksheetMethod = { label: 'Spraying', apiMethod: 'SPRAYING', mode: 'BOTH' };
const methods = [method];
const pdfData = (overrides: Partial<WorkReport> = {}) => visitReportFromWorkReport({ ...report, ...overrides }, options);

test('Real monitoring worksheet output overrides a Treatment template, retains positive findings (PCO and AR)', () => {
  for (const serviceMode of ['PCO', 'AR'] as const) {
    const input = { ...monitoring, serviceMode, termiteEntries: [{ name: 'Rayap', selected: true, quantity: 3, locationNote: 'Pondasi' }] };
    const submission = buildActualWorksheetSubmission(input, methods);
    const data = pdfData({ serviceType: serviceMode === 'AR' ? 'TERMITE_CONTROL' : 'GENERAL_PEST_CONTROL', notes: submission.monitoringNotes });
    assert.equal(data.reportMode, serviceMode);
    assert.equal(data.jenisPekerjaan, 'Monitoring saja (tanpa treatment)');
    assert.equal(data.chemicalSummary, undefined);
    assert.equal(data.findings.length, 1);
    assert.equal(data.findings[0].quantity, serviceMode === 'AR' ? 3 : 2);
    assert.equal(data.findings[0].penanganan, data.jenisPekerjaan);
    assert.equal(data.petugasSignature, TECH_PNG);
    assert.equal(data.customerSignature, PIC_PNG);
  }
});

test('Monitoring appended by attendance RPC after scheduling notes is recognized in the PDF header', async () => {
  const submission = buildActualWorksheetSubmission(monitoring, methods);
  for (const prefix of ['Catatan awal penugasan.\n', 'Catatan awal penugasan. ']) {
    const data = pdfData({ notes: prefix + submission.monitoringNotes });
    assert.equal(data.jenisPekerjaan, 'Monitoring saja (tanpa treatment)');
    assert.equal(data.findings[0].penanganan, data.jenisPekerjaan);
    const pdf = Buffer.from(await generateVisitReportPDF(data).arrayBuffer()).toString('latin1');
    assert.ok(!pdf.includes('Jenis pekerjaan belum tercatat'));
  }
});

test('Appended monitoring with no findings remains distinct from an incidental mention', () => {
  const submission = buildActualWorksheetSubmission({ ...monitoring, findingsMode: 'NONE' }, methods);
  const data = pdfData({ notes: 'Catatan awal.\n' + submission.monitoringNotes });
  assert.equal(data.jenisPekerjaan, 'Monitoring saja (tanpa treatment)');
  assert.equal(data.findings[0].quantity, 0);
  assert.equal(pdfData({ notes: 'Saran: Monitoring saja (tanpa treatment). Pertimbangkan minggu depan.' }).jenisPekerjaan, 'Jenis pekerjaan belum tercatat');
  assert.equal(pdfData({ notes: 'Saran: Monitoring saja (tanpa treatment). Area: Gudang. Hasil inspeksi: ada temuan hama.' }).jenisPekerjaan, 'Jenis pekerjaan belum tercatat');
});

test('Actual treatment record selects treatment (PCO/AR) rather than a monitoring or generic template', () => {
  for (const serviceMode of ['PCO', 'AR'] as const) {
    const submission = buildActualWorksheetSubmission({
      ...monitoring, serviceMode, operationMode: 'TREATMENT', findingsMode: 'NONE', methods: ['Spraying'],
      chemicalName: 'Bahan aktual', dosage: 'Dosis aktual', treatmentAreaSqm: '20',
    }, methods);
    const data = visitReportFromWorkReport({
      ...report, serviceType: serviceMode === 'AR' ? 'TERMITE_CONTROL' : 'GENERAL_PEST_CONTROL',
      treatmentRecord: submission.treatment!,
    }, { ...options, jenisPekerjaan: 'Monitoring saja' });
    assert.equal(data.jenisPekerjaan, serviceMode === 'AR' ? 'Treatment Anti Rayap' : 'Treatment Pest Control');
    assert.match(data.chemicalSummary!, /Bahan aktual/);
    assert.equal(data.findings[0].hama, 'Tidak ditemukan hama');
    assert.equal(data.findings[0].quantity, 0);
    assert.equal(data.findings[0].lokasi, 'Gudang');
  }
});

test('Monitoring without findings does not fabricate pests or imply treatment; legacy unknown remains unknown', () => {
  const submission = buildActualWorksheetSubmission({ ...monitoring, findingsMode: 'NONE' }, methods);
  const data = pdfData({ notes: submission.monitoringNotes });
  assert.equal(data.findings[0].quantity, 0);
  assert.equal(data.findings[0].penanganan, data.jenisPekerjaan);
  assert.equal(pdfData({ notes: 'Catatan lama, belum ada metode.' }).jenisPekerjaan, 'Jenis pekerjaan belum tercatat');
});

test('WIB execution times keep both actual dates and recorded duration distinct from scheduled date', () => {
  const data = pdfData();
  assert.equal(data.jadwal, '13-12-2026');
  assert.equal(data.waktuKerja, 'Check-in: 15-12-2026 08.41 WIB\nCheck-out: 18-12-2026 13.14 WIB');
  assert.equal(data.durasi, '4593 menit (tercatat)');
  const wibBorder = buildPdfWorkTimes({ checkInAt: '2026-12-17T16:59:00Z', checkOutAt: '2026-12-17T17:01:00Z' });
  assert.match(wibBorder.waktuKerja, /17-12-2026 23\.59 WIB\nCheck-out: 18-12-2026 00\.01 WIB/);
  assert.equal(wibBorder.durasi, '2 menit (dari waktu)');
  const sameDate = buildPdfWorkTimes({ checkInAt: '2026-12-17T17:01:00Z', checkOutAt: '2026-12-18T03:01:00Z' });
  assert.match(sameDate.waktuKerja, /18-12-2026 00\.01 WIB\nCheck-out: 18-12-2026 10\.01 WIB/);
  assert.match(buildReportPdfFilename({ ...report, checkOutAt: '2026-12-17T17:01:00Z' }), /2026-12-18\.pdf$/);
});

test('Missing or invalid actual dates are not replaced by the schedule, creation date or clock', () => {
  const data = pdfData({ checkInAt: '2026-02-31T01:00:00Z', checkOutAt: null });
  assert.equal(data.tanggal, null);
  assert.equal(data.waktuKerja, 'Check-in: Tanggal/waktu tidak valid\nCheck-out: Belum tercatat');
  assert.equal(data.durasi, 'Belum tercatat');
  assert.equal(data.jadwal, '13-12-2026');
  assert.equal(pdfData({ checkInAt: null, checkOutAt: '2026-12-18T06:14:00Z' }).waktuKerja, 'Check-in: Belum tercatat\nCheck-out: 18-12-2026 13.14 WIB');
  assert.equal(buildPdfWorkTimes({ checkInAt: '2026-12-18T06:14:00', checkOutAt: 'nonsense', workDate: '2026-02-31' }).jadwal, 'Tanggal tidak valid');
  assert.equal(buildPdfWorkTimes({ checkInAt: '2026-12-18T06:14:00Z', checkOutAt: '2026-12-17T06:14:00Z' }).durasi, 'Urutan waktu tidak valid');
  assert.match(buildReportPdfFilename({ ...report, checkInAt: undefined, checkOutAt: 'bad' }), /Tanggal_Belum_Tercatat\.pdf$/);
});

test('Direct visit renderer refuses unsafe/malformed non-empty signatures and marks true absence', async () => {
  for (const invalid of ['https://invalid.example/remote.png', 'data:image/png;base64,AAAA', 'data:image/png;base64,iVBORw0KGgo=']) {
    assert.throws(() => generateVisitReportPDF(pdfData({ technicianSignature: invalid })), /Tanda tangan tersimpan belum dapat dibaca/);
  }
  const blob = generateVisitReportPDF(pdfData({ technicianSignature: null, customerSignature: null }));
  const pdf = new TextDecoder('latin1').decode(await blob.arrayBuffer());
  assert.match(pdf, /Tanda tangan belum tersedia/);
});

test('Long names fit the measured signature name area and both images move together after a page break', async () => {
  // Add enough genuine text lines to leave room for the old fixed-height signature block,
  // but not the measured two-name block. Verify against the generated PDF geometry.
  const data = pdfData({ notes: buildActualWorksheetSubmission(monitoring, methods).monitoringNotes });
  data.catatan = Array.from({ length: 25 }, (_, i) => `Baris catatan ${i + 1}`).join('\n');
  data.saran = 'Saran tindak lanjut QA';
  const blob = generateVisitReportPDF(data);
  const pdf = Buffer.from(await blob.arrayBuffer()).toString('latin1');
  assert.equal((pdf.match(/\/Subtype \/Image/g) ?? []).length, 2);
  const pages = [...pdf.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)].map(m => m[1]);
  const signaturePage = pages.find(page => page.includes('(Customer) Tj') && page.includes('/I0 Do') && page.includes('/I1 Do'));
  assert.ok(signaturePage, 'Both signatures belong to the same signature page');
  assert.ok(!signaturePage.includes('(Baris catatan 1) Tj'), 'Measured signature block moves after notes');
  // jsPDF stores coordinates in points, bottom-up. Signature boxes have identical
  // 50 mm widths; all name baselines must be above their dynamically measured bottom.
  const rectangles = [...signaturePage.matchAll(/([\d.]+) ([\d.]+) ([\d.]+) (-[\d.]+) re\nS/g)]
    .map(m => m.slice(1).map(Number)).filter(([, , w]) => Math.abs(w - 50 * 72 / 25.4) < 0.01);
  assert.equal(rectangles.length, 2);
  assert.equal(rectangles[0][3], rectangles[1][3]);
  const [x, y, w, h] = rectangles[1];
  assert.ok(-h > 31 * 72 / 25.4, 'Long-name height exceeds the old 31 mm box');
  const lines = [...signaturePage.matchAll(/([\d.]+) ([\d.]+) Td\n\(([^\n]+)\) Tj/g)];
  const picLines = lines.filter(([, tx, ty, value]) => Number(tx) >= x && Number(tx) <= x + w && Number(ty) < y && /Perwakilan|Pelanggan|Nama Lengkap|Panjang|Pemeriksaan|Tanda Tangan/.test(value));
  assert.ok(picLines.length > 1);
  assert.ok(picLines.every(([, , ty]) => Number(ty) > y + h), 'Every wrapped name baseline is above the lower border');
  assert.ok(y + h >= (297 - 281) * 72 / 25.4, 'Signature box does not overlap the footer');
  if (process.env.RUN_Z_PDF_FIXTURE) {
    const { writeFileSync } = await import('node:fs');
    writeFileSync(process.env.RUN_Z_PDF_FIXTURE, Buffer.from(await blob.arrayBuffer()));
  }
});

const unknownLabel = 'Jenis pekerjaan belum tercatat';
const ambiguousFinding = 'Temuan belum terverifikasi';
const positiveSummary = 'Monitoring saja (tanpa treatment). Area: Gudang. Hasil inspeksi: ada temuan hama.';
const zeroSummary = 'Monitoring saja (tanpa treatment). Area: Gudang. Hasil inspeksi: tidak ditemukan hama.';
const validRow = { pestName: 'Tikus', quantity: 2, treatmentMethod: 'Monitoring saja (tanpa treatment)', location: 'Gudang', notes: '' };
const tag = (rows: unknown) => `[TEMUAN_HAMA_JSON:${JSON.stringify(rows)}]`;
const assertAmbiguous = (raw: string) => {
  const data = pdfData({ notes: raw });
  assert.equal(data.jenisPekerjaan, unknownLabel, raw);
  assert.equal(data.findings.length, 1, raw);
  assert.equal(data.findings[0].hama, ambiguousFinding, raw);
  assert.equal(data.findings[0].quantity, '-', raw);
  assert.equal(data.findings[0].penanganan, 'Metode belum tercatat', raw);
  assert.doesNotMatch(data.catatan ?? '', /\[TEMUAN_HAMA_JSON/);
};

test('RUN-AB ambiguous or duplicated canonical summaries do not claim positive or zero findings', () => {
  for (const raw of [
    zeroSummary + '\n' + positiveSummary + ' ' + tag([validRow]),
    positiveSummary + '\n' + zeroSummary + ' ' + tag([validRow]),
    zeroSummary + '\n' + zeroSummary,
    positiveSummary + '\n' + positiveSummary + ' ' + tag([validRow]),
    zeroSummary + '\n' + 'Hasil inspeksi: ada temuan hama.',
    'Catatan lama. ' + zeroSummary,
    'Saran: ' + zeroSummary,
    positiveSummary + ' ' + 'Hasil inspeksi: ada temuan hama.' + ' ' + tag([validRow]),
    positiveSummary + '\n' + 'Monitoring saja (tanpa treatment). Area: Gudang' + ' ' + tag([validRow]),
  ]) assertAmbiguous(raw);
});

test('RUN-AB repeated machine tags, even identical copies, cannot manufacture a confirmed inspection', () => {
  for (const raw of [
    positiveSummary + ' ' + tag([validRow]) + ' ' + tag([validRow]),
    positiveSummary + ' ' + tag([validRow]) + ' ' + tag([{ ...validRow, quantity: 5 }]),
    zeroSummary + ' ' + tag([validRow]),
    tag([validRow]) + '\n' + positiveSummary,
  ]) assertAmbiguous(raw);
});

test('RUN-AB malformed and semantically invalid findings block false zero and partial positive evidence', () => {
  for (const bad of [
    '[TEMUAN_HAMA_JSON:[broken]]',
    '[TEMUAN_HAMA_JSON:[{"pestName":"Tikus"}]',
    '[TEMUAN_HAMA_JSON:{"quantity":2}]',
    '[TEMUAN_HAMA_JSON:[[broken]',
    '[TEMUAN_HAMA_JSON',
    tag([]),
    tag([{ ...validRow, quantity: 0 }]),
    tag([{ ...validRow, quantity: -1 }]),
    tag([{ ...validRow, quantity: 1.5 }]),
    tag([{ ...validRow, quantity: '2' }]),
    tag([{ ...validRow, quantity: Number.MAX_SAFE_INTEGER + 1 }]),
    tag([{ ...validRow, location: '' }]),
    tag([validRow, { ...validRow, treatmentMethod: 'Spraying' }]),
    tag([validRow, { ...validRow, pestName: 'Kecoa', treatmentMethod: 'Spraying' }]),
    tag([validRow, { ...validRow, quantity: 7 }]),
    tag([validRow, { ...validRow, pestName: ' ', quantity: 4 }]),
  ]) {
    assertAmbiguous(zeroSummary + ' ' + bad);
    assertAmbiguous(positiveSummary + ' ' + bad);
  }
  // A broken payload with no surrounding human note must never leak into the PDF.
  assertAmbiguous('[TEMUAN_HAMA_JSON:[broken]]');
});

test('RUN-AB a valid single tag preserves distinct real findings, escaped quotes, nested-looking brackets and multiline JSON', () => {
  const submission = buildActualWorksheetSubmission({
    ...monitoring,
    pestEntries: [
      { name: 'Tikus', selected: true, quantity: 2, locationNote: 'Rak ]]"A" [Utara]', conditions: ['Kotoran [lama]'] },
      { name: 'Kecoa', selected: true, quantity: 3, locationNote: 'Rak lain' },
    ],
  }, methods);
  const data = pdfData({ notes: submission.monitoringNotes });
  assert.equal(data.jenisPekerjaan, 'Monitoring saja (tanpa treatment)');
  assert.deepEqual(data.findings.map(f => [f.hama, f.quantity]), [['Tikus', 2], ['Kecoa', 3]]);
  assert.equal(data.findings[0].lokasi, 'Rak ]]"A" [Utara]');
  assert.equal(data.findings[0].notes, 'Kotoran [lama]');
  assert.doesNotMatch(data.catatan ?? '', /\[TEMUAN_HAMA_JSON/);

  const multilineTag = `[TEMUAN_HAMA_JSON:${JSON.stringify([validRow], null, 2)}]`;
  const pretty = pdfData({ notes: positiveSummary + ' ' + multilineTag });
  assert.equal(pretty.jenisPekerjaan, data.jenisPekerjaan);
  assert.equal(pretty.findings[0].quantity, 2);
});

test('RUN-AB treatment records still take precedence but ambiguous inspection results are never invented', () => {
  for (const serviceMode of ['PCO', 'AR'] as const) {
    const treatment = buildActualWorksheetSubmission({
      ...monitoring, serviceMode, operationMode: 'TREATMENT', findingsMode: 'NONE', methods: ['Spraying'],
      chemicalName: 'Bahan aktual', dosage: 'Dosis aktual', treatmentAreaSqm: '20',
    }, methods).treatment!;
    for (const technicianNotes of [
      zeroSummary,
      positiveSummary + ' ' + tag([validRow]),
      treatment.technicianNotes + ' ' + tag([]),
      treatment.technicianNotes + '\n' + treatment.technicianNotes,
    ]) {
      const data = pdfData({
        serviceType: serviceMode === 'AR' ? 'TERMITE_CONTROL' : 'GENERAL_PEST_CONTROL',
        treatmentRecord: { ...treatment, technicianNotes },
      });
      assert.equal(data.jenisPekerjaan, serviceMode === 'AR' ? 'Treatment Anti Rayap' : 'Treatment Pest Control');
      assert.match(data.chemicalSummary!, /Bahan aktual/);
      assert.equal(data.findings[0].hama, ambiguousFinding);
      assert.equal(data.findings[0].quantity, '-');
      assert.match(data.findings[0].penanganan, /Spraying/);
    }
    const positive = buildActualWorksheetSubmission({
      ...monitoring, serviceMode, operationMode: 'TREATMENT', methods: ['Spraying'],
      termiteEntries: [{ name: 'Rayap', selected: true, quantity: 4, locationNote: 'Pondasi' }],
      chemicalName: 'Bahan aktual', dosage: 'Dosis aktual', treatmentAreaSqm: '20',
    }, methods).treatment!;
    const actual = pdfData({
      treatmentRecord: positive, serviceType: serviceMode === 'AR' ? 'TERMITE_CONTROL' : 'GENERAL_PEST_CONTROL',
      notes: zeroSummary,
    });
    assert.equal(actual.findings[0].quantity, serviceMode === 'AR' ? 4 : 2);
    assert.equal(actual.findings[0].penanganan, 'Spraying');
  }
});

test('RUN-AB ambiguous authoritative evidence cannot be masked by a supplied PDF findings override', async () => {
  const data = visitReportFromWorkReport({
    ...report, notes: zeroSummary + '\n' + positiveSummary + ' ' + tag([validRow]),
  }, { ...options, findings: [{ hama: 'Tikus', quantity: 100, penanganan: 'Monitoring saja', lokasi: 'Gudang', notes: '' }] });
  assert.equal(data.jenisPekerjaan, unknownLabel);
  assert.equal(data.findings[0].hama, ambiguousFinding);
  assert.equal(data.findings[0].quantity, '-');
  const pdf = Buffer.from(await generateVisitReportPDF(data).arrayBuffer()).toString('latin1');
  assert.match(pdf, /Jenis pekerjaan belum tercatat/);
  assert.ok(pdf.includes('(Temuan belum) Tj') && pdf.includes('(terverifikasi) Tj'), 'Unknown result wraps in the PDF findings cell');
  assert.doesNotMatch(pdf, /TEMUAN_HAMA_JSON/);
});

test('RUN-AD shared UI/PDF evidence preserves known monitoring zero, found, legacy unknown and separate planned targets for AR and PCO', () => {
  for (const serviceMode of ['PCO', 'AR'] as const) {
    const base = { ...report, serviceType: serviceMode === 'AR' ? 'TERMITE_CONTROL' as const : 'GENERAL_PEST_CONTROL' as const, targetFocus: ['Target Rencana QA'] };
    const zeroNotes = buildActualWorksheetSubmission({...monitoring, serviceMode, findingsMode: 'NONE'}, methods).monitoringNotes;
    const zero = {...base, notes: zeroNotes};
    assert.equal(recordedVisitEvidence(zero).operation, 'MONITORING');
    assert.deepEqual(reportObservedPestLabels(recordedVisitEvidence(zero)), ['Tidak ditemukan hama']);
    assert.equal(visitReportFromWorkReport(zero, options).findings[0].hama, 'Tidak ditemukan hama');
    assert.deepEqual(reportPlannedTargets(zero), ['Target Rencana QA']);
    const legacy = {...base, notes: 'Catatan lama.'};
    assert.deepEqual(reportObservedPestLabels(recordedVisitEvidence(legacy)), ['Temuan belum tercatat']);
    assert.equal(visitReportFromWorkReport(legacy, options).findings[0].hama, 'Temuan belum tercatat');
    assert.deepEqual(visitReportFromWorkReport(legacy, options).plannedTargets, ['Target Rencana QA']);
    const found = {...base, notes: buildActualWorksheetSubmission({...monitoring, serviceMode, termiteEntries: [{name:'Rayap',selected:true,quantity:3,locationNote:'Pondasi'}]}, methods).monitoringNotes};
    const expected = serviceMode === 'AR' ? 'Rayap (3)' : 'Tikus (2)';
    assert.deepEqual(reportObservedPestLabels(recordedVisitEvidence(found)), [expected]);
    const invalid = {...base, notes: 'Monitoring saja (tanpa treatment). Area: Gudang. Hasil inspeksi: tidak ditemukan hama. [TEMUAN_HAMA_JSON:[]]'};
    assert.deepEqual(reportObservedPestLabels(recordedVisitEvidence(invalid)), ['Temuan belum terverifikasi']);
  }
});
test('RUN-AD roster names are not attendance and signature name is executor only', async () => {
  const base = {...report, teamMembers: [{name:'Manual QA', isManual:true}, {name:'Rekan QA', role:'Anggota'}]};
  assert.deepEqual(reportRoster(base).map(p => [p.name,p.label]), [
    [base.executorName,'Tercatat dalam tim'], ['Manual QA','Tercatat dalam tim'], ['Rekan QA','Tercatat dalam tim'],
  ]);
  const data = visitReportFromWorkReport(base, options);
  assert.equal(data.petugasSignatureName, base.executorName);
  assert.match(data.petugas, /Manual QA/);
  const draft = visitReportFromWorkReport({...base, status:'FLAGGED', checkOutAt:null}, options);
  assert.equal(draft.isInternalDraft, true);
  const docText = Buffer.from(await generateVisitReportPDF(draft).arrayBuffer()).toString('latin1');
  assert.match(docText, /DRAF INTERNAL/);
  assert.match(docText, /Tim tercatat/);
});

test('RUN-AF PCO and AR actual customer PDF includes only six reindexed work photos and both signatures', async () => {
  const make = (id: string, photoType: DocumentationPhoto['photoType'], photoTag: PhotoTag, time: string): DocumentationPhoto =>
    ({ id, photoType, photoTag, capturedAt: time, latitude: 1, longitude: 2, accuracy: 5,
      distanceToProject:10, isWithinRadius: true, metadata: {}, url: '/synthetic/'+id });
  const before = make('before','PROGRESS','BEFORE','2026-12-22T01:00:00Z');
  const process = [1,2,3,4].map(i => make('p'+i,'PROGRESS',null,`2026-12-22T0${i}:01:00Z`));
  process[0] = { ...process[0], metadata:{source:'GALLERY',timestampBasis:'UPLOAD_TIME',locationBasis:'UPLOAD_DEVICE'} };
  const after = make('after','PROGRESS','AFTER','2026-12-22T05:00:00Z');
  const checkIn = make('attendance-in','CHECK_IN','BEFORE','2026-12-22T00:30:00Z');
  const checkOut = {...make('attendance-out','CHECK_OUT','AFTER','2026-12-22T06:00:00Z'), pdfSnapshotUrl:'data:image/svg+xml,ATTENDANCE_ONLY_SENTINEL'};
  const work = [before,...process,after];
  const all = [checkOut,process[3],after,process[2],checkIn,process[1],before,process[0]];
  const calls: string[] = [];
  const deps = {
    fetchDataUrl: async (url: string) => { assert.doesNotMatch(url,/attendance/); calls.push(url); return TECH_PNG; },
    rasterize: async (data: string) => { assert.doesNotMatch(data,/ATTENDANCE_ONLY_SENTINEL/); return TECH_PNG; },
  };
  const split = splitReportPhotoEntries(all);
  assert.equal(split.work.length,6);
  assert.equal(split.internal.length,2);
  const prepared = await prepareVisitReportWorkPhotos(all,deps);
  assert.deepEqual(calls,work.map(p=>p.url));
  assert.equal(prepared.length,6);
  assert.deepEqual(prepared.map(p=>p.caption.match(/^Foto \d+/)?.[0]),['Foto 1','Foto 2','Foto 3','Foto 4','Foto 5','Foto 6']);
  assert.match(prepared[1].caption,/Proses Pekerjaan 1.*Galeri, waktu unggah/);
  assert.match(prepared[4].caption,/Proses Pekerjaan 4/);
  assert.ok(prepared.every(p=>p.dataUrl===TECH_PNG && !/Check-In|Check-Out/.test(p.caption)));
  // Prepared evidence is invariant to attendance content; renderer sees identical work-only inputs.
  const withoutAttendance = await prepareVisitReportWorkPhotos(work,deps);
  assert.deepEqual(prepared, withoutAttendance);
  const normalizePdf = (bytes: ArrayBuffer) => Buffer.from(bytes).toString('latin1')
      .replace(/\/CreationDate \(D:[^)]+\)/g,'/CreationDate (FIXED)')
      .replace(/\/ID\s*\[\s*<[^>]+>\s*<[^>]+>\s*\]/g,'/ID [FIXED]');
  for (const serviceType of ['TERMITE_CONTROL','GENERAL_PEST_CONTROL'] as const) {
    const withData = {...visitReportFromWorkReport({...report,serviceType,photos:all},{...options,photos:prepared}), createdAt:new Date('2026-12-22T07:00:00Z')};
    const withoutData = {...visitReportFromWorkReport({...report,serviceType,photos:work},{...options,photos:withoutAttendance}), createdAt:new Date('2026-12-22T07:00:00Z')};
    const pdf = normalizePdf(await generateVisitReportPDF(withData).arrayBuffer());
    const controlPdf = normalizePdf(await generateVisitReportPDF(withoutData).arrayBuffer());
    const offset = [...pdf].findIndex((ch,i)=>ch!==controlPdf[i]);
    assert.ok(pdf===controlPdf,'attendance must not change PDF bytes; first mismatch at '+offset+' '+JSON.stringify(pdf.slice(offset-20,offset+60))+' vs '+JSON.stringify(controlPdf.slice(offset-20,offset+60)));
    assert.match(pdf, /Foto 1 - Kondisi Awal/);
    assert.match(pdf, /Foto 5 - Proses Pekerjaan 4/);
    assert.match(pdf, /Foto 6 - Hasil Akhir/);
    assert.doesNotMatch(pdf,/Kehadiran .*Check-In|Penyelesaian .*Check-Out|ATTENDANCE_ONLY_SENTINEL/);
    assert.ok((pdf.match(/\/Subtype \/Image/g) ?? []).length >= 2, 'images/signatures embedded');
    // Legacy four-photo report and empty internal draft remain readable and no fabricated slots.
    const legacy = await prepareVisitReportWorkPhotos([checkIn,before,process[0],process[1],after,checkOut],deps);
    assert.equal(legacy.length,4);
    const old = await generateVisitReportPDF(visitReportFromWorkReport({...report,serviceType}, {...options,photos:legacy})).arrayBuffer();
    assert.match(normalizePdf(old),/Foto 4 - Hasil Akhir/);
    const empty = await prepareVisitReportWorkPhotos([checkIn,checkOut],deps);
    assert.deepEqual(empty,[]);
    const draft = await generateVisitReportPDF(visitReportFromWorkReport({...report,serviceType,status:'WORKING',checkOutAt:null}, {...options,photos:empty})).arrayBuffer();
    assert.match(normalizePdf(draft),/DRAF INTERNAL/);
    assert.doesNotMatch(normalizePdf(draft),/Foto 1 - /);
  }
});
