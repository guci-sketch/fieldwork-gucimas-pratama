import assert from 'node:assert/strict';
import test from 'node:test';
import { archivedIdFilter, withoutArchivedIds } from './qaArchiveVisibility';

const A='00000000-0000-4000-8000-000000000001';
const B='00000000-0000-4000-8000-000000000002';
test('empty overlay does not alter existing query; valid ids are deduplicated', () => {
  assert.equal(archivedIdFilter([]),null);
  assert.equal(archivedIdFilter([A,B,A]),`(${A},${B})`);
  const calls: unknown[][]=[];
  const q={not(...args: string[]){calls.push(args);return this;}};
  assert.equal(withoutArchivedIds(q,[]),q);
  assert.deepEqual(calls,[]);
  assert.equal(withoutArchivedIds(q,[A,B]),q);
  assert.deepEqual(calls,[['id','in',`(${A},${B})`]]);
});
test('malformed or oversized archive visibility cannot alter query syntax', () => {
  for(const input of [['a,b'],[')'],['00000000-0000-4000-8000-000000000001),or('],Array(101).fill(A)]) {
    assert.throws(()=>archivedIdFilter(input),/tidak valid/);
  }
});
