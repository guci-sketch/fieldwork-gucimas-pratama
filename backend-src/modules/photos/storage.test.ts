import test from 'node:test';
import assert from 'node:assert/strict';
import { isEvidenceObjectKey, readPhoto, deletePhoto, savePhoto } from './storage.js';

test('AB storage canonical object names only; rejects traversal, URLs, inline evidence and invalid image extensions', async () => {
  const key = '2026-12/00000000-0000-4000-a000-000000000001.webp';
  assert.equal(isEvidenceObjectKey(key), true);
  for (const invalid of ['../.env','/etc/passwd','2026-12/../secret','https://example.invalid/a.webp','data:image/png;base64,AA==','2026-13/00000000-0000-4000-a000-000000000001.webp','2026-12/00000000-0000-4000-a000-000000000001.svg', '2026-12/nope.webp']) {
    assert.equal(isEvidenceObjectKey(invalid), false);
    await assert.rejects(readPhoto(invalid), /Kunci bukti/);
    await assert.rejects(deletePhoto(invalid), /Kunci bukti/);
  }
  await assert.rejects(savePhoto(Buffer.from('test'), '../txt'), /Format foto/);
});
