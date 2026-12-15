import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DICTATION_SETTLE_MS,
  DICTATION_STOP_TIMEOUT_MS,
  DictationResultBuffer,
  mergeDictationText,
  type SpeechRecognitionLike,
  type SpeechRecognitionResultEventLike,
} from './voiceDictationUtils';
import { VoiceDictationSession, type DictationStatus } from './voiceDictationSession';

type Result = [final: boolean, text: string, confidence?: number];
function event(resultIndex: number, ...segments: Result[]): SpeechRecognitionResultEventLike {
  return {
    resultIndex,
    results: segments.map(([isFinal, transcript, confidence]) => ({ isFinal, length: 1, 0: { transcript, confidence } })),
  };
}

function timerHarness() {
  type Timer = ReturnType<typeof setTimeout>;
  let now = 0;
  let nextId = 0;
  const jobs = new Map<Timer, { at: number; callback: () => void }>();
  return {
    set: (callback: () => void, delayMs: number) => {
      const id = ++nextId as unknown as Timer;
      jobs.set(id, { at: now + delayMs, callback });
      return id;
    },
    clear: (id: Timer) => { jobs.delete(id); },
    pending: () => jobs.size,
    advance: (ms: number) => {
      const until = now + ms;
      while (true) {
        const next = [...jobs].sort(([, a], [, b]) => a.at - b.at).find(([, job]) => job.at <= until);
        if (!next) break;
        const [id, job] = next;
        jobs.delete(id);
        now = job.at;
        job.callback();
      }
      now = until;
    },
  };
}

function fakeSession() {
  let starts = 0;
  let stops = 0;
  let aborts = 0;
  const recognition: SpeechRecognitionLike = {
    lang: 'id-ID', continuous: true, interimResults: true,
    onstart: null, onend: null, onresult: null, onerror: null,
    start: () => { starts++; }, stop: () => { stops++; }, abort: () => { aborts++; },
  };
  let note = 'Catatan awal.';
  let preview = '';
  const statuses: DictationStatus[] = [];
  const finals: string[] = [];
  const timeline: string[] = [];
  const outcomes: { error?: string; needsReview: boolean }[] = [];
  const timers = timerHarness();
  const session = new VoiceDictationSession(recognition, {
    onStatus: status => { statuses.push(status); timeline.push(status); },
    onPreview: text => { preview = text; },
    onFinal: text => { finals.push(text); note = mergeDictationText(note, text); timeline.push('final'); },
    onFinish: result => { outcomes.push(result); timeline.push('finish'); },
  }, timers);
  return {
    session, recognition, statuses, finals, timeline, outcomes, timers,
    get note() { return note; },
    set note(value: string) { note = value; },
    get preview() { return preview; },
    get starts() { return starts; },
    get stops() { return stops; },
    get aborts() { return aborts; },
  };
}

test('final indexes are committed exactly once despite a cumulative callback and replay', () => {
  const buffer = new DictationResultBuffer();
  assert.equal(buffer.consume(event(0, [true, 'ditemukan rayap'])).preview, 'ditemukan rayap');
  assert.equal(buffer.flush(), 'ditemukan rayap');
  assert.equal(buffer.consume(event(0, [true, 'ditemukan rayap'])).changed, false);
  assert.equal(buffer.flush(), '');
  buffer.consume(event(0, [true, 'ditemukan rayap'], [true, 'di kusen']));
  assert.equal(buffer.flush(), 'di kusen');
});

test('interim revisions replace or disappear; only final segments reach the note', () => {
  const buffer = new DictationResultBuffer();
  assert.equal(buffer.consume(event(0, [false, 'cek area'])).preview, 'cek area');
  assert.equal(buffer.consume(event(0, [false, 'cek area dapur'])).preview, 'cek area dapur');
  assert.equal(buffer.flush(), '');
  assert.equal(buffer.consume(event(0)).preview, '');
  buffer.consume(event(0, [true, 'cek lantai']));
  assert.equal(buffer.flush(), 'cek lantai');
});

test('intentional repeats are preserved at distinct final indexes and across sessions', () => {
  const buffer = new DictationResultBuffer();
  buffer.consume(event(0, [true, 'dua dua'], [true, 'dua dua']));
  assert.equal(buffer.flush(), 'dua dua dua dua');
  const nextSession = new DictationResultBuffer();
  nextSession.consume(event(0, [true, 'dua dua']));
  assert.equal(nextSession.flush(), 'dua dua');
});

test('quiet window batches final output, repeated callbacks do not reset it indefinitely', () => {
  const h = fakeSession();
  h.session.start();
  h.recognition.onstart?.();
  h.recognition.onresult?.(event(0, [true, 'ditemukan rayap']));
  h.timers.advance(DICTATION_SETTLE_MS - 1);
  assert.equal(h.note, 'Catatan awal.');
  assert.equal(h.preview, 'ditemukan rayap');
  h.recognition.onresult?.(event(0, [true, 'ditemukan rayap']));
  h.timers.advance(1);
  assert.equal(h.note, 'Catatan awal. Ditemukan rayap');
  assert.equal(h.preview, '');
  h.recognition.onresult?.(event(0, [true, 'ditemukan rayap'], [true, 'di kusen']));
  h.timers.advance(DICTATION_SETTLE_MS);
  assert.equal(h.note, 'Catatan awal. Ditemukan rayap di kusen');
  assert.deepEqual(h.finals, ['ditemukan rayap', 'di kusen']);
});

test('manual edit in the quiet window is preserved, followed by the recognized text', () => {
  const h = fakeSession();
  h.session.start();
  h.recognition.onresult?.(event(0, [true, 'di dekat saluran']));
  h.note = 'Catatan disunting.';
  h.timers.advance(DICTATION_SETTLE_MS);
  assert.equal(h.note, 'Catatan disunting. Di dekat saluran');
});

test('revised result at a pending final index replaces old candidate before commit', () => {
  const h = fakeSession();
  h.session.start();
  h.recognition.onresult?.(event(0, [true, 'rayap']));
  h.timers.advance(DICTATION_SETTLE_MS - 50);
  h.recognition.onresult?.(event(0, [true, 'kecoa']));
  h.timers.advance(50);
  assert.deepEqual(h.finals, []);
  h.timers.advance(DICTATION_SETTLE_MS - 50);
  assert.deepEqual(h.finals, ['kecoa']);
});

test('stop awaits a late final callback and flushes it before releasing form submit', () => {
  const h = fakeSession();
  h.session.start();
  h.session.start();
  assert.equal(h.starts, 1);
  assert.deepEqual(h.statuses, ['starting']);
  h.recognition.onstart?.();
  h.recognition.onresult?.(event(0, [false, 'saran']));
  h.session.stop();
  h.session.stop();
  assert.equal(h.stops, 1);
  assert.equal(h.statuses.at(-1), 'stopping');
  h.recognition.onresult?.(event(0, [true, 'saran tutup celah']));
  h.recognition.onend?.();
  assert.deepEqual(h.timeline, ['starting', 'listening', 'stopping', 'final', 'finish', 'idle']);
  assert.deepEqual(h.finals, ['saran tutup celah']);
  assert.equal(h.timers.pending(), 0);
});

test('stop during microphone permission request cannot create another recording', () => {
  const h = fakeSession();
  h.session.start();
  h.session.stop();
  h.recognition.onstart?.();
  assert.equal(h.stops, 2); // stop is requested again if permission resolved after release
  assert.deepEqual(h.statuses, ['starting', 'stopping']);
  h.recognition.onend?.();
  assert.deepEqual(h.statuses, ['starting', 'stopping', 'idle']);
});

test('network error saves finalized notes, clears interim and ignores stale callbacks', () => {
  const h = fakeSession();
  h.session.start();
  h.recognition.onresult?.(event(0, [true, 'area dapur'], [false, 'belum selesai']));
  const staleResult = h.recognition.onresult;
  const staleEnd = h.recognition.onend;
  h.recognition.onerror?.({ error: 'network' });
  staleResult?.(event(0, [true, 'area dapur'], [true, 'duplikat']));
  staleEnd?.();
  h.timers.advance(DICTATION_STOP_TIMEOUT_MS);
  assert.deepEqual(h.finals, ['area dapur']);
  assert.deepEqual(h.outcomes, [{ error: 'network', needsReview: false }]);
  assert.equal(h.preview, '');
  assert.equal(h.statuses.at(-1), 'idle');
});

test('timeout releases controls with safe fallback if browser never signals end', () => {
  const h = fakeSession();
  h.session.start();
  h.session.stop();
  h.recognition.onresult?.(event(0, [true, 'catatan final']));
  h.timers.advance(DICTATION_STOP_TIMEOUT_MS);
  assert.equal(h.aborts, 1);
  assert.equal(h.timers.pending(), 0);
  assert.deepEqual(h.outcomes, [{ error: 'stop-timeout', needsReview: false }]);
  assert.deepEqual(h.finals, ['catatan final']);
  assert.equal(h.statuses.at(-1), 'idle');
});

test('synchronous recognition end during stop does not leave a timeout', () => {
  const h = fakeSession();
  h.session.start();
  h.recognition.stop = () => h.recognition.onend?.();
  h.session.stop();
  assert.equal(h.timers.pending(), 0);
  assert.equal(h.statuses.at(-1), 'idle');
});

test('permission denial ends session and never commits provisional or empty text', () => {
  const h = fakeSession();
  h.session.start();
  h.recognition.onerror?.({ error: 'not-allowed' });
  assert.deepEqual(h.outcomes, [{ error: 'not-allowed', needsReview: false }]);
  assert.deepEqual(h.finals, []);
  assert.equal(h.statuses.at(-1), 'idle');
});

test('unfinalized trailing speech is not silently persisted; users receive a review warning', () => {
  const h = fakeSession();
  h.session.start();
  h.recognition.onresult?.(event(0, [true, 'area dapur'], [false, 'lanjutan belum jelas']));
  h.recognition.onend?.();
  assert.deepEqual(h.finals, ['area dapur']);
  assert.deepEqual(h.outcomes, [{ error: 'unfinalized-speech', needsReview: false }]);
});

test('low ASR confidence triggers advisory, not automatic deletion; missing confidence is accepted', () => {
  const h = fakeSession();
  h.session.start();
  h.recognition.onresult?.(event(0, [true, 'lemah', 0.2], [true, 'normal', 0.8], [true, 'tidak tersedia', 0]));
  h.recognition.onend?.();
  assert.deepEqual(h.finals, ['lemah normal tidak tersedia']);
  assert.deepEqual(h.outcomes, [{ error: undefined, needsReview: true }]);
});

test('disposal cancels pending timers and detaches callbacks without writing abandoned form', () => {
  const h = fakeSession();
  h.session.start();
  h.recognition.onresult?.(event(0, [true, 'teks belum disimpan']));
  const stale = h.recognition.onresult;
  h.session.dispose();
  stale?.(event(0, [true, 'teks tidak sah']));
  h.timers.advance(DICTATION_STOP_TIMEOUT_MS);
  assert.equal(h.aborts, 1);
  assert.equal(h.timers.pending(), 0);
  assert.deepEqual(h.finals, []);
});

test('start failure releases form controls and allows a manual fallback', () => {
  const h = fakeSession();
  h.recognition.start = () => { throw new Error('microphone unavailable'); };
  h.session.start();
  assert.deepEqual(h.statuses, ['starting', 'idle']);
  assert.deepEqual(h.outcomes, [{ error: 'start-failed', needsReview: false }]);
  assert.equal(h.timers.pending(), 0);
});

test('speech replay after editing committed text does not reinsert deleted speech', () => {
  const h = fakeSession();
  h.session.start();
  h.recognition.onresult?.(event(0, [true, 'area dapur']));
  h.timers.advance(DICTATION_SETTLE_MS);
  h.note = 'Catatan dikoreksi.';
  h.recognition.onresult?.(event(0, [true, 'area dapur'], [true, 'periksa pantry']));
  h.timers.advance(DICTATION_SETTLE_MS);
  assert.equal(h.note, 'Catatan dikoreksi. Periksa pantry');
});

test('an unavailable ASR confidence value does not produce a low-confidence advisory', () => {
  const h = fakeSession();
  h.session.start();
  h.recognition.onresult?.(event(0, [true, 'temuan', 0], [true, 'di lapangan']));
  h.recognition.onend?.();
  assert.deepEqual(h.outcomes, [{ error: undefined, needsReview: false }]);
  assert.deepEqual(h.finals, ['temuan di lapangan']);
});
