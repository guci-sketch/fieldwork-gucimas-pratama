import test from 'node:test';
import assert from 'node:assert/strict';
import {customerNameKey,validateDirectoryDraft,groupDirectoryAliases,parseDirectoryProfiles,type DirectoryDraft,type DirectoryProfile} from './customerDirectoryModel';
const draft:DirectoryDraft={name:'  QA Pelanggan   Lama  ',address:'Alamat QA',pic_name:'PIC QA',phone:'0812 3456 7890',category:'PCO',latitude:'',longitude:''};
const p:DirectoryProfile={id:'profile-a',company_id:'company-a',anchor_key:'pelanggan_lama',name:'Pelanggan Baru',address:'Alamat QA',pic_name:'',phone:'',category:'PCO',latitude:null,longitude:null,archived_at:null,revision:2,aliases:['pelanggan_lama','pelanggan_baru']};
test('manual master supports no quotation and optional GPS',()=>{const v=validateDirectoryDraft(draft);assert.equal(v.name,'QA Pelanggan   Lama');assert.equal(customerNameKey(v.name),'qa_pelanggan_lama');assert.equal(v.latitude,null);assert.equal(v.longitude,null);});
test('reject whitespace, invalid phone, invalid coordinates and absent pair',()=>{for(const patch of [{name:' '},{address:''},{phone:'xyz'},{phone:'123'},{latitude:'-6'},{latitude:'NaN',longitude:'10'},{latitude:'91',longitude:'10'},{latitude:'0',longitude:'0'}])assert.throws(()=>validateDirectoryDraft({...draft,...patch}));});
test('allows valid GPS pair without requiring current device GPS',()=>{assert.equal(validateDirectoryDraft({...draft,latitude:'-6.2',longitude:'106.8'}).latitude,-6.2);});
test('rename keeps old and new reference history without rewriting records',()=>{
 const legacy=new Map([['pelanggan_lama',{id:'r1'}],['pelanggan_baru',{id:'r2'}],['lain',{id:'r3'}]]);
 assert.deepEqual(groupDirectoryAliases(legacy,p).map(([,v])=>v.id),['r1','r2']);assert.equal(legacy.size,3);
});
test('archive and restore representation retains aliases and revision',()=>{const a=parseDirectoryProfiles([{...p,archived_at:'2026-12-29T00:00:00Z',revision:3}],'company-a')[0];assert.equal(a.anchor_key,p.anchor_key);assert.deepEqual(a.aliases,p.aliases);assert.ok(a.archived_at);assert.equal(parseDirectoryProfiles([{...a,archived_at:null,revision:4}],'company-a')[0].archived_at,null);});
test('directory parser rejects other company, missing alias, invalid pair and invalid revision',()=>{for(const patch of [{company_id:'company-b'},{aliases:['pelanggan_baru']},{latitude:10},{revision:0}])assert.throws(()=>parseDirectoryProfiles([{...p,...patch}],'company-a'));});
test('ambiguous identities and aliases are rejected',()=>{assert.throws(()=>parseDirectoryProfiles([p,p],'company-a'));assert.throws(()=>parseDirectoryProfiles([p,{...p,id:'different'}],'company-a'));});
