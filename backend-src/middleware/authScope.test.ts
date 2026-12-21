import test from 'node:test';
import assert from 'node:assert/strict';
import type {Request,Response,NextFunction} from 'express';
import {createAuthMiddleware} from './auth.js';
import {HttpError} from '../utils/asyncHandler.js';
import type {UserRole} from '../types.js';

const id='11111111-1111-4111-8111-111111111111';
const company='22222222-2222-4222-8222-222222222222';
const good={id,company_id:company,name:'Fixture',email:'qa@example.invalid',role:'ADMIN' as UserRole,is_active:true,confirmed:true,company_status:'ACTIVE'};
async function evaluate(profile:typeof good|undefined,header='Bearer fake',subject=id){
  const req={headers:{authorization:header}} as Request;
  let verified=0,loaded=0;
  const fn=createAuthMiddleware(async()=>{verified++;return {sub:subject};},async()=>{loaded++;return profile;});
  const error=await new Promise<unknown>(resolve=>fn(req,{} as Response,((error?:unknown)=>resolve(error)) as NextFunction));
  return {error,user:req.user,verified,loaded};
}
test('API session accepts verified confirmed active Admin/Technician in active/trial tenant',async()=>{
  for(const role of ['ADMIN','TEKNISI_LAPANGAN'] as const){
    const r=await evaluate({...good,role,company_status:'TRIAL'});
    assert.equal(r.error,undefined);assert.equal(r.user?.companyId,company);assert.equal(r.user?.role,role);
  }
});
test('API denies ERP roles and suspended tenant regardless of JWT profile claims',async()=>{
  for(const role of ['MASTER_SUPER_ADMIN','SUPERADMIN','MARKETING','INVENTORY'] as const){
    const r=await evaluate({...good,role});assert.ok(r.error instanceof HttpError);assert.equal(r.error.status,403);assert.equal(r.user,undefined);
  }
  const denied=await evaluate({...good,company_status:'SUSPENDED'});assert.ok(denied.error instanceof HttpError);assert.equal(denied.error.status,403);assert.equal(denied.user,undefined);
});
test('API denies missing/disabled/unconfirmed/mismatched profile',async()=>{
  for(const profile of [undefined,{...good,is_active:false},{...good,confirmed:false},{...good,id:company}]){
    const r=await evaluate(profile);assert.ok(r.error instanceof HttpError);assert.equal(r.error.status,401);assert.equal(r.user,undefined);
  }
});
test('missing authorization and invalid subject do not load profile',async()=>{
  const no=await evaluate(good,'');assert.ok(no.error instanceof HttpError);assert.equal(no.error.status,401);assert.equal(no.verified,0);
  const invalid=await evaluate(good,'Bearer fake','invalid');assert.ok(invalid.error instanceof HttpError);assert.equal(invalid.loaded,0);
});
