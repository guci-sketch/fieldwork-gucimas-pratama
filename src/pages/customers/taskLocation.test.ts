import test from 'node:test';
import assert from 'node:assert/strict';
import {changeAddressPin, matchingWarrantyMonths, quotationWarrantyService} from './taskLocation';

const original={address:'Jalan QA 1',latitude:'-6.31',longitude:'106.82',extra:'kept'};
test('AQ changed task/customer address clears both old axes atomically, including incomplete pin',()=>{
  assert.deepEqual(changeAddressPin(original,'Jalan QA 2'),{...original,address:'Jalan QA 2',latitude:'',longitude:''});
  assert.deepEqual(changeAddressPin({...original,longitude:''},'Jalan QA baru'),{...original,address:'Jalan QA baru',latitude:'',longitude:''});
  assert.equal(changeAddressPin(original,'').latitude,'');
  assert.equal(original.latitude,'-6.31');
});
test('AQ formatting-only edit keeps existing pin, reverting text does not resurrect an invalidated pin',()=>{
  assert.deepEqual(changeAddressPin(original,'  jalan  QA 1  '),{...original,address:'  jalan  QA 1  '});
  const changed=changeAddressPin(original,'Jalan QA 2');
  assert.equal(changeAddressPin(changed,original.address).latitude,'');
});
test('AQ warranty provenance is exact and unsupported ambiguous quotation does not inherit',()=>{
  assert.equal(quotationWarrantyService('anti_rayap_injeksi'),'TERMITE_CONTROL');
  assert.equal(quotationWarrantyService('anti_rayap_fumigasi'),'FUMIGATION');
  assert.equal(quotationWarrantyService('pest_fogging'),'MOSQUITO_CONTROL');
  assert.equal(quotationWarrantyService('pest_rodent'),'RODENT_CONTROL');
  assert.equal(quotationWarrantyService('pest_umum'),'GENERAL_PEST_CONTROL');
  assert.equal(quotationWarrantyService('pest_baiting'),undefined);
});
test('AQ chooses active matching warranty, never cross-service, expired, missing provenance or invalid duration',()=>{
  const term={serviceType:'TERMITE_CONTROL' as const,garansiBulan:36,isActive:true,expiredAt:new Date('2028-01-01')};
  const pest={serviceType:'GENERAL_PEST_CONTROL' as const,garansiBulan:6,isActive:true,expiredAt:new Date('2027-07-01')};
  const rows=[term,pest,{...pest,garansiBulan:12,expiredAt:new Date('2027-12-01')},{...term,isActive:false,garansiBulan:60},{...term,serviceType:undefined,garansiBulan:96},{...term,garansiBulan:121}];
  assert.equal(matchingWarrantyMonths(rows,'TERMITE_CONTROL'),36);
  assert.equal(matchingWarrantyMonths(rows,'GENERAL_PEST_CONTROL'),12);
  assert.equal(matchingWarrantyMonths(rows,'DISINFECTION'),0);
  assert.equal(matchingWarrantyMonths([{...term,isActive:false}],'TERMITE_CONTROL'),0);
  assert.equal(rows[0],term);
});
