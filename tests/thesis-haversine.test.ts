import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateDistanceMeters as serverDistance, isWithinRadius as serverRadius, isValidCoordinate } from '../backend-src/utils/geo';
import { calculateDistanceMeters as clientDistance, isLocationWithinRadius as clientRadius } from '../src/shared/utils/geo';

// Uji-2 coordinates are those printed in Tabel 4.9 of the thesis. The source
// rounds to integer metres; this test does not validate the Google Maps value.
const uji2Project = { latitude: -6.324000, longitude: 106.741800 };
const uji2Technician = { latitude: -6.324180, longitude: 106.741920 };
test('Haversine from thesis Uji-2 coordinates returns 24 metres in client and server', () => {
  assert.equal(serverDistance(uji2Project, uji2Technician), 24);
  assert.equal(clientDistance(uji2Project, uji2Technician), 24);
  assert.equal(serverDistance(uji2Technician, uji2Project), 24);
  assert.equal(serverDistance(uji2Project, uji2Project), 0);
});
test('client and server apply the strict radius regardless of GPS accuracy', () => {
  const project = { latitude: -6.308500, longitude: 106.756200 };
  const technician = { latitude: -6.307590, longitude: 106.756260 };
  for (const accuracy of [0, 5, 35, 50]) {
    const client = clientRadius(technician, project, 100, accuracy);
    const server = serverRadius(technician, project, 100, accuracy);
    assert.equal(client.distance, server.distance);
    assert.equal(client.isWithin, server.isWithin);
  }
  assert.equal(serverRadius(technician, project, 100, 0).isWithin, false);
  assert.equal(serverRadius(technician, project, 100, 5).isWithin, false);
});
test('server rejects non-finite or out-of-range coordinates and the 0,0 placeholder', () => {
  assert.equal(isValidCoordinate(-6.3, 106.7), true);
  assert.equal(isValidCoordinate(0, 0), false);
  assert.equal(isValidCoordinate(NaN, 106.7), false);
  assert.equal(isValidCoordinate(-91, 106.7), false);
  assert.equal(isValidCoordinate(-6.3, 181), false);
});

test('radius classification uses precise distance rather than a rounded integer', () => {
  const project = { latitude: 0, longitude: 1 };
  const point = { latitude: 100.1 / 6371000 * 180 / Math.PI, longitude: 1 };
  assert.equal(serverDistance(project, point), 100);
  assert.equal(serverRadius(point, project, 100, 0).isWithin, false);
  assert.equal(clientRadius(point, project, 100, 35).isWithin, false);
});

test('a check-in just outside the radius produces a risk event even if distance is rounded for display', async () => {
  const { evaluateWorkReportRisk } = await import('../backend-src/modules/risk/riskEngine');
  const result = evaluateWorkReportRisk({
    projectRadius: 100, checkInDistance: 100, checkOutDistance: 50,
    checkInValid: false, checkOutValid: true,
    photos: [], serviceType: 'GENERAL_PEST_CONTROL',
  });
  assert.ok(result.events.some(event => event.eventType === 'OUTSIDE_RADIUS'));
});
