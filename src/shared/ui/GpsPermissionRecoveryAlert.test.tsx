import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { GpsPermissionRecoveryAlert, type GpsAlertStatus } from './GpsPermissionRecoveryAlert';

const render = (status: GpsAlertStatus, cancel = false, dark = false) =>
  renderToStaticMarkup(<GpsPermissionRecoveryAlert status={status} onRetry={() => {}} onCancel={cancel ? () => {} : undefined} dark={dark} />);
test('prompt offers a single permission action without bypass', () => {
  const html = render('prompt');
  assert.match(html, /Izinkan GPS/); assert.doesNotMatch(html, /Sambungkan Kembali|Batal|Nanti Saja|disabled=""/);
});
test('denied offers reconnect and honest site/device recovery instructions', () => {
  const html = render('permission', true, true);
  assert.match(html, /Sambungkan Kembali/);
  assert.match(html, /Lokasi → Izinkan/); assert.match(html, /pengaturan HP/);
  assert.match(html, /Batal/); assert.doesNotMatch(html, /chrome:\/\/|href=|disabled=""/);
});
test('checking disables retry; optional cancel stays available', () => {
  const html = render('checking', true);
  assert.match(html, /data-testid="gps-recovery-action" disabled=""/);
  assert.match(html, /Batal/);
});
test('other GPS errors provide relevant help, not a misleading permission reset', () => {
  for (const [status, phrase] of [['timeout','terlalu lama'], ['unavailable','area terbuka'], ['offline','Internet wajib'], ['unsupported','tidak mendukung'], ['insecure','HTTPS'], ['invalid','tidak valid'], ['unknown','belum dapat dibaca']] as const) {
    const html = render(status);
    assert.match(html, new RegExp(phrase)); assert.match(html, /Coba Lagi/);
    assert.doesNotMatch(html, /Sambungkan Kembali/);
  }
});
