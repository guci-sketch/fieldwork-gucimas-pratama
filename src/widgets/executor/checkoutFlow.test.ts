import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { buildCheckoutEvidence, matchesPendingCheckout, prepareCheckout, type PendingCheckout } from './checkoutFlow';
const signature = 'data:image/png;base64,' + 'A'.repeat(44);
const feedback = '[STRICT_BLIND_PIC_REVIEW] [Rating: 3/5]';
const pending: PendingCheckout = {
  identity: 'company:technician',
  reportId: 'work-report',
  prefill: { customerName: 'QA PIC', customerRole: 'PIC', customerPhone: '', technicianSignature: signature, monitoringNotes: 'QA monitoring' },
  review: { customerName: 'QA PIC', customerPhone: '', customerSignature: signature, customerFeedback: feedback },
};
const evidence = { latitude: -6.1, longitude: 106.1, accuracy: 10, photoBlob: new Blob(['synthetic-test-only'], {type:'image/jpeg'}), capturedAt: '2026-12-15T00:00:00Z' };

test('checkout capture cannot proceed before a complete signed PIC handoff', () => {
  assert.throws(() => buildCheckoutEvidence(null, pending.identity, pending.reportId, evidence), /pengesahan/);
  for (const review of [
    { ...pending.review, customerName: '' },
    { ...pending.review, customerFeedback: 'unrated' },
    { ...pending.review, customerSignature: '' },
  ]) assert.throws(() => prepareCheckout({...pending, review}), /pengesahan/);
  assert.throws(() => prepareCheckout({...pending, prefill: {...pending.prefill, technicianSignature: ''}}), /pengesahan/);
});

test('pending checkout is scoped to identity and exact task', () => {
  const prepared = prepareCheckout(pending);
  assert.ok(matchesPendingCheckout(prepared, pending.identity, pending.reportId));
  assert.throws(() => buildCheckoutEvidence(prepared, 'other-company:technician', pending.reportId, evidence), /pengesahan/);
  assert.throws(() => buildCheckoutEvidence(prepared, pending.identity, 'other-report', evidence), /pengesahan/);
});

test('camera cancellation permits the same signed handoff to use fresh evidence only; explicit return clears pending', () => {
  const prepared = prepareCheckout(pending);
  const newerEvidence = { ...evidence, capturedAt: '2026-12-15T01:00:00Z', latitude: -6.2 };
  const payload = buildCheckoutEvidence(prepared, pending.identity, pending.reportId, newerEvidence);
  assert.equal(payload.capturedAt, newerEvidence.capturedAt);
  assert.equal(payload.latitude, newerEvidence.latitude);
  assert.equal(payload.technicianSignature, signature);
  assert.equal(payload.customerSignature, signature);
  assert.equal(payload.customerFeedback, feedback);
  assert.equal(payload.notes, 'QA monitoring');
  assert.throws(() => buildCheckoutEvidence(null, pending.identity, pending.reportId, newerEvidence), /pengesahan/);
});
