import { test } from 'node:test';
import assert from 'node:assert/strict';
import { customerListState, effectiveCustomerViewMode, minCustomerTableWidth } from './customerListPresentation';
test('effective mode respects card preference and never displays a clipped table at narrow widths',()=>{
  assert.equal(effectiveCustomerViewMode('table',minCustomerTableWidth+1),'table');
  assert.equal(effectiveCustomerViewMode('table',minCustomerTableWidth),'card');
  assert.equal(effectiveCustomerViewMode('table',320),'card');
  assert.equal(effectiveCustomerViewMode('table',0),'card');
  assert.equal(effectiveCustomerViewMode('card',1440),'card');
});
test('loading or failure is not reported as an empty list even with stale cached counts',()=>{
  const baseline={ready:true,error:null,filtersActive:false,archived:false,count:0};
  assert.equal(customerListState({...baseline,ready:false,count:8}),'loading');
  assert.equal(customerListState({...baseline,ready:false,error:'Gagal',count:8}),'error');
  assert.equal(customerListState({...baseline,error:'Gagal'}),'error');
  assert.equal(customerListState({...baseline,archived:true}),'archived-empty');
  assert.equal(customerListState({...baseline,archived:true,filtersActive:true}),'filtered-empty');
  assert.equal(customerListState({...baseline}),'empty');
  assert.equal(customerListState({...baseline,count:1}),'results');
});
