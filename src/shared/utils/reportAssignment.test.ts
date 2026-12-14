import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveNewReportExecutor, resolveReconciledExecutor } from './reportAssignment';
test('admin creator is not automatically assigned', () => {
  assert.equal(resolveNewReportExecutor(undefined, {uid:'admin',role:'ADMIN'}),null);
  assert.equal(resolveNewReportExecutor('tech',{uid:'admin',role:'ADMIN'}),'tech');
});
test('technician-created own task keeps owner', () => {
  assert.equal(resolveNewReportExecutor(undefined,{uid:'tech',role:'TEKNISI_LAPANGAN'}),'tech');
});
test('reconciliation never defaults administrator or inactive account as executor', () => {
  const active = new Set(['tech']);
  assert.equal(resolveReconciledExecutor('admin',active),null);
  assert.equal(resolveReconciledExecutor(null,active),null);
  assert.equal(resolveReconciledExecutor('inactive',active),null);
  assert.equal(resolveReconciledExecutor('tech',active),'tech');
});
