import test from 'node:test';
import assert from 'node:assert/strict';
import { geocodeAddress, searchAddressSuggestions, reverseGeocode } from './geocoding';

test('address lookup never returns invalid, fabricated, or sentinel coordinates', async t => {
  const mock = t.mock.method(globalThis, 'fetch', async () => Response.json([
    { lat: '', lon: '' }, { lat: '0', lon: '0' }, { lat: '90.01', lon: '106' },
    { lat: '-6abc', lon: '106' }, { lat: -6.1, lon: 106.2 },
  ]));
  assert.deepEqual(await geocodeAddress('QA Fixture'), { lat: -6.1, lng: 106.2 });
  assert.equal(mock.mock.callCount(), 1);
});

test('fallback geocoder ignores malformed geometries instead of returning the search-bias coordinate', async t => {
  const mock = t.mock.method(globalThis, 'fetch', async (url: string) => url.includes('nominatim')
    ? Response.json([{display_name:'QA malformed', lat: 91, lon: 106}])
    : Response.json({ features: [
      { properties: {name: 'QA Missing geometry'} },
      { properties: {name: 'QA Sentinel'}, geometry: {type:'Point',coordinates:[0,0]} },
      { properties: {name: 'QA Not point'}, geometry: {type:'LineString',coordinates:[106,-6]} },
      { properties: {name: 'QA Valid'}, geometry: {type:'Point',coordinates:[106.22,-6.11]} },
    ] }));
  const result = await searchAddressSuggestions('QA Fixture');
  assert.deepEqual(result.map(({mainText,lat,lng}) => ({mainText,lat,lng})), [{mainText:'QA Valid', lat:-6.11,lng:106.22}]);
  assert.equal(mock.mock.callCount(), 2);
});

test('reverse geocode rejects invalid coordinates locally; diagnostics omit request data', async t => {
  const fake = t.mock.method(globalThis,'fetch', async () => { throw new Error('PRIVATE_LOCATION_AND_ADDRESS_TEST'); });
  const consoleMock = t.mock.method(console,'error', () => {});
  assert.equal(await reverseGeocode(0,0),null);
  assert.equal(fake.mock.callCount(),0);
  assert.equal(await reverseGeocode(-6.1,106.2),null);
  assert.equal(consoleMock.mock.callCount(),1);
  assert.doesNotMatch(JSON.stringify(consoleMock.mock.calls.map(call => call.arguments)), /PRIVATE_LOCATION_AND_ADDRESS_TEST|-6\.1|106\.2/);
});
