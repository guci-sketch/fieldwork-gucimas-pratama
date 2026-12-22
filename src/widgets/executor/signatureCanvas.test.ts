import { test } from 'node:test';
import assert from 'node:assert/strict';
import { signaturePointFromRect } from './signatureCanvas';

test('signature coordinates map to original bitmap after realigned and resized viewport', () => {
  const geometry = { width: 300, height: 160 };
  assert.deepEqual(signaturePointFromRect({left: 10, top: 20, width: 300, height: 160}, geometry, 160, 100), {x: 150, y: 80});
  assert.deepEqual(signaturePointFromRect({left: 22, top: 100, width: 600, height: 320}, geometry, 322, 260), {x: 150, y: 80});
  assert.deepEqual(signaturePointFromRect({left: 40, top: 150, width: 250, height: 160}, geometry, 165, 230), {x: 150, y: 80});
});

test('signature coordinates clamp offscreen drags and refuse hidden canvas', () => {
  const geometry = {width: 300, height: 160};
  assert.deepEqual(signaturePointFromRect({left: 50, top: 100, width: 300, height: 160}, geometry, 20, 300), {x: 0, y: 160});
  assert.equal(signaturePointFromRect({left: 0, top: 0, width: 0, height: 160}, geometry, 5, 5), null);
  assert.equal(signaturePointFromRect({left: 0, top: 0, width: 300, height: 160}, geometry, NaN, 5), null);
});
