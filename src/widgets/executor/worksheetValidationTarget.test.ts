import { test } from 'node:test';
import assert from 'node:assert/strict';
import { worksheetValidationTarget } from './worksheetValidationTarget';
import { REQUIRED_WORK_PHOTOS_MESSAGE } from '@/shared/utils/galleryPhoto';
import { PIC_PHONE_ERROR, PIC_ROLE_ERROR } from '@/shared/utils/picContact';

test('worksheet errors distinguish actionable fields and upstream failures', () => {
  assert.equal(worksheetValidationTarget(REQUIRED_WORK_PHOTOS_MESSAGE), 'worksheet-work-photos');
  assert.equal(worksheetValidationTarget(PIC_PHONE_ERROR), 'worksheet-pic-phone');
  assert.equal(worksheetValidationTarget(PIC_ROLE_ERROR), 'worksheet-pic-role-custom');
  assert.equal(worksheetValidationTarget('Pilih minimal satu area yang benar-benar diperiksa.'), 'worksheet-area-title');
  assert.equal(worksheetValidationTarget('Pilih hasil inspeksi: ada temuan atau tidak ditemukan hama.'), 'worksheet-findings-title');
  assert.equal(worksheetValidationTarget('Isi bahan dan dosis aktual. Jika tanpa bahan kimia, tuliskan secara eksplisit.'), 'worksheet-chemical-name');
  assert.equal(worksheetValidationTarget('Laporan belum dapat dipastikan tersimpan.'), null);
});
