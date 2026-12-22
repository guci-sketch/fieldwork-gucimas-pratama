import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { buildCheckoutEvidence, matchesPendingCheckout, prepareCheckout, isCheckoutPrepared, sameCheckoutContent, CHECKOUT_STAGE, type PendingCheckout } from './checkoutFlow';
const signature = 'data:image/png;base64,' + 'A'.repeat(44);
const feedback = '[STRICT_BLIND_PIC_REVIEW] [Rating: 3/5]';
const pending: PendingCheckout = {
  identity: 'company:technician',
  reportId: 'work-report',
  prefill: { customerName: 'QA PIC', customerRole: 'PIC', customerPhone: '+6281234567890', technicianSignature: signature, monitoringNotes: 'QA monitoring' },
  review: { customerName: 'QA PIC', customerPhone: '+6281234567890', customerSignature: signature, customerFeedback: feedback },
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

test('camera cancellation permits same signed handoff to use fresh evidence only; explicit edit clears pending', () => {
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

test('PIC confirmation closes modal; explicit final button opens; dismissal preserves signed state', () => {
  const prepared = prepareCheckout(pending);
  assert.equal(CHECKOUT_STAGE.afterPicConfirmed, 'SIGNED');
  assert.equal(CHECKOUT_STAGE.afterDocumentationRequested, 'CHECKOUT');
  assert.equal(CHECKOUT_STAGE.afterDocumentationDismissed, 'SIGNED');
  assert.equal(isCheckoutPrepared(prepared, pending.identity, pending.reportId,'WORKING','PIC',false),false);
  assert.equal(isCheckoutPrepared(prepared, pending.identity, pending.reportId,'WORKING',CHECKOUT_STAGE.afterPicConfirmed,false),true);
  assert.equal(isCheckoutPrepared(prepared, pending.identity, pending.reportId,'WORKING',CHECKOUT_STAGE.afterDocumentationDismissed,false),true);
  assert.equal(isCheckoutPrepared(null, pending.identity, pending.reportId,'WORKING','SIGNED',false),false);
  assert.equal(isCheckoutPrepared(prepared, 'other', pending.reportId,'WORKING','SIGNED',false),false);
  assert.equal(isCheckoutPrepared(prepared, pending.identity, 'other','WORKING','SIGNED',false),false);
  assert.equal(isCheckoutPrepared(prepared, pending.identity, pending.reportId,'COMPLETED','SIGNED',false),false);
  assert.equal(isCheckoutPrepared(prepared, pending.identity, pending.reportId,'WORKING','SIGNED',true),false);
});

test('mandatory PIC phone is checked and bound to signed checkout',()=>{
  assert.throws(()=>prepareCheckout({...pending,review:{...pending.review,customerPhone:''}}),/WhatsApp PIC/);
  const prepared=prepareCheckout({...pending,review:{...pending.review,customerPhone:'081234567890'}});
  assert.equal(prepared.review.customerPhone,'+6281234567890');
  assert.equal(buildCheckoutEvidence(prepared,pending.identity,pending.reportId,evidence).customerPhone,'+6281234567890');
});

test('advisory stale-sign guard rejects changed treatment, notes, teammate or evidence before checkout', () => {
  const report = {
    id:'task-1', status:'WORKING', projectId:'project-1', updatedAt:'2026-12-22T01:00:00Z',
    notes:'QA', treatmentRecord:{chemicalName:'Test', dosage:'10'}, teamMembers:[{id:'one',name:'QA'}],
    photos:[{id:'photo-1',photoType:'PROGRESS',url:'a',metadata:{caption:'QA'}}],
  } as unknown as import('@/entities/types').WorkReport;
  assert.equal(sameCheckoutContent(report,{...report, photos:[{...report.photos[0],url:'b'}]}),true);
  assert.equal(sameCheckoutContent(report,{...report, notes:'changed'}),false);
  assert.equal(sameCheckoutContent(report,{...report,treatmentRecord:{...report.treatmentRecord!,dosage:'20'}}),false);
  assert.equal(sameCheckoutContent(report,{...report,teamMembers:[{id:'two',name:'QA2'}]}),false);
  assert.equal(sameCheckoutContent(report,{...report,photos:[]}),false);
  assert.equal(sameCheckoutContent(report,{...report,status:'FLAGGED'}),false);
});
