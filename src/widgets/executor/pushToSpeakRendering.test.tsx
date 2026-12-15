import test from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import React from 'react';
import { VoiceDictationButton } from './VoiceDictationButton';

test('both technician dictation variants render a hold control with keyboard help and mobile hit area', () => {
  for (const variant of ['lite', 'compact'] as const) {
    const html = renderToStaticMarkup(<VoiceDictationButton value="" onChange={() => {}} variant={variant} />);
    assert.match(html, /Tahan untuk bicara/);
    assert.match(html, /tahan Spasi atau Enter/);
    assert.match(html, /min-h-\[44px\]/);
    assert.match(html, /touch-none/);
    assert.match(html, /aria-pressed="false"/);
    assert.doesNotMatch(html, /Hentikan Dikte/);
  }
});
