import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { WorksheetCheckoutActions } from './WorksheetCheckoutActions';

const noop = () => {};
const markup = (prepared: boolean, isOnline = true, busy = false) => renderToStaticMarkup(
  <WorksheetCheckoutActions prepared={prepared} isOnline={isOnline} busy={busy}
    onSign={noop} onCheckout={noop} onEdit={noop} />
);
const button = (html: string) => html.match(/<button[^>]*data-testid="worksheet-final-checkout"[^>]*>/)?.[0] ?? '';
test('checkout control visible but actually disabled before signed handoff', () => {
  const html = markup(false);
  assert.match(html,/Lanjut ke Tanda Tangan/);
  assert.match(button(html), /disabled=""/);
  assert.match(html,/Dokumentasi Akhir/);
  assert.doesNotMatch(html,/penilaian|feedback|rating|rahasia/);
});
test('completed PIC handoff enables separate documentation button; no immediate modal', () => {
  const html = markup(true);
  assert.ok(button(html)); assert.doesNotMatch(button(html), /disabled=""/);
  assert.match(html,/Tanda tangan pelanggan tersimpan sementara/);
  assert.match(html,/Laporan belum dikirim/);
  assert.match(html,/Ubah Laporan dan Tanda Tangan Ulang/);
  assert.doesNotMatch(html,/Lanjut ke Tanda Tangan|role="dialog"|penilaian|feedback|rating|rahasia/);
});
test('offline or busy state keeps checkout locked even after signature', () => {
  assert.match(button(markup(true,false)), /disabled=""/);
  assert.match(button(markup(true,true,true)), /disabled=""/);
});
