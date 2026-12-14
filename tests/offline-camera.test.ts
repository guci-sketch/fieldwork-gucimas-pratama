/**
 * RUN-K replacement for obsolete OfflineQueueManager / fabricated camera helper tests.
 * Verify actual runtime APIs against the online-only evidence requirement.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { enqueue, enqueueGps, syncQueue, getQueueLength } from '../src/shared/utils/offlineQueue.ts';
import { formatWIBDate, canvasToJpegBlob, applyWatermarkToCanvas } from '../src/shared/utils/watermark.ts';
import type { WatermarkPayload } from '../src/shared/utils/watermark.ts';

test('Offline attendance/photo/GPS are rejected; reconnect does not fabricate sync success', async () => {
  const ev = { photoBlob: new Blob(['sample']), latitude: -6.2842, longitude: 106.7285, accuracy: 5 };
  for (const action of ['CHECK_IN','PROGRESS','CHECK_OUT'] as const) {
    await assert.rejects(enqueue(action, 'test-report', ev), /memerlukan internet/);
  }
  await assert.rejects(enqueueGps(ev.latitude, ev.longitude, ev.accuracy), /memerlukan internet/);
  assert.equal(await getQueueLength(), 0);
  const result = await syncQueue();
  assert.equal(result.synced, 0);
  assert.equal(result.dropped, 0);
  assert.equal(result.failed, true);
});

test('Camera watermark uses fixed WIB timestamp and identifies provisional pin for review', () => {
  const timestamp = new Date('2026-12-13T18:30:20Z');
  assert.deepEqual(formatWIBDate(timestamp), { dateStr: '14 DES 2026', timeStr: '01:30:20 WIB' });
  const labels: string[] = [];
  const ctx = {
    drawImage: () => {},
    fillRect: () => {},
    strokeRect: () => {},
    fillText: (label: string) => labels.push(label),
  };
  const canvas = { width: 0, height: 0, getContext: () => ctx };
  const oldDoc = globalThis.document;
  Object.defineProperty(globalThis, 'document', { configurable: true, value: {
    createElement: () => canvas,
  }});
  try {
    const payload: WatermarkPayload = {
      projectName: 'Fixture project', executorName: 'Fixture technician', photoType: 'CHECK_IN',
      latitude: -6.2842, longitude: 106.7285, accuracy: 5, timestamp,
      isWithinRadius: false, distanceMeters: null, provisionalPin: true,
    };
    const output = applyWatermarkToCanvas({ width: 1600, height: 1200 } as HTMLCanvasElement, payload);
    assert.equal(output.width, 800);
    assert.equal(output.height, 600);
    assert.ok(labels.some(l => l.includes('14 DES 2026') && l.includes('01:30:20 WIB')));
    assert.ok(labels.some(l => l.includes('PIN SEMENTARA') && l.includes('TINJAUAN')));
    assert.ok(labels.some(l => l.includes('-6.284200, 106.728500')));
    assert.doesNotMatch(labels.join(' '), /DALAM RADIUS/);
  } finally {
    Object.defineProperty(globalThis, 'document', { configurable: true, value: oldDoc });
  }
});

test('Failed JPEG encoding yields an error, never a fabricated image', async () => {
  const emptyCanvas = { toBlob: (cb: (blob: Blob | null) => void) => cb(null) } as HTMLCanvasElement;
  await assert.rejects(canvasToJpegBlob(emptyCanvas), /Gagal memproses foto/);
});
