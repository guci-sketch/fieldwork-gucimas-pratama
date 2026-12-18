import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (path: string) => readFileSync(new URL(path, import.meta.url),'utf8');
test('all interactive GPS entry points share recovery alert; manual map has no separate GPS reader', () => {
  for (const path of [
    '../../app/providers/TechnicianGpsGate.tsx',
    '../../widgets/camera/CameraCaptureModal.tsx',
    '../../widgets/executor/TechnicianWorksheet.tsx',
    '../../widgets/executor/CreateProjectModal.tsx',
    '../../pages/customers/CustomersPage.tsx',
  ]) {
    const source = read(path); assert.match(source, /<GpsPermissionRecoveryAlert/);
    assert.doesNotMatch(source, /navigator\.geolocation\.getCurrentPosition\(/);
  }
  assert.doesNotMatch(read('../../widgets/common/MapPicker.tsx'), /navigator\.geolocation/);
});
test('permission failure does not manufacture a photo or project anchor', () => {
  const camera = read('../../widgets/camera/CameraCaptureModal.tsx');
  assert.match(camera, /gpsRevokedRef\.current = true/);
  assert.match(camera, /gps\.status !== 'ready'/);
  const project = read('../../widgets/executor/CreateProjectModal.tsx');
  assert.match(project,/latitude: isLocationPicked \? locationLat : 0/);
  assert.match(project,/longitude: isLocationPicked \? locationLng : 0/);
});
