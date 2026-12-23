import test from 'node:test';
import assert from 'node:assert/strict';
import { AttendanceStateUnknownError, commitAttendance } from './attendanceCommit';
import { buildPicFeedback } from '../../widgets/executor/picReviewIntegrity';
import type { WorkReport } from '../../entities/types';
import type { EvidencePayload } from './workReports';

// Synthetic evidence only, no network calls. Test the real attendance boundary independently
// of UI modal-state logic: controller reorder must not change the checked-out RPC contract.
const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR42mNgAAAAAgABSK+kcQAAAABJRU5ErkJggg==';
const privateNote = 'PRIVATE_QA_PIC_SENTINEL_R_S';
const feedback = buildPicFeedback(2, 'PIC QA', [], privateNote);
const evidence: EvidencePayload = {
  latitude: -6.123, longitude: 106.456, accuracy: 8,
  photoBlob: new Blob(['synthetic photo'], { type: 'image/png' }),
  capturedAt: '2026-12-15T01:00:00.000Z',
  technicianSignature: png, customerSignature: png, customerName: 'PIC QA', customerPhone: '+6281234567890',
  customerFeedback: feedback,
};
const working = {
  id: 'run-s-regression', status: 'WORKING', checkInAt: '2026-12-15T00:00:00.000Z',
  checkOutAt: null, photos: [{ id: 'p1', photoType: 'CHECK_IN' },
    ...(['BEFORE', null, null, null, null, 'AFTER'] as const).map((photoTag,i)=>({ id:'work-'+i,photoType:'PROGRESS',photoTag }))],
  customerFeedback: null,
} as unknown as WorkReport;
const completed = {
  ...working, status: 'FLAGGED', checkOutAt: '2026-12-15T01:00:00.000Z',
  technicianSignature: png, customerSignature: png,
  photos: [...working.photos, { id: 'p2', photoType: 'CHECK_OUT' }],
} as WorkReport;

type Args = Parameters<Parameters<typeof commitAttendance>[3]['rpc']>[0];
type Deps = Parameters<typeof commitAttendance>[3];
function setup(before = working, after = completed) {
  let reads = 0;
  const writes: Args[] = [];
  const deps: Deps = {
    fetchReport: async () => ++reads === 1 ? before : after,
    compress: async () => png,
    ensureActor: () => undefined,
    rpc: async (args) => { writes.push(args); return { data: before.id, error: null }; },
  };
  return { deps, writes };
}

test('RUN-S complete PIC handoff plus final photo enters one atomic checkout, tech response is redacted', async () => {
  const { deps, writes } = setup();
  const result = await commitAttendance(working.id, 'CHECK_OUT', evidence, deps);
  assert.equal(writes.length, 1);
  const rpc = writes[0];
  assert.equal(rpc.p_report_id, working.id);
  assert.equal(rpc.p_action, 'CHECK_OUT');
  assert.equal(rpc.p_evidence.customerFeedback, feedback);
  assert.equal(rpc.p_evidence.photoDataUrl, png);
  assert.equal(rpc.p_evidence.photoTag, 'AFTER');
  assert.equal(rpc.p_evidence.technicianSignature, png);
  assert.equal(rpc.p_evidence.customerSignature, png);
  assert.equal(result.status, 'FLAGGED');
  assert.equal(result.customerFeedback, null);
  assert.ok(!JSON.stringify(result).includes(privateNote));
  for (const key of ['capturedAt', 'status', 'riskScore', 'riskLevel', 'offlineReplay', 'checkOutValid']) {
    assert.equal(Object.hasOwn(rpc.p_evidence, key), false);
  }
});

test('RUN-S no final photo or unusable GPS means no checkout RPC, even after customer finishes', async () => {
  for (const invalid of [
    { ...evidence, photoBlob: new Blob([],{type:'image/png'}) },
    { ...evidence, photoBlob: new Blob(['not image'],{type:'text/plain'}) },
    { ...evidence, latitude: 0, longitude: 0 },
    { ...evidence, accuracy: -1 },
    { ...evidence, offlineReplay: true },
  ]) {
    const { deps, writes } = setup();
    await assert.rejects(commitAttendance(working.id, 'CHECK_OUT', invalid, deps));
    assert.equal(writes.length, 0);
  }
});

test('RUN-S completed checkout cannot be submitted again after camera reopen', async () => {
  const { deps, writes } = setup(completed, completed);
  await assert.rejects(commitAttendance(working.id, 'CHECK_OUT', evidence, deps), AttendanceStateUnknownError);
  assert.equal(writes.length, 0);
});

test('RUN-S checkout lost response uses authoritative state, never repeats or logs customer answer', async () => {
  const { deps, writes } = setup();
  deps.rpc = async (args) => {
    writes.push(args);
    throw new Error(`Connection lost: ${privateNote}`);
  };
  const logs: unknown[][] = [];
  const original = console.error;
  console.error = (...args) => { logs.push(args); };
  try {
    await assert.rejects(commitAttendance(working.id, 'CHECK_OUT', evidence, deps), error => {
      assert.ok(error instanceof AttendanceStateUnknownError);
      assert.match(error.message, /jangan kirim ulang/);
      assert.ok(!error.message.includes(privateNote));
      return true;
    });
    assert.equal(writes.length, 1);
    assert.ok(!JSON.stringify(logs).includes(privateNote));
  } finally {
    console.error = original;
  }
});

test('RUN-S stale technician actor between camera capture and RPC cannot submit another session', async () => {
  const { deps, writes } = setup();
  let switched = false;
  deps.compress = async () => { switched = true; return png; };
  deps.ensureActor = () => { if (switched) throw new Error('Sesi berubah'); };
  await assert.rejects(commitAttendance(working.id, 'CHECK_OUT', evidence, deps), /Sesi berubah/);
  assert.equal(writes.length, 0);
});

test('RUN-S signed handoff is scoped, read-only preparation; only matching final camera reaches RPC', async () => {
  const { prepareCheckout, buildCheckoutEvidence } = await import('../../widgets/executor/checkoutFlow');
  const review = {
    customerName: 'PIC QA', customerPhone: '+6281234567890', customerFeedback: feedback, customerSignature: png,
  };
  const prefill = {
    customerName: 'PIC QA', customerRole: 'PIC', customerPhone: '+6281234567890', technicianSignature: png,
    monitoringNotes: 'Catatan teknisi sintetis',
  };
  const identity = 'company-A:technician-A';
  const pending = prepareCheckout({ identity, reportId: working.id, prefill, review });
  const finalCamera: EvidencePayload = {
    latitude: evidence.latitude, longitude: evidence.longitude, accuracy: 8,
    photoBlob: evidence.photoBlob, capturedAt: evidence.capturedAt,
  };
  const { deps, writes } = setup();
  assert.equal(writes.length, 0); // preparing review never invokes the DB boundary
  assert.throws(() => buildCheckoutEvidence(null, identity, working.id, finalCamera));
  assert.throws(() => buildCheckoutEvidence(pending, 'company-A:technician-B', working.id, finalCamera));
  assert.throws(() => buildCheckoutEvidence(pending, identity, 'other-report', finalCamera));
  assert.equal(writes.length, 0);
  // Mutation of the original form object after handoff doesn't rewrite its private payload.
  review.customerFeedback = 'changed';
  prefill.monitoringNotes = 'changed';
  const proof = buildCheckoutEvidence(pending, identity, working.id, finalCamera);
  assert.equal(proof.customerFeedback, feedback);
  assert.equal(proof.notes, 'Catatan teknisi sintetis');
  await commitAttendance(working.id, 'CHECK_OUT', proof, deps);
  assert.equal(writes.length, 1);
  assert.equal(writes[0].p_evidence.customerFeedback, feedback);
  assert.equal(writes[0].p_evidence.notes, 'Catatan teknisi sintetis');
});
