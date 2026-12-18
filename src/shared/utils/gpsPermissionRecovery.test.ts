import { test } from 'node:test';
import assert from 'node:assert/strict';
import { watchGpsPermissionRecovery } from './gpsPermissionRecovery';

class FakePermission extends EventTarget {
  state: PermissionState = 'denied';
  change(state: PermissionState) { this.state = state; this.dispatchEvent(new Event('change')); }
}
class FakePage extends EventTarget { visibilityState: DocumentVisibilityState = 'visible'; }
const tick = () => new Promise<void>(resolve => setImmediate(resolve));
function setup(hasApi = true) {
  const permission = new FakePermission();
  const page = new FakePage();
  const win = new EventTarget();
  let retries = 0;
  const stop = watchGpsPermissionRecovery(() => { retries++; }, {
    query: async () => hasApi ? permission as unknown as PermissionStatus : null,
    page, win
  });
  return { permission, page, win, stop, retries: () => retries };
}
test('denied and prompt never automatically request GPS', async () => {
  const h = setup(); await tick();
  h.win.dispatchEvent(new Event('focus')); await tick();
  h.permission.change('prompt'); await tick();
  assert.equal(h.retries(), 0); h.stop();
});
test('grant on return retries exactly once even with repeated focus and permission events', async () => {
  const h = setup(); await tick();
  h.permission.change('granted');
  h.win.dispatchEvent(new Event('focus')); h.page.dispatchEvent(new Event('visibilitychange'));
  await tick();
  h.win.dispatchEvent(new Event('focus')); await tick();
  assert.equal(h.retries(), 1); h.stop();
});
test('grant while hidden waits until visible and does not continue after cleanup', async () => {
  const h = setup(); await tick();
  h.page.visibilityState = 'hidden'; h.permission.change('granted'); await tick();
  assert.equal(h.retries(), 0);
  h.page.visibilityState = 'visible'; h.page.dispatchEvent(new Event('visibilitychange')); await tick();
  assert.equal(h.retries(), 1);
  h.stop(); h.win.dispatchEvent(new Event('focus')); h.permission.change('granted'); await tick();
  assert.equal(h.retries(), 1);
});
test('unsupported Permissions API is safe; explicit retry remains available', async () => {
  const h = setup(false); await tick();
  h.win.dispatchEvent(new Event('focus')); await tick(); assert.equal(h.retries(), 0); h.stop();
});
test('cancel before permission query resolves cannot recover a dismissed request', async () => {
  const page = new FakePage(), win = new EventTarget(), permission = new FakePermission();
  let resolve!: (value: PermissionStatus) => void; let retries = 0;
  const stop = watchGpsPermissionRecovery(() => { retries++; }, { query: () => new Promise(r => { resolve = r; }), page, win });
  win.dispatchEvent(new Event('focus')); stop(); permission.state = 'granted'; resolve(permission as unknown as PermissionStatus); await tick();
  assert.equal(retries, 0);
});
