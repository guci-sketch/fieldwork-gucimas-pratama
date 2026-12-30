import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildLegacyIdentity, canLinkDirectoryHistory, directoryCustomerViewKey } from './customerIdentity';

test('normalizes an unambiguous same-site name without losing legacy checklist key',()=>{
  const rows=[{sourceId:'p1',name:' PT Satu ',address:'Jl. Melati, 3'},{sourceId:'q1',name:'pt  satu',address:'Jl. Melati 3'}];
  const identity=buildLegacyIdentity(rows);
  assert.equal(identity.key(rows[0]),'pt_satu');
  assert.equal(identity.key(rows[1]),'pt_satu');
  assert.equal(identity.isAmbiguous('PT SATU'),false);
});
test('same-name distinct sites, plus unknown locations, are not collapsed or assigned history',()=>{
  const rows=[
    {sourceId:'p-east',name:'PT Satu',address:'Jl Melati 3'},
    {sourceId:'p-west',name:'PT Satu',address:'Jl Kenanga 7'},
    {sourceId:'q-east',name:'PT satu',address:'jl melati 3'},
    {sourceId:'q-unknown-1',name:'PT satu',address:''},
    {sourceId:'q-unknown-2',name:'PT satu',address:''},
  ];
  const identity=buildLegacyIdentity(rows);
  assert.ok(identity.isAmbiguous('PT SATU'));
  assert.notEqual(identity.key(rows[0]),identity.key(rows[1]));
  assert.equal(identity.key(rows[0]),identity.key(rows[2]));
  assert.notEqual(identity.key(rows[3]),identity.key(rows[4]));
  assert.notEqual(identity.key(rows[3]),identity.key(rows[0]));
  assert.notEqual(identity.key(rows[0]),'pt_satu');
});
test('uses a valid coordinate pair as site fallback if there is no address',()=>{
  const rows=[
    {sourceId:'q1',name:'X',address:'',latitude:0,longitude:106},
    {sourceId:'q2',name:'X',address:'',latitude:-6,longitude:106},
    {sourceId:'q3',name:'X',address:'',latitude:0,longitude:0},
  ];
  const identity=buildLegacyIdentity(rows);
  assert.equal(identity.isAmbiguous('X'),true);
  assert.equal(new Set(rows.map(identity.key)).size,3);
});
test('master aliases only inherit normalized matching-address history; master key stays ID-based',()=>{
  assert.equal(canLinkDirectoryHistory('Jl. Mawar, 7',' jl. mawar 7 '),true);
  assert.equal(canLinkDirectoryHistory('Jl. Mawar 7','Jl. Mawar 8'),false);
  assert.equal(canLinkDirectoryHistory('Jl. Mawar 7',''),false);
  assert.equal(canLinkDirectoryHistory('',''),false);
  assert.equal(directoryCustomerViewKey('profile-1'),'master:profile-1');
  assert.notEqual(directoryCustomerViewKey('profile-1'),directoryCustomerViewKey('profile-2'));
});
