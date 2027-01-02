import test from 'node:test';
import assert from 'node:assert/strict';
import {createCustomerAddressLookup,lookupCustomerAddress,parseCustomerAddressResults,type AddressLookupState} from './customerAddressLookup';
import {validateDirectoryDraft} from './customerDirectoryModel';
import type {AddressSuggestion} from '@/shared/utils/geocoding';

const feature=(name='Jalan QA Contoh',coords:unknown=[106.8,-6.3],countrycode='ID',type='Point')=>({
  properties:{name,street:'Jalan QA Contoh',housenumber:'12',city:'Depok',state:'Jawa Barat',postcode:'12345',countrycode},
  geometry:{type,coordinates:coords},
});
const example=parseCustomerAddressResults({features:[feature()]})[0];
const tick=(ms=15)=>new Promise(resolve=>setTimeout(resolve,ms));

test('AP only accepts genuine, labelled Indonesian points and correct longitude/latitude order',()=>{
  const rows=parseCustomerAddressResults({features:[
    feature(),feature(),feature('Non-ID',[106,-6],'MY'),
    feature('Invalid',[0,0]),feature('Missing',[106]),feature('Range',[181,-6]),
    feature('Strings',['106','-6']),feature('Nonpoint',[106,-6],'ID','Polygon'),
    null,{properties:{countrycode:'ID'},geometry:{type:'Point',coordinates:[106,-6]}},
  ]});
  assert.equal(rows.length,1);assert.equal(rows[0].lat,-6.3);assert.equal(rows[0].lng,106.8);
  assert.match(rows[0].displayName,/Jalan QA Contoh 12, Depok, Jawa Barat, 12345, Indonesia/);
  assert.throws(()=>parseCustomerAddressResults({error:'failure'}));
  assert.deepEqual(parseCustomerAddressResults({features:[]}),[]);
});
test('AP caps results at six, preserves distinct same-name places, rejects oversized labels',()=>{
  const rows=parseCustomerAddressResults({features:[feature('x'.repeat(1001)),...Array.from({length:8},(_,i)=>feature('QA', [106+i/100,-6]))]});
  assert.equal(rows.length,6);assert.notEqual(rows[0].lng,rows[1].lng);
});
test('AP selected suggestion passes existing directory validation; optional empty pin remains valid',()=>{
  const base={name:'QA dummy',address:example.displayName,pic_name:'',phone:'',category:'PCO' as const};
  assert.deepEqual(validateDirectoryDraft({...base,latitude:String(example.lat),longitude:String(example.lng)}),{...base,latitude:-6.3,longitude:106.8});
  assert.equal(validateDirectoryDraft({...base,latitude:'',longitude:''}).latitude,null);
  assert.throws(()=>validateDirectoryDraft({...base,latitude:'0',longitude:'0'}));
});
test('AP lookup encodes only address with ID filter, does not send cookies or referrer, respects cancellation',async(t)=>{
  const mock=t.mock.method(globalThis,'fetch',async(url:unknown,init?:RequestInit)=>{
    const u=new URL(String(url));assert.equal(u.hostname,'photon.komoot.io');assert.equal(u.searchParams.get('q'),'Jalan QA & kota');
    assert.equal(u.searchParams.get('countrycode'),'ID');assert.equal(u.searchParams.get('limit'),'6');
    assert.equal(init?.credentials,'omit');assert.equal(init?.referrerPolicy,'no-referrer');assert.ok(init?.signal);
    return new Response(JSON.stringify({features:[feature()]}));
  });
  const controller=new AbortController();
  assert.deepEqual(await lookupCustomerAddress('  Jalan QA & kota  ',controller.signal),[example]);
  assert.deepEqual(await lookupCustomerAddress('abc',controller.signal),[]);
  assert.equal(mock.mock.callCount(),1);
});
test('AP upstream HTTP failure is distinct from no matches',async(t)=>{
  t.mock.method(globalThis,'fetch',async()=>new Response('',{status:429}));
  await assert.rejects(lookupCustomerAddress('Jalan QA',new AbortController().signal),/unavailable/);
});
test('AP debounces typing and never searches short queries',async()=>{
  const calls:string[]=[];let state:AddressLookupState={status:'idle',results:[]};
  const c=createCustomerAddressLookup(s=>state=s,async(q)=>{calls.push(q);return [example];},40,0);
  try{
    c.search('abc');assert.equal(state.status,'idle');
    c.search('Jalan A');c.search('Jalan B');c.search('Jalan C');
    assert.equal(state.status,'loading');assert.equal(calls.length,0);
    await tick(80);assert.deepEqual(calls,['Jalan C']);assert.equal(state.status,'ready');
  }finally{c.dispose();}
});
test('AP stale response, cancellation and dispose cannot publish results',async()=>{
  const pending=new Map<string,{signal:AbortSignal,resolve:(r:AddressSuggestion[])=>void}>();
  let state:AddressLookupState={status:'idle',results:[]};
  const c=createCustomerAddressLookup(s=>state=s,(q,signal)=>new Promise(resolve=>pending.set(q,{signal,resolve})),0,0);
  try{
    c.search('Alamat awal',true);await tick(30);
    c.search('Alamat baru',true);await tick(30);
    assert.equal(pending.get('Alamat awal')?.signal.aborted,true);
    pending.get('Alamat awal')!.resolve([example]);await tick();
    assert.equal(state.status,'loading');
    pending.get('Alamat baru')!.resolve([{...example,mainText:'Baru'}]);await tick();
    assert.equal(state.results[0].mainText,'Baru');
    c.search('Alamat lain',true);await tick(30);
    c.cancel();assert.equal(pending.get('Alamat lain')?.signal.aborted,true);
    pending.get('Alamat lain')!.resolve([example]);await tick();assert.equal(state.status,'idle');
    c.search('Alamat tutup',true);await tick(30);
    c.dispose();assert.equal(pending.get('Alamat tutup')?.signal.aborted,true);
    pending.get('Alamat tutup')!.resolve([example]);await tick();assert.equal(state.status,'loading');
  }finally{c.dispose();}
});
test('AP caches results within form, errors retry, no-result state remains honest',async()=>{
  let state:AddressLookupState={status:'idle',results:[]};let count=0;
  const c=createCustomerAddressLookup(s=>state=s,async()=>{count++;if(count===1)throw new Error('offline');return [];},0,0);
  try{
    c.search('Alamat QA',true);await tick(30);assert.equal(state.status,'error');
    c.search('Alamat QA',true);await tick(30);assert.equal(state.status,'empty');
    c.search(' alamat qa ',true);assert.equal(state.status,'empty');assert.equal(count,2);
  }finally{c.dispose();}
});
test('AP hung requests time out and later responses do not alter error state',async()=>{
  let state:AddressLookupState={status:'idle',results:[]};let signal:AbortSignal|undefined;let resolve:((r:AddressSuggestion[])=>void)|undefined;
  const c=createCustomerAddressLookup(s=>state=s,(_,s)=>new Promise(r=>{signal=s;resolve=r;}),0,0,25);
  try{
    c.search('Alamat QA',true);await tick(90);assert.equal(signal?.aborted,true);assert.equal(state.status,'error');
    resolve?.([example]);await tick();assert.equal(state.status,'error');
  }finally{c.dispose();}
});
test('AP request interval also applies to the explicit pin-search button',async()=>{
  const calls:number[]=[];
  const c=createCustomerAddressLookup(()=>{},async()=>{calls.push(Date.now());return [];},0,70);
  try{
    c.search('Alamat satu',true);await tick(20);assert.equal(calls.length,1);
    c.search('Alamat dua',true);await tick(15);assert.equal(calls.length,1);
    await tick(100);assert.equal(calls.length,2);assert.ok(calls[1]-calls[0]>=65);
  }finally{c.dispose();}
});

test('AQ rate limit honors Retry-After and prevents requests until cooldown; other errors still retry',async(t)=>{
  const {AddressLookupBusyError}=await import('./customerAddressLookup');
  t.mock.method(globalThis,'fetch',async()=>new Response('',{status:429,headers:{'Retry-After':'2'}}));
  await assert.rejects(lookupCustomerAddress('Jalan QA',new AbortController().signal),err=>err instanceof AddressLookupBusyError&&err.retryAt>=Date.now()+1800);
  let n=0;let state:AddressLookupState={status:'idle',results:[]};
  const c=createCustomerAddressLookup(s=>state=s,async()=>{n++;if(n===1)throw new AddressLookupBusyError(Date.now()+100);return [example];},0,0);
  try{
    c.search('Jalan AA',true);await tick(30);assert.equal(state.status,'error');assert.ok(state.retryAt);
    c.search('Jalan BB',true);await tick(20);assert.equal(n,1);assert.equal(state.status,'error');
    await tick(110);c.search('Jalan BB',true);await tick(30);assert.equal(n,2);assert.equal(state.status,'ready');
  }finally{c.dispose();}
});
