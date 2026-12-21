import React from 'react';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { CameraCaptureModal } from './CameraCaptureModal';
import type { PhotoType } from '@/entities/types';

function markup(photoType: PhotoType) {
  return renderToStaticMarkup(<CameraCaptureModal photoType={photoType} projectName="Fixture QA"
    projectLat={-6.2} projectLng={106.8} projectRadius={100} executorName="Teknisi QA"
    onCaptureComplete={async () => {}} onClose={() => {}} />);
}

test('check-in and checkout render no file picker that could masquerade as live camera', () => {
  for (const type of ['CHECK_IN', 'CHECK_OUT'] as const) {
    const result = markup(type);
    assert.match(result, /<video/);
    assert.doesNotMatch(result, /type="file"|Pilih dari Galeri|capture="environment"/);
  }
});

test('progress permits gallery only with clear upload-time GPS disclosure', () => {
  const progress = markup('PROGRESS');
  assert.match(progress, /type="file"/);
  assert.match(progress, /Pilih dari Galeri/);
  assert.match(progress, /saat unggah, bukan saat foto diambil/);
});

test('all file picks explicitly gallery, while live frame capture requires live video track', () => {
  const source = readFileSync(new URL('./CameraCaptureModal.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /fileInputRef|capture="environment"|CAMERA_NATIVE_PROCESS/);
  assert.match(source, /if \(!file \|\| !allowGallery \|\| isSubmittingRef.current\) return/);
  assert.match(source, /photoSource: 'GALLERY'/);
  assert.match(source, /track.readyState === 'live' && track.enabled && !track.muted/);
});

test('GPS recovery during submission keeps preview/overlay mounted until settlement and checks epoch', () => {
  const source = readFileSync(new URL('./CameraCaptureModal.tsx', import.meta.url), 'utf8');
  assert.match(source, /if \(!isSubmittingRef.current\) \{[\s\S]*setCapturedBlob\(null\); setCapturedPreviewUrl\(null\)/);
  assert.match(source, /gpsEpoch !== gpsEpochRef.current \|\| gpsRevokedRef.current/);
  assert.match(source, /isSubmittingRef.current\) onClose/);
  assert.match(source, /className=\{\x60absolute inset-0 w-full h-full object-cover \$\{!capturedPreviewUrl/);
});
