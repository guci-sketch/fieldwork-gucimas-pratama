import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hasCustomerPin, optionalCustomerPin, readCustomerPin } from './customerPin';
import { trackingCoordinates } from '../api/trackingEvidence';
test('a pin accepts valid ranges and zero on one axis but rejects Null Island sentinel',()=>{
  assert.deepEqual(readCustomerPin(0,106),{latitude:0,longitude:106});
  assert.deepEqual(readCustomerPin(-6,0),{latitude:-6,longitude:0});
  assert.deepEqual(readCustomerPin(90,-180),{latitude:90,longitude:-180});
  assert.equal(readCustomerPin(0,0),null);
  assert.equal(readCustomerPin(90.01,106),null);
  assert.equal(readCustomerPin(-6,-180.01),null);
  assert.equal(readCustomerPin(NaN,106),null);
  assert.equal(readCustomerPin(-6,Infinity),null);
  assert.equal(readCustomerPin('-6',106),null);
  assert.equal(readCustomerPin(null,106),null);
});
test('no fallback leaks one valid axis: pair may be all present or all absent',()=>{
  assert.deepEqual(optionalCustomerPin(-6,undefined),{latitude:undefined,longitude:undefined});
  assert.deepEqual(optionalCustomerPin(undefined,106),{latitude:undefined,longitude:undefined});
  assert.deepEqual(optionalCustomerPin(-6,106),{latitude:-6,longitude:106});
  assert.equal(hasCustomerPin({latitude:0,longitude:0}),false);
  assert.equal(hasCustomerPin({latitude:0,longitude:106}),true);
});
test('location tracking and customer pin acceptance remain consistent',()=>{
  for (const [lat,lon] of [[-6,106],[0,106],[-6,0],[0,0],[91,0],[0,181],[undefined,106],[NaN,Infinity]]) {
    const pin=readCustomerPin(lat,lon);
    assert.equal(Boolean(trackingCoordinates(lat,lon)),Boolean(pin));
  }
});
