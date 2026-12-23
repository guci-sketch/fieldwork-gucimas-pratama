import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { PhotoTag } from '@/entities/types';
import { resolveWorksheetProgressPhotos } from './worksheetProgressPhotos';

const photo = (id: string, photoTag: PhotoTag | undefined, capturedAt = '2026-12-15T08:00:00Z') =>
  ({ id, photoTag, capturedAt });

test('worksheet process slots fill sequentially while Before and After remain independent', () => {
  const empty = resolveWorksheetProgressPhotos([]);
  assert.deepEqual(empty.slots.map(s => [s.label, s.tag, s.blockedByPrevious]), [
    ['Kondisi Awal', 'BEFORE', false],
    ['Proses 1', null, false],
    ['Proses 2', null, true],
    ['Proses 3', null, true],
    ['Proses 4', null, true],
    ['Hasil Akhir', 'AFTER', false],
  ]);
  const first = photo('first', null);
  const opened = resolveWorksheetProgressPhotos([first]);
  assert.equal(opened.slots[1].photo, first);
  assert.equal(opened.slots[2].photo, undefined);
  assert.equal(opened.slots[2].blockedByPrevious, false);
});

test('process photos retain labels after refresh even if response order changes', () => {
  const early = photo('p1', null, '2026-12-15T08:00:00Z');
  const late = photo('p2', null, '2026-12-15T08:00:01Z');
  const input = [late, early];
  const result = resolveWorksheetProgressPhotos(input);
  assert.equal(result.slots[1].photo, early);
  assert.equal(result.slots[2].photo, late);
  assert.deepEqual(input, [late, early], 'must not mutate source order');
});

test('legacy photos remain viewable and equal or invalid timestamps produce deterministic slot labels', () => {
  const b1 = photo('b1', 'BEFORE');
  const b2 = photo('b2', 'BEFORE');
  const a1 = photo('a1', 'AFTER');
  const a2 = photo('a2', 'AFTER');
  const p1 = photo('p1', undefined);
  const p2 = photo('p2', null);
  const p3 = photo('p3', null, '2026-12-15T08:00:01Z');
  const p4 = photo('p4', null, '2026-12-15T08:00:02Z');
  const p5 = photo('p5', null, '2026-12-15T08:00:00'); // zoneless, sorts last
  const result = resolveWorksheetProgressPhotos([b1, b2, a1, a2, p5, p4, p3, p2, p1]);
  assert.deepEqual(result.slots.map(s => s.photo?.id), ['b1', 'p1', 'p2', 'p3', 'p4', 'a1']);
  assert.deepEqual(result.legacyUnslottedPhotos.map(p => p.id), ['b2', 'a2', 'p5']);
});

test('RUN-AF progress slots unavailable until previous process evidence is present', () => {
  for (let count = 0; count <= 4; count++) {
    const photos = Array.from({length:count}, (_,i) => photo('p'+i,null));
    const {slots} = resolveWorksheetProgressPhotos(photos);
    assert.equal(slots.length,6);
    const process = slots.filter(s => s.tag === null);
    assert.equal(process.filter(s => !!s.photo).length,count);
    assert.equal(process.filter(s => !s.photo && !s.blockedByPrevious).length,count===4 ? 0 : 1);
  }
});
