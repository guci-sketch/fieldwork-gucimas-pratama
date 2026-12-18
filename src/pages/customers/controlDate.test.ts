import test from 'node:test';
import assert from 'node:assert/strict';
import { parseControlDate, todayInJakarta } from './controlDate';

test('a control date must be a real, complete calendar date', () => {
  for (const input of ['', '2026-02-29', '2026-13-01', '2026-1-01', '0000-01-01', 'not-a-date']) {
    assert.equal(parseControlDate(input), null, input);
  }
  assert.equal(parseControlDate('2024-02-29')?.toISOString(), '2024-02-29T00:00:00.000Z');
  assert.equal(parseControlDate('2026-12-11')?.toISOString(), '2026-12-11T00:00:00.000Z');
});

test('the default control date follows the Jakarta day across UTC midnight', () => {
  assert.equal(todayInJakarta(new Date('2026-12-10T16:59:59Z')), '2026-12-10');
  assert.equal(todayInJakarta(new Date('2026-12-10T17:00:00Z')), '2026-12-11');
});
