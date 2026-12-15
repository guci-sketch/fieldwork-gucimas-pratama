import test from 'node:test';
import assert from 'node:assert/strict';
import { loadScopedPicFeedback } from './picFeedbackAccess';
const feedback = '[STRICT_BLIND_PIC_REVIEW] [Rating: 3/5]';
test('only Admin, Owner, Master detail calls feedback RPC; other roles never request it', async () => {
  let calls=0;
  const deps={ensureActor:()=>{},read:async()=>{calls++;return {data:feedback,error:null}}};
  for(const role of ['TEKNISI_LAPANGAN','MARKETING','INVENTORY','PIC','']) {
    assert.equal(await loadScopedPicFeedback(role,deps),null);
  }
  assert.equal(calls,0);
  for(const role of ['ADMIN','SUPERADMIN','MASTER_SUPER_ADMIN']) assert.equal(await loadScopedPicFeedback(role,deps),feedback);
  assert.equal(calls,3);
});
test('authoritative null allowed, denied or malformed response fails closed without legacy fallback',async()=>{
  const ensureActor=()=>{};
  assert.equal(await loadScopedPicFeedback('ADMIN',{ensureActor,read:async()=>({data:null,error:null})}),null);
  await assert.rejects(loadScopedPicFeedback('ADMIN',{ensureActor,read:async()=>({data:null,error:new Error('denied')})}),/denied/);
  await assert.rejects(loadScopedPicFeedback('ADMIN',{ensureActor,read:async()=>({data:{feedback},error:null})}),/Invalid/);
});
test('session change before or during authorized lookup prevents disclosure',async()=>{
  let changed=false;
  let calls=0;
  const ensureActor=()=>{if(changed)throw new Error('session changed')};
  await assert.rejects(loadScopedPicFeedback('ADMIN',{ensureActor,read:async()=>{calls++;changed=true;return {data:feedback,error:null}}}),/session changed/);
  await assert.rejects(loadScopedPicFeedback('TEKNISI_LAPANGAN',{ensureActor,read:async()=>{calls++;return {data:feedback,error:null}}}),/session changed/);
  assert.equal(calls,1);
});
