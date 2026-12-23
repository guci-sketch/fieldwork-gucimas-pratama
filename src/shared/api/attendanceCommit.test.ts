import test from 'node:test';
import assert from 'node:assert/strict';
import { commitAttendance, isEvidenceImage } from './attendanceCommit';
import type { EvidencePayload } from './workReports';
import type { WorkReport } from '@/entities/types';

const photo = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR42mNgAAAAAgABSK+kcQAAAABJRU5ErkJggg==';
const evidence: EvidencePayload = { latitude: 0, longitude: 106, accuracy: 6,
  photoBlob: new Blob(['a'], { type: 'image/png' }), capturedAt: '1990-01-01' };
const ready = { id: 'task', status: 'READY', photos: [], checkInAt: null } as unknown as WorkReport;
const working = { ...ready, status: 'WORKING', checkInAt: '2026-12-14',
  photos: [{ photoType: 'CHECK_IN', id: 'ci' }] } as WorkReport;
const workingWithSix = { ...working, photos: [...working.photos,
  ...(['BEFORE', null, null, null, null, 'AFTER'] as const).map((photoTag, i) => ({
    id: 'progress-' + i, photoType: 'PROGRESS', photoTag,
  }))] } as WorkReport;
const completed = { ...workingWithSix, status: 'FLAGGED', checkOutAt: '2026-12-14', customerSignature: photo, technicianSignature: photo,
  photos: [...workingWithSix.photos, { photoType: 'CHECK_OUT', id: 'co' }] } as WorkReport;

function harness(before: WorkReport, after: WorkReport, receipt: { data: unknown; error: { message: string } | null } = { data: 'task', error: null }) {
  let reads = 0;
  const writes: any[] = [];
  const deps = {
    fetchReport: async () => ++reads === 1 ? before : after,
    compress: async () => photo,
    ensureActor: () => undefined,
    rpc: async (args: any) => { writes.push(args); return receipt; },
  };
  return { deps, writes };
}

test('check-in calls one RPC, omits device time and accepts server provisional/outside result', async () => {
  const provisional = { ...working, checkInValid: false, riskEvents: [{ eventType: 'PROVISIONAL_PIN' }] } as WorkReport;
  const { deps, writes } = harness(ready, provisional);
  assert.equal((await commitAttendance('task', 'CHECK_IN', evidence, deps)).checkInValid, false);
  assert.equal(writes.length, 1);
  assert.equal(writes[0].p_action, 'CHECK_IN');
  assert.equal(writes[0].p_report_id, 'task');
  assert.equal(writes[0].p_evidence.photoDataUrl, photo);
  assert.equal(writes[0].p_evidence.latitude, 0);
  assert.ok(!('capturedAt' in writes[0].p_evidence));
  assert.ok(!('status' in writes[0].p_evidence));
});

test('replay, invalid GPS/photo, wrong selected report, inactive state block every RPC', async () => {
  const samples: Array<[WorkReport, EvidencePayload]> = [
    [ready, { ...evidence, offlineReplay: true }],
    [ready, { ...evidence, accuracy: 0 }],
    [ready, { ...evidence, photoBlob: new Blob([], { type: 'image/png' }) }],
    [{ ...ready, id: 'other' }, evidence],
    [{ ...ready, status: 'DRAFT' }, evidence],
    [working, evidence],
  ];
  for (const [before, proof] of samples) {
    const { deps, writes } = harness(before, working);
    await assert.rejects(commitAttendance('task', 'CHECK_IN', proof, deps));
    assert.equal(writes.length, 0);
  }
});

test('checkout requires dual signatures and confirms only matching receipt and persisted photo', async () => {
  for (const proof of [evidence, { ...evidence, customerSignature: photo }]) {
    const { deps, writes } = harness(workingWithSix, completed);
    await assert.rejects(commitAttendance('task', 'CHECK_OUT', proof, deps), /Tanda tangan/);
    assert.equal(writes.length, 0);
  }
  const { deps, writes } = harness(workingWithSix, completed);
  const result = await commitAttendance('task', 'CHECK_OUT', { ...evidence, customerSignature: photo, technicianSignature: photo, customerName: "PIC Uji", customerPhone: "+6281234567890", customerFeedback: "[STRICT_BLIND_PIC_REVIEW] [Rating: 5/5]" }, deps);
  assert.equal(result.status, 'FLAGGED');
  assert.equal(writes[0].p_evidence.technicianSignature, photo);
});

test('ambiguous response never claims new success and never retries the write', async () => {
  const { deps, writes } = harness(ready, working, { data: null, error: { message: 'Connection lost' } });
  await assert.rejects(commitAttendance('task', 'CHECK_IN', evidence, deps), /sudah tercatat.*jangan kirim ulang/);
  assert.equal(writes.length, 1);
  const absent = harness(ready, ready, { data: null, error: { message: 'Connection lost' } });
  await assert.rejects(commitAttendance('task', 'CHECK_IN', evidence, absent.deps), /belum terkonfirmasi/);
  assert.equal(absent.writes.length, 1);
  const mismatch = harness(ready, ready, { data: 'other', error: null });
  await assert.rejects(commitAttendance('task', 'CHECK_IN', evidence, mismatch.deps), /belum terkonfirmasi/);
});

test('valid receipt without persisted evidence is not success; actor change during compression aborts', async () => {
  const noPhoto = harness(ready, { ...working, photos: [] });
  await assert.rejects(commitAttendance('task', 'CHECK_IN', evidence, noPhoto.deps), /jangan kirim ulang/);
  const actor = harness(ready, working);
  let switched = false;
  actor.deps.compress = async () => { switched = true; return photo; };
  actor.deps.ensureActor = () => { if (switched) throw new Error('actor changed'); };
  await assert.rejects(commitAttendance('task', 'CHECK_IN', evidence, actor.deps), /actor changed/);
  assert.equal(actor.writes.length, 0);
});

test('data URLs exclude active content and malformed/oversized encoding', () => {
  assert.ok(isEvidenceImage(photo));
  assert.equal(isEvidenceImage('data:image/svg+xml;base64,YQ=='), false);
  assert.equal(isEvidenceImage('data:image/png;base64,'), false);
  assert.equal(isEvidenceImage(photo, photo.length - 1), false);
});

test('checkout without actual PIC name/rating cannot send attendance RPC',async()=>{
 for(const feedback of ['', 'ordinary note', '[STRICT_BLIND_PIC_REVIEW] [Rating: 6/5]']){
  const {deps,writes}=harness(workingWithSix,completed);
  await assert.rejects(commitAttendance('task','CHECK_OUT',{...evidence, customerSignature:photo,technicianSignature:photo,customerName:'PIC QA',customerFeedback:feedback},deps),/penilaian/);
  assert.equal(writes.length,0);
 }
 const {deps,writes}=harness(workingWithSix,completed);
 await assert.rejects(commitAttendance('task','CHECK_OUT',{...evidence,customerSignature:photo,technicianSignature:photo,customerName:' ',customerFeedback:'[STRICT_BLIND_PIC_REVIEW] [Rating: 5/5]'},deps),/Nama PIC/);
 assert.equal(writes.length,0);
});

test('RUN-X checkout requires unambiguous PIC phone before compression or database RPC', async () => {
  for (const customerPhone of [undefined,'','0812','invalid']) {
    const {deps,writes}=harness(workingWithSix,completed);
    await assert.rejects(commitAttendance('task','CHECK_OUT',{...evidence,customerSignature:photo,technicianSignature:photo,customerName:'PIC QA',customerPhone,customerFeedback:'[STRICT_BLIND_PIC_REVIEW] [Rating: 5/5]'},deps),/WhatsApp PIC/);
    assert.equal(writes.length,0);
  }
  const {deps,writes}=harness(workingWithSix,completed);
  await commitAttendance('task','CHECK_OUT',{...evidence,customerSignature:photo,technicianSignature:photo,customerName:'PIC QA',customerPhone:'081234567890',customerFeedback:'[STRICT_BLIND_PIC_REVIEW] [Rating: 5/5]'},deps);
  assert.equal(writes[0].p_evidence.customerPhone,'+6281234567890');
});

test('RUN-AF checkout requires exactly six persisted work photos; attendance does not count', async () => {
  const proof = {...evidence, customerSignature:photo, technicianSignature:photo,
    customerName:'PIC QA', customerPhone:'081234567890',
    customerFeedback:'[STRICT_BLIND_PIC_REVIEW] [Rating: 5/5]'};
  const invalid = [
    working.photos,
    [...workingWithSix.photos.slice(0,-1), {id:'co',photoType:'CHECK_OUT',photoTag:'AFTER'}],
    [...workingWithSix.photos, {...workingWithSix.photos[2],id:'extra'}],
    workingWithSix.photos.map((p,i)=>i===6 ? {...p,photoTag:'BEFORE'} : p),
    workingWithSix.photos.map((p,i)=>i===3 ? {...p,id:workingWithSix.photos[2].id} : p),
  ];
  for (const photos of invalid) {
    const h=harness({...workingWithSix,photos} as WorkReport,completed);
    h.deps.compress=async()=>{throw new Error('compression must not start')};
    await assert.rejects(commitAttendance('task','CHECK_OUT',proof,h.deps),/Lengkapi 6 foto pekerjaan/);
    assert.equal(h.writes.length,0);
  }
  const old={...completed,photos:completed.photos.filter(p=>p.photoType!=='PROGRESS')};
  const h=harness(old,old);
  await assert.rejects(commitAttendance('task','CHECK_OUT',proof,h.deps),/sudah tercatat/);
  assert.equal(h.writes.length,0);
});
