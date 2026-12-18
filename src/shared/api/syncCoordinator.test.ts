import test from 'node:test';
import assert from 'node:assert/strict';
import { createSyncCoordinator } from './syncCoordinator';

test('failed sync retries immediately while a successful sync is throttled per identity', async () => {
  let now = 1000;
  const run = createSyncCoordinator(5000, () => now);
  let calls = 0;
  const fail = async () => { calls++; throw new Error('network down'); };
  await assert.rejects(run('company:user', false, fail), /network down/);
  await run('company:user', false, async () => { calls++; });
  await run('company:user', false, async () => { calls++; });
  assert.equal(calls, 2);
  await run('company:other', false, async () => { calls++; });
  now += 5001;
  await run('company:user', false, async () => { calls++; });
  assert.equal(calls, 4);
});

test('concurrent requests share a sync and wait for its completion', async () => {
  const run = createSyncCoordinator(5000);
  let calls = 0;
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const work = async () => { calls++; await gate; };
  const first = run('company:user', false, work);
  const second = run('company:user', false, work);
  release();
  await Promise.all([first, second]);
  assert.equal(calls, 1);
});
