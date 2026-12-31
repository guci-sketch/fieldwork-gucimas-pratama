import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { TaskPicker, taskChoicePage, taskChoiceMatches } from './TaskPicker';

const customers = Array.from({length:23},(_,i)=>({id:String(i+1),label:'Pelanggan '+(i+1),detail:i===20?'Alamat Bogor':'Alamat Depok'}));

test('AO picker searches by name/address, case and whitespace, and no match is not stale',()=>{
    assert.ok(taskChoiceMatches(customers[20],'  BOGOR  '));
    assert.deepEqual(taskChoicePage(customers,'bogor',4).rows.map(r=>r.id),['21']);
    assert.equal(taskChoicePage(customers,'not present',2).total,0);
    assert.equal(taskChoicePage(customers,'not present',2).page,1);
});

test('AO picker pagination is bounded, preserves identity and returns each option once',()=>{
    assert.deepEqual(taskChoicePage(customers,'',1).rows.map(r=>r.id),customers.slice(0,10).map(r=>r.id));
    assert.deepEqual(taskChoicePage(customers,'',2).rows.map(r=>r.id),customers.slice(10,20).map(r=>r.id));
    const final=taskChoicePage(customers,'',8);
    assert.equal(final.page,3);assert.equal(final.totalPages,3);assert.deepEqual(final.rows.map(r=>r.id),['21','22','23']);
    assert.equal(taskChoicePage(customers,'',-3).page,1);
});
test('AO picker duplicate names remain distinct choices by ID and address',()=>{
    const rows=[{id:'A',label:'Pelanggan',detail:'Lokasi A'},{id:'B',label:'Pelanggan',detail:'Lokasi B'}];
    assert.deepEqual(taskChoicePage(rows,'pelanggan',1).rows.map(r=>r.id),['A','B']);
    assert.equal(taskChoicePage(rows,'lokasi B',1).rows[0].id,'B');
});
test('AO picker SSR labels, search, keyboard-native buttons, selection and long-name wrapping',()=>{
    const markup=renderToStaticMarkup(<TaskPicker id="test-customer" label="Pelanggan" choices={customers} value="2" onChange={()=>{}} initiallyOpen placeholder="Pilih pelanggan" required/>);
    assert.match(markup,/aria-expanded="true"/);assert.match(markup,/aria-label="Cari pelanggan"/);
    assert.match(markup,/aria-pressed="true"/);assert.match(markup,/overflow-wrap:anywhere/);
    assert.match(markup,/Hal\. 1\/3/);assert.match(markup,/Berikutnya/);assert.doesNotMatch(markup,/Pelanggan 23/);
});
test('AO picker blocked and selected states show correct value without revealing options',()=>{
    const markup=renderToStaticMarkup(<TaskPicker id="test-tech" label="Penanggung jawab" choices={customers} value="2" onChange={()=>{}} initiallyOpen disabled placeholder="Pilih"/>);
    assert.match(markup,/disabled=""/);assert.match(markup,/aria-expanded="false"/);assert.match(markup,/Pelanggan 2/);assert.doesNotMatch(markup,/Pelanggan 1</);
});
