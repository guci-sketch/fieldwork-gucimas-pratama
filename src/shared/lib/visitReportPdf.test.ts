import test from 'node:test';
import assert from 'node:assert/strict';
import type { WorkReport } from '@/entities/types';
import { buildActualWorksheetSubmission, type ActualWorksheetInput, type WorksheetMethod } from '@/widgets/executor/worksheetDataIntegrity';
import { buildPdfWorkTimes, buildReportPdfFilename } from '@/shared/utils/pdfReportHelpers';
import { generateVisitReportPDF, visitReportFromWorkReport } from './visitReportPdf';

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
