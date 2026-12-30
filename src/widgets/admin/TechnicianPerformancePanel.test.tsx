import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  filterPerformanceRows, TechnicianPerformanceContent, TechnicianPerformancePanel,
} from './TechnicianPerformancePanel';
import type { PerformanceResult, TechnicianPerformance } from '@/shared/lib/technicianPerformance';

function row(name: string, score: number | null, id = name): TechnicianPerformance {
  return {
    id, name, score, isActive: true, dueJobs: 4, completedJobs: 3, reviewedJobs: 3, pendingReviewJobs: 0, invalidReviewJobs: 0, overdueJobs: 1, excludedLegacyDocumentation: 1,
    metrics: {
      completion: { value: 75, weight: 30, sample: 4, eligible: 4, pointsEarned: 3, pointsPossible: 4 },
      satisfaction: { value: 80, weight: 25, sample: 3, eligible: 3, pointsEarned: 12, pointsPossible: 15 },
      punctuality: { value: 100, weight: 20, sample: 3, eligible: 3, pointsEarned: 3, pointsPossible: 3 },
      documentation: { value: 100, weight: 15, sample: 3, eligible: 3, pointsEarned: 3, pointsPossible: 3 },
      procedure: { value: 100, weight: 10, sample: 3, eligible: 3, pointsEarned: 3, pointsPossible: 3 },
    },
  };
}
const result = (rows: TechnicianPerformance[]): PerformanceResult => ({
  rows, days: 30, startDate: '2026-12-01', endDate: '2026-12-30', generatedAt: '2026-12-30T08:00:00Z',
  excludedQaReports: 2, excludedUnscheduledReports: 1, qaManifestChecked: false,
});
const render = (rows: TechnicianPerformance[], query = '', page = 1) => renderToStaticMarkup(
  <TechnicianPerformanceContent state={{ kind: 'ready', result: result(rows) }} query={query} page={page} onPageChange={() => {}} onRetry={() => {}} />
);

test('AM UI: default period/read-only rules and no score before fetch', () => {
  const html = renderToStaticMarkup(<TechnicianPerformancePanel companyId="fixture-tenant" actorId="fixture-admin" />);
  assert.match(html, /Memuat evaluasi kinerja/);
  assert.match(html, /<option value="30" selected="">30 hari/);
  assert.match(html, /7 hari/);
  assert.match(html, /90 hari/);
  assert.match(html, /bukan keputusan otomatis/);
  assert.match(html, /toleransi 15 menit/);
  assert.match(html, /24 Desember 2026/);
  assert.match(html, /GPS bukan bukti pelanggaran/);
  assert.match(html, /bukan penilaian seluruh prosedur kerja/);
  assert.match(html, /Isi atau kualitas foto belum diperiksa/);
  assert.match(html, /minimal 3 bukti/);
  assert.match(html, /<label for=/);
  assert.doesNotMatch(html, /fixture-tenant|fixture-admin|Simpan|Hapus|Unduh|\/100<\/span>/);
});

test('AM UI: alphabetic order, detailed weighted evidence, explicit dummy data caveat', () => {
  const html = render([row('Wahyu QA', 99), row('Ari QA', 87)]);
  assert.ok(html.indexOf('Ari QA') < html.indexOf('Wahyu QA'));
  assert.match(html, /87<span[^>]*>\/100/);
  assert.match(html, /<details/);
  assert.match(html, /Buka atau tutup rincian penilaian/);
  assert.match(html, /Penyelesaian tugas[\s\S]*?30%/);
  assert.match(html, /Kepuasan PIC[\s\S]*?25%/);
  assert.match(html, /Ketepatan waktu[\s\S]*?20%/);
  assert.match(html, /Dokumentasi kerja[\s\S]*?15%/);
  assert.match(html, /Kepatuhan prosedur[\s\S]*?10%/);
  assert.match(html, /Total bintang: 12 dari 15/);
  assert.match(html, /Bukti tersedia: 3 dari 3 laporan/);
  assert.match(html, /1 laporan lama tidak dinilai/);
  assert.match(html, /data uji yang belum diperiksa|Daftar data uji belum diperiksa/);
  assert.match(html, /Data uji yang belum ditandai dapat ikut terbaca/);
  assert.match(html, /2 laporan data uji dikenali dan tidak dinilai/);
  assert.match(html, /Laporan tanpa jadwal yang valid tidak dinilai/);
});

test('AM UI: null score/metric are not zero; real zero remains visible', () => {
  const incomplete = row('Data Belum Cukup', null);
  incomplete.isActive = false;
  incomplete.metrics.satisfaction = { value: null, sample: 0, eligible: 3, weight: 25, pointsEarned: 0, pointsPossible: 0 };
  const html = render([incomplete]);
  assert.match(html, /Belum cukup data/);
  assert.match(html, /Belum dapat dinilai/);
  assert.match(html, /Bukti tersedia: 0 dari 3 laporan/);
  assert.match(html, /Belum mencapai minimum 3/);
  assert.match(html, /Akun nonaktif/);
  assert.match(html, /0 dari 1 teknisi memiliki skor final/);
  assert.doesNotMatch(html, /(?:^|>)0<span[^>]*>\/100|Total bintang: 0 dari 0/);
  assert.match(render([row('Zero terukur', 0)]), /0<span[^>]*>\/100/);
});

test('AM UI: name search is case insensitive, escaped, default order leaves source unchanged', () => {
  const rows = [row('Yani QA', 60), row('<script>alert("Ari")</script>', 80)];
  assert.deepEqual(filterPerformanceRows(rows, ' YANI ').map(r => r.name), ['Yani QA']);
  assert.equal(rows[0].name, 'Yani QA');
  const html = render(rows, 'ari');
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /&lt;script&gt;/);
  assert.doesNotMatch(html, /Yani QA/);
});

test('AM UI: empty data, empty search and failed reads are distinct', () => {
  assert.match(render([]), /Belum ada akun teknisi/);
  assert.match(render([row('Siti QA', null)], 'MISSING'), /Tidak ada teknisi yang sesuai/);
  const error = renderToStaticMarkup(<TechnicianPerformanceContent state={{ kind: 'error' }} query="" page={1} onPageChange={() => {}} onRetry={() => {}} />);
  assert.match(error, /role="alert"/);
  assert.match(error, /Coba lagi/);
  assert.match(error, /Skor tidak ditampilkan/);
  assert.match(error, /pilih periode lebih singkat/);
  assert.doesNotMatch(error, /Data dimuat|\/100/);
  const volume = renderToStaticMarkup(<TechnicianPerformanceContent state={{ kind: 'error', message: 'Data evaluasi melebihi batas pembacaan aman. Pilih periode yang lebih singkat.' }} query="" page={1} onPageChange={() => {}} onRetry={() => {}} />);
  assert.match(volume, /melebihi batas pembacaan aman/);
  assert.match(volume, /Pilih periode yang lebih singkat/);
  assert.doesNotMatch(volume, /Data dimuat|\/100/);
});

test('AM UI: page size 20 and page bounds prevent blank stale pages', () => {
  const rows = Array.from({ length: 23 }, (_, i) => row(`QA ${String(i + 1).padStart(2, '0')}`, i));
  const first = render(rows, '', 1);
  assert.equal((first.match(/<details class="group">/g) || []).length, 20);
  assert.match(first, /1–20 dari 23 teknisi/);
  assert.match(first, /Hal. 1\/2/);
  assert.match(first, /disabled=""/);
  assert.doesNotMatch(first, /QA 21/);
  const clamped = render(rows, '', 100);
  assert.match(clamped, /21–23 dari 23 teknisi/);
  assert.equal((clamped.match(/<details class="group">/g) || []).length, 3);
});

test('AM UI: verified QA manifest does not claim clean real data or expose raw PIC payload', () => {
  const raw = Object.assign(row('Teknisi QA', 88), {
    rawPicFeedback: 'SECRET_PIC_FEEDBACK', customerPhone: 'SECRET_PHONE', debug: 'RAW_TOKEN',
  });
  const html = renderToStaticMarkup(<TechnicianPerformanceContent state={{kind: 'ready', result: {...result([raw]), qaManifestChecked: true}}} query="" page={1} onPageChange={() => {}} onRetry={() => {}} />);
  assert.match(html, /Data uji yang belum ditandai dapat ikut terbaca/);
  assert.doesNotMatch(html, /Daftar data uji belum diperiksa|SECRET_PIC_FEEDBACK|SECRET_PHONE|RAW_TOKEN/);
});

test('AN UI: distinct final score, review pending, overdue and invalid review counters; no private reviewer info',()=>{
  const item=Object.assign(row('Teknisi Contoh',null),{dueJobs:6,completedJobs:5,reviewedJobs:2,pendingReviewJobs:2,invalidReviewJobs:1,overdueJobs:1,reviewedBy:'SECRET_REVIEWER'});
  const html=render([item]);
  assert.match(html,/Skor final/);
  assert.match(html,/2 ditinjau · 2 menunggu/);
  assert.match(html,/Sudah ditinjau: 2/);
  assert.match(html,/Menunggu pemeriksaan: 2/);
  assert.match(html,/Belum selesai lewat hari jadwal: 1/);
  assert.match(html,/Catatan tinjauan belum valid: 1 \(tidak dinilai\)/);
  assert.doesNotMatch(html,/SECRET_REVIEWER/);
  const rules=renderToStaticMarkup(<TechnicianPerformancePanel companyId="fixture-tenant" actorId="fixture-admin" />);
  assert.match(rules,/Laporan yang masih menunggu pemeriksaan tidak mengurangi skor/);
  assert.match(rules,/jumlah laporan yang sudah ditinjau ditambah tugas belum selesai dari hari sebelumnya/);
});
