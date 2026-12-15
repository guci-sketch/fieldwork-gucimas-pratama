import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { CustomerReviewFormModal } from './CustomerReviewFormModal';
import { CheckoutHandoffModal } from './CheckoutHandoffModal';

test('PIC signature initial render is neutral and does not announce evaluation or checkout', () => {
  const markup = renderToStaticMarkup(<CustomerReviewFormModal initialName="QA PIC" onClose={() => {}} onSubmit={async () => {}} />);
  assert.match(markup, /Tanda Tangan Pelanggan/);
  assert.match(markup, /Konfirmasi Tanda Tangan/);
  assert.doesNotMatch(markup, /penilaian|feedback|rating|rahasia|bintang|\bWO\b|Ambil Foto Akhir/i);
});

test('final handoff exposes photo capture only and no evaluation detail', () => {
  const markup = renderToStaticMarkup(<CheckoutHandoffModal isOnline onCapture={() => {}} onReturn={() => {}} />);
  assert.match(markup, /Dokumentasi Akhir/);
  assert.match(markup, /Ambil Foto Akhir/);
  assert.match(markup, /Kembali ke Lembar Kerja/);
  assert.doesNotMatch(markup, /penilaian|feedback|rating|rahasia|bintang|\bWO\b|STRICT_BLIND/i);
});

test('offline final handoff disables capture and provides recovery guidance', () => {
  const markup = renderToStaticMarkup(<CheckoutHandoffModal isOnline={false} onCapture={() => {}} onReturn={() => {}} />);
  assert.match(markup, /Sambungkan internet/);
  assert.match(markup, /<button[^>]*disabled=""[^>]*>Ambil Foto Akhir<\/button>/);
  assert.doesNotMatch(markup, /<button[^>]*disabled=""[^>]*>Kembali ke Lembar Kerja<\/button>/);
});

test('initial PIC signature controls retain touch targets and stack input fields on narrow screens', () => {
  const markup = renderToStaticMarkup(<CustomerReviewFormModal initialName="QA PIC" onClose={() => {}} onSubmit={async () => {}} />);
  assert.match(markup, /aria-label="Tutup" class="w-11 h-11/);
  assert.match(markup, /grid-cols-1 min-\[375px\]:grid-cols-2/);
  assert.match(markup, /pb-\[max\(1.5rem,env\(safe-area-inset-bottom\)\)\]/);
});

test('final handoff clearly requests live camera evidence and allows scroll on short screens', () => {
  const markup = renderToStaticMarkup(<CheckoutHandoffModal isOnline onCapture={() => {}} onReturn={() => {}} />);
  assert.match(markup, /foto check-out langsung dari kamera/);
  assert.match(markup, /max-h-\[92dvh\] overflow-y-auto/);
});
