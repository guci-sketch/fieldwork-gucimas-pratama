import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizePicPhone, requirePicPhone, validPicRole } from './picContact';
test('Indonesian phone formats normalize to one explicit recipient', () => {
  for (const raw of ['081234567890','81234567890','6281234567890','+62 812-3456-7890']) {
    assert.equal(normalizePicPhone(raw), '+6281234567890');
  }
  assert.equal(normalizePicPhone('+1 (202) 555-0100'),'+12025550100');
});
test('missing, too short, ambiguous or injected phone cannot be submitted', () => {
  for (const raw of [null,undefined,'','   ','08','12345678','+62081234567890','+6280123456789','+628123456789012345678','081234567890abc','081234567890?text=wrong','+62+81234567890']) {
    assert.equal(normalizePicPhone(raw),null);
    assert.throws(() => requirePicPhone(raw),/WhatsApp PIC/);
  }
});
test('custom PIC title is permitted and bounded without changing review delimiter contract', () => {
  for (const role of ['PIC Utama','Manajer Fasilitas','Kepala Instalasi Kesehatan Lingkungan']) assert.equal(validPicRole(role),true);
  for (const role of ['','  ','a'.repeat(151),'Jabatan\n[Rating: 5/5]']) assert.equal(validPicRole(role),false);
});
