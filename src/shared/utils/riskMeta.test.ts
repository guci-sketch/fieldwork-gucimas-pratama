import test from 'node:test';
import assert from 'node:assert/strict';
import { isRiskPending } from './riskMeta';

test('a not-yet-started task has no completed risk assessment', () => {
  assert.equal(isRiskPending('READY', 'NORMAL', 0), true);
  assert.equal(isRiskPending('DRAFT', 'NORMAL', 0), true);
  assert.equal(isRiskPending('READY', 'REVIEW', 40), false);
  assert.equal(isRiskPending('WORKING', 'NORMAL', 0), false);
  assert.equal(isRiskPending('COMPLETED', 'NORMAL', 0), false);
});
