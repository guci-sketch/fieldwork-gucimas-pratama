import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { isVoiceToTextEnabled, VOICE_TO_TEXT_ENABLED } from './voiceFeatureFlag';
import { ReportNotesVoiceControl } from './ReportNotesVoiceControl';
import { WORKSHEET_GUIDE_STEPS } from './spotlightGuideSteps';

test('VTT flag fails closed; only explicit string true enables', () => {
  for (const value of [undefined, null, '', 'false', 'TRUE', '1', true, 1]) {
    assert.equal(isVoiceToTextEnabled(value), false);
  }
  assert.equal(isVoiceToTextEnabled('true'), true);
});

test('default notes controls show manual label, not microphone or dictation component', () => {
  assert.equal(VOICE_TO_TEXT_ENABLED, false);
  for (const variant of ['lite', 'compact'] as const) {
    const html = renderToStaticMarkup(<ReportNotesVoiceControl value="manual" onChange={() => {}} variant={variant} />);
    assert.match(html, /Catatan dan Saran/);
    assert.doesNotMatch(html, /voice-dictation|Tahan untuk bicara|<button|<svg/);
  }
});

test('default guide describes manual notes and accurately labels read-only GPS preview', () => {
  const note = WORKSHEET_GUIDE_STEPS.find(s => s.id === 'worksheet-voice');
  assert.equal(note?.title, 'Catatan dan Saran');
  assert.doesNotMatch(note?.description ?? '', /dikte|mikrofon|bicara/i);
  const gps = WORKSHEET_GUIDE_STEPS.find(s => s.id === 'worksheet-gps');
  assert.match(gps?.description ?? '', /Baca GPS untuk Pratinjau/);
  assert.doesNotMatch(gps?.description ?? '', /Simpan Lokasi Saat Ini/);
});
