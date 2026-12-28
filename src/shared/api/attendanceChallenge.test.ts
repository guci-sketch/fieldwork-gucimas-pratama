import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { hashAttendancePayload, isMissingAttendanceChallenge, prepareAttendancePayload, AttendanceChallengeUnavailableError, type AttendanceChallengeRpc } from './attendanceChallenge';

const challengeId = '031dd675-ef07-47ee-baef-02562ee1e5c1';
const payload = { latitude: -6.2, longitude: 106.8, accuracy: 12, notes: 'Fixture QA, tanda ✓; 中文; 😀', signature: 'synthetic' };

test('hash exactly serialized UTF-8 payload; matches Node independent digest', async () => {
  const serialized = JSON.stringify(payload);
  const expected = createHash('sha256').update(serialized, 'utf8').digest('hex');
  assert.match(await hashAttendancePayload(serialized), /^[a-f0-9]{64}$/);
  assert.equal(await hashAttendancePayload(serialized), expected);
  assert.notEqual(await hashAttendancePayload(serialized + ' '), expected);
  assert.equal(await hashAttendancePayload('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});

test('both enabled modes bind report, action and exact immutable payload in a strict envelope', async () => {
  for (const mode of ['OBSERVE', 'REVIEW']) {
    const input = {...payload};
    let calls = 0;
    const serialized = JSON.stringify(input);
    const rpc: AttendanceChallengeRpc = async (args) => {
      calls++;
      assert.equal(args.p_report_id, 'fixture-report');
      assert.equal(args.p_action, 'CHECK_OUT');
      assert.equal(args.p_payload_sha256, await hashAttendancePayload(serialized));
      input.latitude = -7; input.notes = 'changed'; // simulated mutation during await
      return { data: { mode, challengeId }, error: null };
    };
    const envelope = await prepareAttendancePayload('fixture-report', 'CHECK_OUT', input, rpc);
    assert.equal(calls, 1);
    assert.deepEqual(envelope, { ahChallengeId: challengeId, ahPayload: serialized });
  }
});

test('OFF, absent dependency or specifically undefined RPC preserves compatible evidence', async () => {
  const expected = {...payload};
  assert.deepEqual(await prepareAttendancePayload('fixture-report', 'CHECK_IN', payload), expected);
  const fixtures = [
    { data: { mode: 'OFF' }, error: null },
    { data: { mode: 'OFF', challengeId: null }, error: null },
    { data: null, error: { code: 'PGRST202', message: 'Could not find the function public.fieldwork_ah_issue_challenge(p_action, p_payload_sha256, p_report_id) in the schema cache' } },
    { data: null, error: { code: '42883', message: 'function public.fieldwork_ah_issue_challenge(uuid,text,text) does not exist' } },
  ];
  for (const receipt of fixtures) {
    const caller = {...expected};
    assert.deepEqual(await prepareAttendancePayload('fixture-report', 'CHECK_IN', caller, async () => {
      caller.latitude = 1; return receipt;
    }), expected);
  }
});

test('unknown/malformed policy, bad UUID and all non-missing errors are fail-safe and sanitized', async () => {
  const sensitive = 'DONT_LEAK_SYNTHETIC_PAYLOAD';
  const bad = [
    { data: null, error: null },
    { data: 'OFF', error: null },
    { data: [{ mode: 'OFF' }], error: null },
    { data: { mode: 'OFF', challengeId }, error: null },
    { data: { mode: 'SOMETHING_NEW', challengeId }, error: null },
    { data: { mode: 'REVIEW' }, error: null },
    { data: { mode: 'OBSERVE', challengeId: 'bad-id' }, error: null },
    { data: null, error: { code: '42501', message: sensitive } },
    { data: null, error: { code: 'PGRST202', message: sensitive } },
    { data: null, error: { code: '42883', message: 'function public.other_function(uuid) does not exist' } },
    { data: null, error: { code: 'P0001', message: sensitive } },
  ];
  for (const receipt of bad) {
    await assert.rejects(prepareAttendancePayload('fixture-report','CHECK_OUT',payload,async()=>receipt), error =>
      error instanceof AttendanceChallengeUnavailableError && !error.message.includes(sensitive));
  }
  await assert.rejects(prepareAttendancePayload('fixture-report','CHECK_IN',payload,async()=>{throw new Error(sensitive);}), error =>
    error instanceof AttendanceChallengeUnavailableError && !error.message.includes(sensitive));
  assert.equal(isMissingAttendanceChallenge({code:'42883',message:'function public.some_helper() does not exist'}),false);
});

test('session guard runs after hashing and after challenge; stale actor aborts', async () => {
  let actorChanged = false;
  const checkActor = () => {if(actorChanged) throw Error('active actor changed');};
  const forbidden: AttendanceChallengeRpc = async () => { throw Error('must not issue challenge'); };
  const pending = prepareAttendancePayload('fixture-report','CHECK_IN',payload,forbidden,checkActor);
  actorChanged = true;
  await assert.rejects(pending,/active actor changed/);
  actorChanged = false;
  await assert.rejects(prepareAttendancePayload('fixture-report','CHECK_OUT',payload,async () => {
    actorChanged = true;
    return {data:{mode:'REVIEW',challengeId},error:null};
  },checkActor),/active actor changed/);
});
