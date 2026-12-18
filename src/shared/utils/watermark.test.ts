import test from 'node:test';
import assert from 'node:assert/strict';
import { formatWIBDate } from './watermark';

test('watermark converts UTC to Jakarta time including day and year boundaries', () => {
  assert.deepEqual(formatWIBDate(new Date('2026-12-31T17:05:09.000Z')), {
    dateStr: '01 JAN 2027', timeStr: '00:05:09 WIB',
  });
  assert.deepEqual(formatWIBDate(new Date('2026-12-09T07:35:10.000Z')), {
    dateStr: '09 DES 2026', timeStr: '14:35:10 WIB',
  });
});
