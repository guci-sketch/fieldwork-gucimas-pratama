import test from 'node:test';
import assert from 'node:assert/strict';
import {renderToStaticMarkup} from 'react-dom/server';
import {CustomerAddressField} from './CustomerAddressField';
import {readFileSync} from 'node:fs';

test('AP address field renders required address, privacy choice and a non-submitting pin action',()=>{
  const markup=renderToStaticMarkup(<CustomerAddressField address="" onChange={()=>{}} onSelect={()=>{}} inputClass="input"/>);
  assert.match(markup,/Alamat lokasi \*/);assert.match(markup,/Saran alamat otomatis/);
  assert.match(markup,/type="checkbox"[^>]*checked/);
  assert.match(markup,/<textarea[^>]*required/);assert.match(markup,/Titikkan alamat di peta/);
  assert.match(markup,/<button type="button" disabled=""/);assert.match(markup,/minimal 4 karakter/);
  assert.match(markup,/Photon/);assert.doesNotMatch(markup,/Hasil pencarian alamat/);
});
test('AP valid query enables pin button, but never searches or fills on render',()=>{
  const markup=renderToStaticMarkup(<CustomerAddressField address="Jalan QA" onChange={()=>{}} onSelect={()=>{}} inputClass="input"/>);
  assert.match(markup,/Jalan QA/);assert.doesNotMatch(markup,/<button[^>]* disabled=""/);
  assert.doesNotMatch(markup,/Hasil pencarian alamat|Alamat dipilih/);
});
test('AP disabled form locks search and text inputs',()=>{
  const markup=renderToStaticMarkup(<CustomerAddressField address="Jalan QA" disabled onChange={()=>{}} onSelect={()=>{}} inputClass="input"/>);
  assert.match(markup,/<textarea[^>]*disabled/);assert.match(markup,/<button[^>]* disabled=""/);
});
test('AP main directory only commits after explicit choice and original save path remains unchanged',()=>{
  const src=readFileSync('src/pages/customers/CustomerDirectoryModal.tsx','utf8');
  const field=readFileSync('src/pages/customers/CustomerAddressField.tsx','utf8');
  assert.match(src,/onSelect=\{result=>\{if\(busy.current\|\|uncertain\)return;gps.cancel\(\);[\s\S]*?address:result.displayName,latitude:String\(result.lat\),longitude:String\(result.lng\)[\s\S]*?setShowMap\(true\)/);
  assert.match(src,/validateDirectoryDraft\(draft\)/);
  assert.match(src,/mutateCustomerDirectory\(scope,target.profile\?'update':target.anchorKey\?'adopt':'create'/);
  assert.match(src,/Titik sebelumnya masih tersimpan/);assert.match(src,/cancelLookup\(\);gps.request\(\)/);
  assert.match(src,/consumeEscape=\{\(\)=>addressEscape.current\?\.\(\)\?\?false\}/);
  assert.match(field,/onClick=\{\(\)=>choose\(result\)\}/);assert.match(field,/e.key==='ArrowDown'/);
  assert.match(field,/lookup.search\(address,true\)/);assert.match(field,/if\(auto\)lookup.search/);
  assert.doesNotMatch(field,/mutateCustomerDirectory|supabase/);
});
