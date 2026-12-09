import test from 'node:test';
import assert from 'node:assert/strict';
import { locationNeedsReview, reviewRequired } from './locationReview';

test('either outside-radius event requires review even if the other is inside', () => {
  assert.equal(locationNeedsReview(false, true), true);
  assert.equal(locationNeedsReview(true, false), true);
  assert.equal(locationNeedsReview(false, false), true);
  assert.equal(locationNeedsReview(true, true), false);
});

test('one out-of-radius event forces review even if ordinary risk is below threshold', () => {
  assert.equal(reviewRequired(false, false, true), true);
  assert.equal(reviewRequired(false, true, false), true);
  assert.equal(reviewRequired(true, true, true), true);
  assert.equal(reviewRequired(false, true, true), false);
});
