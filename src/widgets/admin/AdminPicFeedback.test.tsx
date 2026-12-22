import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AdminPicFeedback, parseAdminPicFeedback } from './AdminPicFeedback';
import { buildPicFeedback } from '../executor/picReviewIntegrity';
const render = (feedback: unknown) => renderToStaticMarkup(<AdminPicFeedback feedback={feedback} />);

test('AE-R03 parses existing builder output at valid rating boundaries without format marker', () => {
  for (const rating of [1,5]) {
    const value=buildPicFeedback(rating, 'Kepala Gudang', ['Tepat Waktu', 'Pekerjaan Rapi'], 'Catatan [ruang A]\nbaris kedua');
    assert.deepEqual(parseAdminPicFeedback(value), {kind:'structured',rating,role:'Kepala Gudang',tags:'Tepat Waktu, Pekerjaan Rapi',note:'Catatan [ruang A]\nbaris kedua'});
    const html=render(value);
    assert.match(html,new RegExp('Nilai kepuasan: '+rating+'/5'));
    assert.match(html,/Kepala Gudang/);
    assert.match(html,/Catatan \[ruang A\]/);
    assert.doesNotMatch(html,/STRICT_BLIND_PIC_REVIEW|\[Rating:/);
  }
});
test('AE-R03 optional fields never invent categories, role or note', () => {
  const html=render(buildPicFeedback(3,'',[],''));
  assert.match(html,/3\/5/);
  assert.doesNotMatch(html,/Jabatan:|Aspek layanan:|Catatan:/);
});
test('AE-R03 legacy plaintext safe and blank distinct from malformed', () => {
  assert.match(render(null),/Belum ada penilaian/);
  assert.match(render('  '),/Belum ada penilaian/);
  assert.match(render('Pelayanan baik.'),/Pelayanan baik\./);
  assert.doesNotMatch(render('Pelayanan baik.'),/Nilai kepuasan/);
  for(const invalid of [3,'[STRICT_BLIND_PIC_REVIEW] [Rating: 0/5]','[STRICT_BLIND_PIC_REVIEW] [Rating: 6/5]','[STRICT_BLIND_PIC_REVIEW] [Rating: 5/5] [Jabatan: rusak] [Rating: 1/5]','[Rating: 5/5]','prefix STRICT_BLIND_PIC_REVIEW']) {
    const html=render(invalid);
    assert.match(html,/formatnya belum dapat ditampilkan/);
    assert.doesNotMatch(html,/STRICT_BLIND_PIC_REVIEW|Nilai kepuasan|\[Rating:/);
  }
});
test('AE-R03 treats free-form note as text, not a second field or HTML', () => {
  const html=render(buildPicFeedback(2,'PIC',[],'<script>alert(1)</script> [Rating: 5/5]'));
  assert.match(html,/2\/5/);
  assert.match(html,/&lt;script&gt;/);
  assert.doesNotMatch(html,/<script>|Nilai kepuasan: 5/);
});

test('AE-R03 and R05 only use the existing scoped Admin detail and nullable read KPI', async () => {
  const {readFileSync}=await import('node:fs');
  const dashboard=readFileSync('src/widgets/admin/AdminDashboard.tsx','utf8');
  const api=readFileSync('src/shared/api/workReports.ts','utf8');
  const helper=readFileSync('src/shared/api/picFeedbackAccess.ts','utf8');
  const pdf=readFileSync('src/shared/utils/pdfExport.ts','utf8');
  assert.match(dashboard,/<AdminPicFeedback feedback=\{selectedReport\.customerFeedback\} \/>/);
  assert.doesNotMatch(dashboard,/\{selectedReport\.customerFeedback\s*\|\|/);
  assert.match(api,/customerFeedback: null/);
  assert.match(api,/fieldwork_read_pic_feedback/);
  assert.match(helper,/if \(!canRequestPicFeedback\(role\)\) return null/);
  assert.doesNotMatch(pdf,/customerFeedback|STRICT_BLIND_PIC_REVIEW/);
  assert.match(dashboard,/avgDurationMinutes: null/);
  assert.match(dashboard,/formatAdminRecordedDuration\(kpi\.avgDurationMinutes == null \? null : kpi\.avgDurationMinutes \* 60/);
});
