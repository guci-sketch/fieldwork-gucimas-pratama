import test from 'node:test';
import assert from 'node:assert/strict';
import { PushToSpeakHold, speakKey } from './pushToSpeakHold';

const touch = (id: number) => ({ kind: 'pointer' as const, id });
const space = { kind: 'key' as const, id: 'Space' as const };
const enter = { kind: 'key' as const, id: 'Enter' as const };

function setup() {
  const hold = new PushToSpeakHold();
  const calls: string[] = [];
  const start = () => { calls.push('start'); return true; };
  const stop = () => { calls.push('stop'); };
  return { hold, calls, start, stop };
}

test('one press starts and one release stops, with no click toggle', () => {
  const h = setup();
  assert.equal(h.hold.begin(touch(1), h.start), true);
  assert.deepEqual(h.calls, ['start']);
  assert.equal(h.hold.release(touch(1), h.stop), true);
  assert.deepEqual(h.calls, ['start', 'stop']);
});

test('extra fingers and mismatched keys cannot interrupt an owned press', () => {
  const h = setup();
  h.hold.begin(touch(1), h.start);
  assert.equal(h.hold.begin(touch(2), h.start), false);
  assert.equal(h.hold.release(touch(2), h.stop), false);
  assert.equal(h.hold.release(space, h.stop), false);
  assert.equal(h.hold.release(touch(1), h.stop), true);
  assert.deepEqual(h.calls, ['start', 'stop']);
});

test('global release, local release and lost capture are idempotent', () => {
  const h = setup();
  h.hold.begin(touch(4), h.start);
  assert.equal(h.hold.release(touch(4), h.stop), true);
  assert.equal(h.hold.release(touch(4), h.stop), false);
  assert.equal(h.hold.cancel(h.stop), false);
  assert.deepEqual(h.calls, ['start', 'stop']);
});

test('keyboard can hold Space or Enter and repeats never create new sessions', () => {
  const h = setup();
  assert.equal(speakKey(' '), 'Space');
  assert.equal(speakKey('Spacebar'), 'Space');
  assert.equal(speakKey('Enter'), 'Enter');
  assert.equal(speakKey('Tab'), null);
  h.hold.begin(space, h.start);
  assert.equal(h.hold.begin(space, h.start), false);
  assert.equal(h.hold.release(enter, h.stop), false);
  h.hold.release(space, h.stop);
  h.hold.begin(enter, h.start);
  h.hold.release(enter, h.stop);
  assert.deepEqual(h.calls, ['start', 'stop', 'start', 'stop']);
});

test('cancellation on blur, page hide or disabled stops once and requires a new press', () => {
  const h = setup();
  h.hold.begin(touch(2), h.start);
  h.hold.cancel(h.stop);
  h.hold.cancel(h.stop);
  h.hold.release(touch(2), h.stop);
  h.hold.begin(touch(3), h.start);
  h.hold.release(touch(3), h.stop);
  assert.deepEqual(h.calls, ['start', 'stop', 'start', 'stop']);
});

test('new press during finalization is rejected by the start guard and can retry later', () => {
  const h = setup();
  h.hold.begin(touch(1), h.start);
  h.hold.release(touch(1), h.stop);
  assert.equal(h.hold.begin(touch(2), () => false), false);
  assert.equal(h.hold.release(touch(2), h.stop), false);
  h.hold.begin(touch(3), h.start);
  h.hold.release(touch(3), h.stop);
  assert.deepEqual(h.calls, ['start', 'stop', 'start', 'stop']);
});

test('failure and unmount clear the owner without accidental restart or repeated stop', () => {
  const h = setup();
  assert.equal(h.hold.begin(touch(1), () => false), false);
  assert.throws(() => h.hold.begin(touch(2), () => { throw Error('not allowed'); }));
  h.hold.begin(touch(3), h.start);
  h.hold.reset(); // recognizer dispose is owned by component unmount
  assert.equal(h.hold.release(touch(3), h.stop), false);
  assert.deepEqual(h.calls, ['start']);
});
