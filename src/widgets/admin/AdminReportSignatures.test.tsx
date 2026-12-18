import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AdminReportSignatures, signatureDateWib, signatureImageSource } from './AdminReportSignatures';

const tech = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aL1sAAAAASUVORK5CYII=';
const client = 'data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2010%2010%22%3E%3Cpath%20d%3D%22M1%201L9%209%22%2F%3E%3C%2Fsvg%3E';
const report = {
  id: 'qa-report', status: 'COMPLETED' as const,
  executorName: 'Teknisi QA', customerName: 'PIC QA',
  technicianSignature: tech, customerSignature: client,
  technicianSignedAt: '2026-12-18T06:10:00Z', checkOutAt: '2026-12-18T06:15:00Z',
};
const render = (overrides: Partial<React.ComponentProps<typeof AdminReportSignatures>['report']> = {}) =>
  renderToStaticMarkup(<AdminReportSignatures report={{ ...report, ...overrides }} />);

test('Admin renders distinct stored technician and customer signatures in the completed report', () => {
  const html = render();
  assert.equal((html.match(/<img /g) || []).length, 2);
  assert.ok(html.includes('src="' + tech + '" alt="Tanda Tangan Teknisi"'));
  assert.ok(html.includes('src="' + client + '" alt="Tanda Tangan Pelanggan"'));
  assert.match(html, /Teknisi QA/);
  assert.match(html, /PIC QA/);
  assert.match(html, /Ditandatangani: 18 Des 2026, 13\.10 WIB/);
  assert.match(html, /Check-out tercatat: 18 Des 2026, 13\.15 WIB/);
});

test('Missing customer name does not hide either saved signature', () => {
  const html = render({ customerName: '' });
  assert.match(html, /Nama belum tercatat/);
  assert.equal((html.match(/<img /g) || []).length, 2);
});

test('Legacy missing customer signature does not hide technician signature', () => {
  const html = render({ customerSignature: null, customerName: '' });
  assert.equal((html.match(/<img /g) || []).length, 1);
  assert.match(html, /alt="Tanda Tangan Teknisi"/);
  assert.match(html, /Tanda tangan belum tersedia/);
  assert.doesNotMatch(html, /alt="Tanda Tangan Pelanggan"/);
});

test('Closed historical reports with no signatures show honest placeholders', () => {
  for (const status of ['COMPLETED', 'FLAGGED', 'REVIEWED'] as const) {
    const html = render({ status, checkOutAt: null, technicianSignature: null, customerSignature: null });
    assert.equal((html.match(/Tanda tangan belum tersedia/g) || []).length, 2);
    assert.doesNotMatch(html, /<img /);
  }
});

test('Unsigned ready report does not display an unnecessary signature section', () => {
  assert.equal(render({ status: 'READY', checkOutAt: null, technicianSignature: null, customerSignature: null }), '');
});

test('Only image-data sources are accepted; malformed or remote content is not loaded', () => {
  for (const source of [null, undefined, '', 'data:image/png;base64,', 'https://example.test/signature.png',
    'javascript:alert(1)', 'data:text/html,<h1>unsafe</h1>', 'data:image/jpeg;base64,AAAA', 'data:image/webp;base64,AAAA']) {
    assert.equal(signatureImageSource(source), null);
  }
  for (const source of [tech, client]) {
    assert.equal(signatureImageSource(source), source);
  }
  const html = render({ technicianSignature: 'https://example.test/signature.png' });
  assert.doesNotMatch(html, /example\.test/);
  assert.match(html, /Tanda tangan belum dapat ditampilkan/);
});

test('Missing or invalid timestamp is not substituted with an invented time', () => {
  assert.equal(signatureDateWib('invalid'), null);
  assert.equal(signatureDateWib(null), null);
  assert.match(render({ technicianSignedAt: null }), /Waktu belum tercatat/);
  assert.equal(signatureDateWib('2026-12-18T18:00:00Z'), '19 Des 2026, 01.00 WIB');
});

test('Admin detail and PDF share the scoped full report, including both signature fields', () => {
  const dashboard = readFileSync('src/widgets/admin/AdminDashboard.tsx', 'utf8');
  const api = readFileSync('src/shared/api/admin.ts', 'utf8');
  const workReports = readFileSync('src/shared/api/workReports.ts', 'utf8');
  const pdf = readFileSync('src/shared/utils/pdfExport.ts', 'utf8');
  const view = readFileSync('src/widgets/admin/AdminReportSignatures.tsx', 'utf8');
  assert.match(dashboard, /<AdminReportSignatures report=\{selectedReport\} \/>/);
  assert.match(dashboard, /exportReportToPdf\(selectedReport,/);
  assert.match(dashboard, /isCurrentReportSelection\(detailSelection,/);
  assert.match(api, /const scope = await requireAdminReportScope\(id\);\s*const report = await fetchWorkReport\(id\);/);
  assert.match(workReports, /const selectFull = .*customer_signature, technician_signature, technician_signed_at/);
  assert.match(workReports, /customerSignature: row\.customer_signature/);
  assert.match(workReports, /technicianSignature: row\.technician_signature/);
  assert.match(pdf, /technicianSignature/);
  assert.match(pdf, /customerSignature/);
  assert.match(view, /onError=\{\(\) => setFailedSource\(source\)\}/);
  assert.doesNotMatch(view, /customerFeedback|localStorage|sessionStorage|supabase|console\./);
});


test('Both Admin signatures and missing-image messages use a white paper surface isolated from dark utility overrides', () => {
  const html = render({ customerSignature: null });
  const css = readFileSync('src/app/index.css', 'utf8');
  assert.equal((html.match(/signature-evidence-surface/g) || []).length, 2);
  assert.doesNotMatch(html, /\bbg-white\b|text-slate-600/);
  assert.match(css, /\.signature-evidence-surface\s*\{[^}]*background-color:\s*#fff;[^}]*color:\s*#475569;[^}]*color-scheme:\s*light;/);
});
