import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {shouldSyncMapCenter,runMapInternalMove,OSM_TILE_ATTRIBUTION} from './mapPickerSync';
test('AQ map sync includes centimeter-scale changes above tolerance and >10 m',()=>{
  for(const value of [.06,1,4,9.99,10,100])assert.equal(shouldSyncMapCenter(value),true);
  for(const value of [0,.05,NaN,Infinity,-1])assert.equal(shouldSyncMapCenter(value),false);
});
test('AQ programmatic recenter and resizing guard does not swallow following user events',()=>{
  const guard={current:false};
  runMapInternalMove(guard,()=>{assert.equal(guard.current,true);runMapInternalMove(guard,()=>assert.equal(guard.current,true));assert.equal(guard.current,true);});
  assert.equal(guard.current,false);
  assert.throws(()=>runMapInternalMove(guard,()=>{throw Error('map error');}));
  assert.equal(guard.current,false);
});
test('AQ attribution is present, visible and linked; programmatic sizing never emits an unguarded change',()=>{
  const src=readFileSync('src/widgets/common/MapPicker.tsx','utf8');
  assert.match(OSM_TILE_ATTRIBUTION,/openstreetmap.org\/copyright/);
  assert.match(src,/attributionControl: true/);
  assert.match(src,/attribution: OSM_TILE_ATTRIBUTION/);
  assert.match(src,/setPosition\('bottomleft'\)/);
  assert.match(src,/runMapInternalMove\(isInternalMove,\(\)=>\{\s*map.invalidateSize/);
  assert.doesNotMatch(src,/animate-bounce|distance > 10/);
});
