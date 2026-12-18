import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DeviceGpsError, gpsFailureKind, gpsHelp, queryLocationPermission, readFreshDeviceLocation, validGpsSample } from './deviceGps';

const sample = (accuracy = 15, timestamp = Date.now(), latitude = -6.2, longitude = 106.7) => ({
  coords: { latitude, longitude, accuracy, altitude: null, altitudeAccuracy: null, heading: null, speed: null }, timestamp,
}) as GeolocationPosition;
const error = (code: number) => ({ code, message: 'test', PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 }) as GeolocationPositionError;
function fake(actions: Array<GeolocationPosition | GeolocationPositionError | 'hang' | 'throw'>) {
  const calls: PositionOptions[] = [];
  const env = { onLine: true, geolocation: {
    getCurrentPosition(ok: PositionCallback, fail: PositionErrorCallback, options: PositionOptions) {
      calls.push(options);
      const action = actions.shift();
      if (action === 'throw') throw new DOMException('test', 'SecurityError');
      if (action === 'hang') return;
      if (action && 'coords' in action) ok(action);
      else fail(action as GeolocationPositionError);
    },
  } as unknown as Geolocation };
  return { env, calls };
}
const opts = { secure: true, highTimeout: 5, fallbackTimeout: 5 };
test('granted GPS produces only valid fresh device sample, maximumAge zero', async () => {
  const pos = sample(), { env, calls } = fake([pos]);
  assert.equal(await readFreshDeviceLocation({ ...opts, env }), pos);
  assert.deepEqual(calls, [{ enableHighAccuracy: true, maximumAge: 0, timeout: 5 }]);
});
test('denied GPS never requests fallback even when device GPS is on', async () => {
  const { env, calls } = fake([error(1), sample()]);
  await assert.rejects(readFreshDeviceLocation({ ...opts, env }), { kind: 'permission' });
  assert.equal(calls.length,1);
  assert.match(gpsHelp('permission'), /Izin.*Lokasi.*Izinkan/);
});
test('position unavailable then coarse fresh fallback', async () => {
  const pos = sample(80), { env, calls } = fake([error(2), pos]);
  assert.equal(await readFreshDeviceLocation({ ...opts, env }), pos);
  assert.equal(calls.length,2);
  assert.equal(calls[1].enableHighAccuracy,false); assert.equal(calls[1].maximumAge,0);
});
test('timeout then denied fallback retains precise error and no third attempt', async () => {
  const { env, calls } = fake([error(3), error(1)]);
  await assert.rejects(readFreshDeviceLocation({ ...opts, env }), { kind:'permission' });
  assert.equal(calls.length,2);
});
test('invalid, stale and zero coordinate samples are rejected', async () => {
  assert.equal(validGpsSample(sample(0)), false);
  assert.equal(validGpsSample(sample(10, Date.now()-180_000)), false);
  assert.equal(validGpsSample(sample(10,Date.now(),0,0)),false);
  const { env } = fake([sample(0), sample(10, Date.now()-180_000)]);
  await assert.rejects(readFreshDeviceLocation({...opts,env}), { kind: 'invalid' });
});
test('offline / unsupported / insecure fail before requesting location', async () => {
  const { env, calls } = fake([sample()]);
  await assert.rejects(readFreshDeviceLocation({...opts,env:{...env,onLine:false}}), {kind:'offline'});
  await assert.rejects(readFreshDeviceLocation({...opts,env:{onLine:true,geolocation:undefined!}}), {kind:'unsupported'});
  await assert.rejects(readFreshDeviceLocation({...opts,env,secure:false}), {kind:'insecure'});
  assert.equal(calls.length,0);
});
test('synchronous browser exception normalized; no fallback for security denial', async () => {
  const {env,calls} = fake(['throw']);
  await assert.rejects(readFreshDeviceLocation({...opts,env}), {kind:'permission'});
  assert.equal(calls.length,1);
});
test('abort cancels hung probe and prevents fallback/late acceptance', async () => {
  const {env,calls} = fake(['hang']);
  const controller = new AbortController();
  const pending = readFreshDeviceLocation({...opts,env,signal: controller.signal});
  controller.abort();
  await assert.rejects(pending,{name:'AbortError'}); assert.equal(calls.length,1);
});
test('refinement chooses best valid device sample, clears watch', async () => {
  const {env} = fake([sample(70)]);
  let cleared = false;
  env.geolocation.watchPosition = (ok) => { ok(sample(18)); return 7; };
  env.geolocation.clearWatch = id => { assert.equal(id,7); cleared = true; };
  const result = await readFreshDeviceLocation({...opts,env,refineMs:10});
  assert.equal(result.coords.accuracy,18); assert.equal(cleared,true);
});
test('refinement denial does not return prior sample', async () => {
  const {env} = fake([sample(70)]);
  env.geolocation.watchPosition = (_, fail) => { fail?.(error(1)); return 7; };
  env.geolocation.clearWatch = () => {};
  await assert.rejects(readFreshDeviceLocation({...opts,env,refineMs:10}),{kind:'permission'});
});
test('Permissions API absence and rejection support actual GPS callback fallback', async () => {
  assert.equal(await queryLocationPermission({permissions:undefined!}),null);
  assert.equal(await queryLocationPermission({permissions:{query:async()=>{throw Error('unsupported')}} as Permissions}),null);
  const permission = {state:'denied'} as PermissionStatus;
  assert.equal(await queryLocationPermission({permissions:{query:async()=>permission} as Permissions}),permission);
  assert.equal(gpsFailureKind(new DeviceGpsError('timeout')),'timeout');
});

test('manual reconnection after denied permission obtains a new sample, no cached location', async () => {
  const pos = sample(), { env, calls } = fake([error(1), pos]);
  await assert.rejects(readFreshDeviceLocation({ ...opts, env }), { kind:'permission' });
  assert.equal(await readFreshDeviceLocation({ ...opts, env }), pos);
  assert.equal(calls.length, 2);
  assert.ok(calls.every(call => call.maximumAge === 0));
});
