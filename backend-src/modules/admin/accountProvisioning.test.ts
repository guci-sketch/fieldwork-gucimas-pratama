import test from 'node:test';
import assert from 'node:assert/strict';
import { provisionAccount, readAccountContext, type AccountProvider } from './accountProvisioning.js';
import { HttpError } from '../../utils/asyncHandler.js';

const payload = {email:'TEST@EXAMPLE.COM',name:'Test Technician',role:'TEKNISI_LAPANGAN',password:'InitialPwd!123'};
const profile = {id:'new-uid',email:'test@example.com',name:'Test Technician',role:'TEKNISI_LAPANGAN',phone:null,nip:null,is_active:true,created_at:'2026-12-14'};
const ctx = {company_id:'company-a'};
const status = (n:number) => (err:unknown) => err instanceof HttpError && err.status === n;
function fixture(overrides:Partial<AccountProvider> = {}) {
  const calls:string[]=[];
  const provider:AccountProvider = {
    context:async(actor,company)=>{calls.push('context:'+actor+':'+company);return {data:ctx,error:null};},
    createAuth:async input=>{calls.push('create-auth');assert.equal(input.email,'test@example.com');return {data:{id:'new-uid'},error:null};},
    createProfile:async (actor,company,uid)=>{calls.push('create-profile');assert.equal(actor,'admin');assert.equal(company,'company-a');assert.equal(uid,'new-uid');return {data:profile,error:null};},
    lookupProfile:async ()=>{calls.push('lookup');return {data:null,error:null};},
    deleteAuth:async uid=>{calls.push('delete:'+uid);return {error:null};},
    ...overrides,
  };
  return {provider,calls};
}
test('admin can create confirmed profile without quota; normalized email and tenant come from server',async()=>{
 const {provider,calls}=fixture();
 assert.deepEqual(await provisionAccount(provider,'admin',null,payload),profile);
 assert.deepEqual(calls,['context:admin:null','create-auth','create-profile']);
});
test('invalid roles and injected company/uid denied before Auth calls',async()=>{
 const {provider,calls}=fixture();
 for(const bad of [{...payload, role:'MASTER_SUPER_ADMIN'},{...payload,role:'INVENTORY'},{...payload,companyId:'other'},{...payload,uid:'victim'},{...payload,password:'short'}]) {
   await assert.rejects(provisionAccount(provider,'admin',null,bad),status(400));
 }
 assert.deepEqual(calls,[]);
});
test('technician / cross-tenant rejected by context gate before Auth creation',async()=>{
 const {provider,calls}=fixture({context:async()=>({data:null,error:{code:'42501'}})});
 await assert.rejects(provisionAccount(provider,'tech','company-b',payload),status(403));
 assert.deepEqual(calls,[]);
});
test('no account cap even if old context includes used=15 or used=100', async()=>{
 for(const used of [15,100]) {
  const {provider}=fixture({context:async()=>({data:{...ctx,used,limit:15},error:null})});
  assert.deepEqual(await provisionAccount(provider,'admin',null,payload),profile);
 }
});
test('migration absent → fails closed before Auth call',async()=>{
 const {provider,calls}=fixture({context:async()=>({data:null,error:{code:'PGRST202'}})});
 await assert.rejects(provisionAccount(provider,'admin',null,payload),status(503));
 assert.deepEqual(calls,[]);
});
test('duplicate Auth email → conflict and no existing account attachment or deletion',async()=>{
 const {provider,calls}=fixture({createAuth:async()=>({data:null,error:{code:'email_exists'}})});
 await assert.rejects(provisionAccount(provider,'admin',null,payload),status(409));
 assert.deepEqual(calls,['context:admin:null']);
});
test('race: expired or consumed invite during registration → compensates exact new uid',async()=>{
 const {provider,calls}=fixture({createProfile:async()=>({data:null,error:{code:'22023',message:'FIELDWORK_INVITE_INVALID'}})});
 await assert.rejects(provisionAccount(provider,'admin',null,payload),status(400));
 assert.deepEqual(calls,['context:admin:null','create-auth','lookup','delete:new-uid']);
});
test('invalid invite is rejected before Auth creation', async()=>{
 const {provider,calls}=fixture({context:async()=>({data:null,error:{code:'22023',message:'FIELDWORK_INVITE_INVALID'}})});
 await assert.rejects(provisionAccount(provider,'invite',null,payload),status(400));
 assert.deepEqual(calls,[]);
});
test('invite role cannot be changed between validation and creation', async()=>{
 const {provider,calls}=fixture({context:async()=>({data:{...ctx,role:'ADMIN'},error:null})});
 await assert.rejects(provisionAccount(provider,'invite',null,payload),status(400));
 assert.deepEqual(calls,[]);
});
test('duplicate NIP → rollback exact new Auth uid',async()=>{
 const {provider,calls}=fixture({createProfile:async()=>({data:null,error:{code:'23505'}})});
 await assert.rejects(provisionAccount(provider,'admin',null,payload),status(409));
 assert.ok(calls.includes('delete:new-uid'));
});
test('unknown network outcome → never deletes potentially committed profile',async()=>{
 const {provider,calls}=fixture({createProfile:async()=>{throw Error('timeout');}});
 await assert.rejects(provisionAccount(provider,'admin',null,payload),status(503));
 assert.deepEqual(calls,['context:admin:null','create-auth']);
});
test('cleanup failure is reported as unresolved, never false success',async()=>{
 const {provider}=fixture({createProfile:async()=>({data:null,error:{code:'23505'}}),deleteAuth:async()=>({error:{code:'500'}})});
 await assert.rejects(provisionAccount(provider,'admin',null,payload),status(503));
});
test('existing committed profile protected even after reported DB error',async()=>{
 const {provider,calls}=fixture({createProfile:async()=>({data:null,error:{code:'23505'}}),lookupProfile:async()=>({data:{id:'new-uid',company_id:'company-a',email:profile.email,role:profile.role},error:null})});
 await assert.rejects(provisionAccount(provider,'admin',null,payload),status(503));
 assert.ok(!calls.includes('delete:new-uid'));
});
test('missing tenant context fails closed',async()=>{
 const {provider}=fixture({context:async()=>({data:{company_id:''},error:null})});
 await assert.rejects(readAccountContext(provider,'admin',null),status(503));
});
test('tenant change during invite provisioning rejected before Auth creation',async()=>{
 const {provider,calls}=fixture();
 await assert.rejects(provisionAccount(provider,'admin','company-b',payload),status(403));
 assert.deepEqual(calls,['context:admin:company-b']);
});
test('invalid role or unknown field value never reflected in account error',async()=>{
 const {provider}=fixture();
 for(const bad of [{...payload,role:'SENSITIVE_FIXTURE_MARKER'},{...payload,SENSITIVE_FIXTURE_MARKER:1}]){
   await assert.rejects(provisionAccount(provider,'admin',null,bad),
     e=>e instanceof HttpError && e.status===400 && !e.message.includes('SENSITIVE_FIXTURE_MARKER'));
 }
});
test('mismatched profile result is uncertain, not success or compensating delete',async()=>{
 const {provider,calls}=fixture({createProfile:async()=>({data:{...profile,email:'different@example.invalid'},error:null})});
 await assert.rejects(provisionAccount(provider,'admin',null,payload),status(503));
 assert.ok(!calls.includes('delete:new-uid'));
});
