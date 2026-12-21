import test from 'node:test';
import assert from 'node:assert/strict';
import { locationSchema } from './locationRoutes.js';

test('AB location payload accepts real-range point, rejects zero point, invalid bounds, accuracy and injected actor', () => {
  assert.ok(locationSchema.safeParse({latitude: -6,longitude:106,accuracy:10}).success);
  for (const payload of [
    {latitude:0,longitude:0,accuracy:10},
    {latitude:-91,longitude:106,accuracy:10},
    {latitude:-6,longitude:181,accuracy:10},
    {latitude:-6,longitude:106,accuracy:0},
    {latitude:-6,longitude:106,accuracy:Infinity},
    {latitude:-6,longitude:106,accuracy:10,userId:'not-allowed'},
  ]) assert.equal(locationSchema.safeParse(payload).success, false);
});
