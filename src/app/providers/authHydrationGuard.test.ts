import test from 'node:test';
import assert from 'node:assert/strict';
import { createAuthHydrationGuard } from './authHydrationGuard';

test('initial session cannot overwrite a later signed-in session', () => {
  const gate = createAuthHydrationGuard();
  const initial = gate.begin();
  const signedIn = gate.begin();
  assert.equal(gate.current(initial), false);
  assert.equal(gate.current(signedIn), true);
});

test('late profile response cannot restore a signed-out or switched account', () => {
  const gate = createAuthHydrationGuard();
  const profileA = gate.begin();
  const signedOut = gate.begin();
  const profileB = gate.begin();
  assert.equal(gate.current(profileA), false);
  assert.equal(gate.current(signedOut), false);
  assert.equal(gate.current(profileB), true);
});
