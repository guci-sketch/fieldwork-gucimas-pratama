import test from 'node:test';
import assert from 'node:assert/strict';
import { ahHaversineMeters, evaluateTravelMetrics, evaluateTravel } from './locationIntegrityTravel';

// Fixed synthetic fixtures, not observed worker locations or actual respondents.
const start = { latitude: -6.2, longitude: 106.8, accuracy: 10, serverTimeMs: 1_000_000, historyBound: true };
const current = (latitude: number, longitude: number, elapsedS: number, accuracy=10) => ({
  latitude, longitude, accuracy, serverTimeMs: start.serverTimeMs + elapsedS * 1000,
});
test('no history or unbound/invalid history is inconclusive, never fraud', () => {
  const point = current(-6.2, 106.8, 120);
  assert.equal(evaluateTravel(null, point).reason, 'NO_HISTORY');
  assert.equal(evaluateTravel({...start, historyBound:false},point).reason, 'UNTRUSTED_HISTORY');
  assert.equal(evaluateTravel({...start, serverTimeMs:NaN},point).reason, 'UNTRUSTED_HISTORY');
  for(const p of [current(0,0,120),current(91,106,120),current(-6.2,106.8,-1)]) {
    assert.equal(evaluateTravel(start,p).reason,'UNTRUSTED_HISTORY');
  }
});

test('same point, overlapping accuracy circles and ordinary travel are not anomalies', () => {
  assert.deepEqual(evaluateTravel(start,current(-6.2,106.8,45)),
    {result:'NO_ANOMALY',reason:'TRAVEL_WITHIN_THRESHOLD',distanceLowerBoundM:0,speedLowerBoundKmh:0});
  assert.equal(evaluateTravel(start,current(-6.20005,106.8,45)).distanceLowerBoundM,0);
  assert.equal(evaluateTravel(start,current(-6.3,106.8,60*60)).result,'NO_ANOMALY');
});

test('synthetic large jump with valid recent pair becomes suspected anomaly, not rejection', () => {
  const result = evaluateTravel(start,current(-7.2,106.8,5*60));
  assert.equal(result.result,'SUSPECTED_ANOMALY');
  assert.equal(result.reason,'TRAVEL_THRESHOLD');
  assert.ok(result.distanceLowerBoundM! > 100_000 && result.speedLowerBoundKmh! > 1000);
  assert.equal(evaluateTravel(start,current(-7.2,106.8,3*60*60)).result,'NO_ANOMALY');
});

test('weak accuracy, zero or short interval, stale horizon and invalid metrics do not divide by zero', () => {
  assert.equal(evaluateTravel(start,current(-7.2,106.8,60,100.01)).reason,'WEAK_ACCURACY');
  assert.equal(evaluateTravel(start,current(-7.2,106.8,60,100)).result,'SUSPECTED_ANOMALY');
  for (const t of [0,29.999]) {
    const result=evaluateTravel(start,current(-7.2,106.8,t));
    assert.deepEqual(result,{result:'INCONCLUSIVE',reason:'SHORT_INTERVAL',distanceLowerBoundM:null,speedLowerBoundKmh:null});
  }
  assert.equal(evaluateTravel(start,current(-7.2,106.8,30)).result,'SUSPECTED_ANOMALY');
  assert.equal(evaluateTravel(start,current(-7.2,106.8,21600)).result,'NO_ANOMALY');
  assert.equal(evaluateTravel(start,current(-7.2,106.8,21600.001)).reason,'HISTORY_TOO_OLD');
  for(const args of [[Infinity,10,10,30],[3000,0,10,30],[3000,10,NaN,30],[3000,10,10,-1]]) {
    assert.equal(evaluateTravelMetrics(...args as [number,number,number,number]).reason,'UNTRUSTED_HISTORY');
  }
});

test('distance/speed thresholds are strict; uncertainty can suppress an apparent anomaly', () => {
  assert.equal(evaluateTravelMetrics(1020,10,10,30).result,'NO_ANOMALY'); // d_min == 1km
  assert.equal(evaluateTravelMetrics(1620,10,10,36).speedLowerBoundKmh,160);
  assert.equal(evaluateTravelMetrics(1620,10,10,36).result,'NO_ANOMALY'); // speed ==160
  assert.equal(evaluateTravelMetrics(1620.1,10,10,36).result,'SUSPECTED_ANOMALY');
  assert.equal(evaluateTravelMetrics(1100,100,100,30).result,'NO_ANOMALY');
});

test('same-radius geodesic supports anti-meridian and antipodal boundaries', () => {
  const eq = {latitude:0,longitude:1};
  const end = {latitude:0,longitude:2};
  assert.ok(Math.abs(ahHaversineMeters(eq,end)-111_194.9266)<0.1);
  assert.ok(ahHaversineMeters({latitude:0,longitude:179.99},{latitude:0,longitude:-179.99})<2300);
  assert.equal(Number.isFinite(ahHaversineMeters(eq,{latitude:0,longitude:-179})),true);
});

test('reason precedence mirrors SQL: current quality precedes no history; historical validation precedes old weak accuracy', () => {
  const weak = current(-7.2,106.8,60,101);
  assert.equal(evaluateTravel(null,weak).reason,'WEAK_ACCURACY');
  assert.equal(evaluateTravel({...start,historyBound:false},weak).reason,'WEAK_ACCURACY');
  assert.equal(evaluateTravel(start,current(-7.2,106.8,-1,101)).reason,'WEAK_ACCURACY');
  assert.equal(evaluateTravel({...start,accuracy:101},current(-7.2,106.8,-1)).reason,'UNTRUSTED_HISTORY');
  assert.equal(evaluateTravel({...start,accuracy:101},current(-7.2,106.8,0)).reason,'WEAK_ACCURACY');
  assert.equal(evaluateTravel(null,current(0,0,60,101)).reason,'UNTRUSTED_HISTORY');
});
