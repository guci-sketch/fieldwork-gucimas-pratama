import test from 'node:test';
import assert from 'node:assert/strict';
import type { DocumentationPhoto, WorkReport } from '@/entities/types';
import { buildArchivePhotoEntries, detectArchivePhotoExtension, prepareRawPhotoArchive } from './photoArchiveFiles';

// Synthetic signatures plus sentinel bytes: the archives must preserve every byte.
// These are format-header fixtures, not full decodable images.
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x31, 0x42, 0xff, 0xd9]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x42, 0x43]);
const WEBP = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x06, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x44, 0x45]);
const GIF = new TextEncoder().encode('GIF89a\x01\x02');
const UNKNOWN = new TextEncoder().encode('<html>not an image</html>');

function photo(id: string, type: DocumentationPhoto['photoType'], extra: Partial<DocumentationPhoto> = {}): DocumentationPhoto {
  return {
    id, photoType: type, latitude: 0, longitude: 0, accuracy: 0, distanceToProject: 0,
    isWithinRadius: true, capturedAt: '2026-12-15T18:00:00Z', metadata: {}, url: `/api/photos/${id}/file`, ...extra,
  };
}

function report(id: string, photos: DocumentationPhoto[], extra: Partial<WorkReport> = {}): WorkReport {
  return {
    id, projectName: 'Nama Proyek', clientName: 'PT ../A: & B', executorName: 'Teknisi / Éka',
    photos, createdAt: '2026-12-15T09:00:00Z', ...extra,
  } as WorkReport;
}

async function readLocalZipRecords(blob: Blob): Promise<Map<string, Buffer>> {
  const buf = Buffer.from(await blob.arrayBuffer());
  const records = new Map<string, Buffer>();
  let offset = 0;
  while (buf.readUInt32LE(offset) === 0x04034b50) {
    const method = buf.readUInt16LE(offset + 8);
    const size = buf.readUInt32LE(offset + 18);
    const nameLen = buf.readUInt16LE(offset + 26);
    const extraLen = buf.readUInt16LE(offset + 28);
    const filename = buf.subarray(offset + 30, offset + 30 + nameLen).toString('utf8');
    const dataOffset = offset + 30 + nameLen + extraLen;
    assert.equal(method, 0, 'ZIP stores original bytes');
    assert.ok(!records.has(filename), 'ZIP names are unique');
    records.set(filename, buf.subarray(dataOffset, dataOffset + size));
    offset = dataOffset + size;
  }
  assert.equal(buf.readUInt32LE(offset), 0x02014b50, 'central directory follows stored records');
  assert.equal(buf.readUInt32LE(buf.length - 22), 0x06054b50, 'ZIP EOCD exists');
  assert.equal(buf.readUInt16LE(buf.length - 12), records.size, 'entry count matches end record');
  return records;
}

test('preview never guesses an extension for opaque source URLs; stems are safe, sorted and unique', () => {
  const before = photo('before', 'PROGRESS', { photoTag: 'BEFORE', metadata: { source: 'GALLERY' } });
  const after = photo('after', 'CHECK_OUT');
  const checkin = photo('checkin', 'CHECK_IN');
  const purged = photo('purged', 'PROGRESS', { purgedAt: '2026-12-16T02:00:00Z' });
  const first = report('one', [after, before, checkin, purged]);
  const second = report('two', [checkin], { clientName: 'pt A B', executorName: 'teknisi E\u0301ka' });
  const entries = buildArchivePhotoEntries([first, second]);
  assert.deepEqual(entries.map(e => e.photo.id), ['checkin', 'before', 'after', 'checkin']);
  assert.deepEqual(entries.map(e => e.baseFilename), [
    '2026-12-16_PT-A-B_Teknisi-Éka_CHECK-IN_01',
    '2026-12-16_PT-A-B_Teknisi-Éka_PROGRES-AWAL-GALERI_02',
    '2026-12-16_PT-A-B_Teknisi-Éka_CHECK-OUT_03',
    '2026-12-16_pt-A-B_teknisi-Éka_CHECK-IN_01_2',
  ]);
  assert.ok(entries.every(e => !/[.<>:"/\\|?*]/.test(e.baseFilename)), 'no path segments or guessed extension');
  assert.deepEqual(buildArchivePhotoEntries([first, second]), entries, 'same selection produces same preview');

  const [longName] = buildArchivePhotoEntries([report('long', [checkin], { clientName: '測'.repeat(100), executorName: '驗'.repeat(100) })]);
  assert.ok(Buffer.byteLength(`${longName.baseFilename}.webp`, 'utf8') < 255);
  assert.deepEqual(first.photos.map(p => p.id), ['after', 'before', 'checkin', 'purged'], 'source rows are not mutated');
});

test('actual binary signatures select JPEG, PNG, WebP, GIF; unknown bytes are not relabelled', () => {
  assert.equal(detectArchivePhotoExtension(JPEG), 'jpg');
  assert.equal(detectArchivePhotoExtension(PNG), 'png');
  assert.equal(detectArchivePhotoExtension(WEBP), 'webp');
  assert.equal(detectArchivePhotoExtension(GIF), 'gif');
  assert.equal(detectArchivePhotoExtension(UNKNOWN), null);
  assert.equal(detectArchivePhotoExtension(new Uint8Array([0xff, 0xd8])), null);
  assert.equal(detectArchivePhotoExtension(new TextEncoder().encode('RIFF0000WAVE')), null);
});

test('mixed JPEG/PNG/WebP/GIF ZIP preserves raw bytes, uses resolved preview stem names and exact manifest paths', async () => {
  const source = report('one', [photo('jpg', 'CHECK_IN'), photo('png', 'PROGRESS'), photo('webp', 'PROGRESS'), photo('gif', 'CHECK_OUT')]);
  const entries = buildArchivePhotoEntries([source]);
  const blobs = new Map([
    ['jpg', new Blob([JPEG], { type: 'image/jpeg' })],
    ['png', new Blob([PNG], { type: 'image/png' })],
    // Missing or misleading MIME must not affect the extension of the real bytes.
    ['webp', new Blob([WEBP], { type: 'image/jpeg' })],
    ['gif', new Blob([GIF], { type: '' })],
  ]);
  const result = await prepareRawPhotoArchive(entries, async p => blobs.get(p.id) || null);
  assert.equal(result.totalPhotos, 4);
  assert.equal(result.totalReports, 1);
  assert.equal(result.blob.type, 'application/zip');
  const records = await readLocalZipRecords(result.blob);
  const expected = entries.map(e => `${e.baseFilename}.${e.photo.id}`);
  assert.deepEqual([...records.keys()], [...expected, '_DAFTAR_FOTO_LAPORAN.txt']);
  assert.deepEqual(records.get(expected[0]), Buffer.from(JPEG));
  assert.deepEqual(records.get(expected[1]), Buffer.from(PNG));
  assert.deepEqual(records.get(expected[2]), Buffer.from(WEBP));
  assert.deepEqual(records.get(expected[3]), Buffer.from(GIF));
  const manifest = records.get('_DAFTAR_FOTO_LAPORAN.txt')!.toString('utf8');
  for (const name of expected) assert.ok(manifest.includes(`${name} | Pelanggan:`));
  assert.ok(!manifest.includes(`${entries[2].baseFilename}.jpg`));
  assert.match(manifest, /Total Foto Raw\s*: 4 file/);
  assert.match(manifest, /Foto asli tetap disimpan/);
  assert.deepEqual(entries, buildArchivePhotoEntries([source]), 'download leaves preview unchanged');
});

test('unknown or unreadable formats abort the entire archive instead of yielding partial or fake files', async () => {
  const entries = buildArchivePhotoEntries([report('one', [photo('first', 'CHECK_IN'), photo('second', 'CHECK_OUT')])]);
  const known = new Blob([JPEG], { type: 'image/jpeg' });
  await assert.rejects(prepareRawPhotoArchive(entries, async p => p.id === 'first' ? known : new Blob([UNKNOWN], { type: 'image/jpeg' })), /Format.*tidak didukung/);
  await assert.rejects(prepareRawPhotoArchive(entries, async p => p.id === 'first' ? known : null), /gagal dibaca/);
  await assert.rejects(prepareRawPhotoArchive(entries, async () => new Blob([])), /gagal dibaca/);
  await assert.rejects(prepareRawPhotoArchive([], async () => known), /Tidak ada foto raw/);
});

test('scope switch cancels archive assembly before reading any more evidence', async () => {
  const entries = buildArchivePhotoEntries([report('one', [photo('first', 'CHECK_IN'), photo('second', 'CHECK_OUT')])]);
  let current = true;
  const requested: string[] = [];
  await assert.rejects(prepareRawPhotoArchive(entries, async p => {
    requested.push(p.id);
    current = false;
    return new Blob([JPEG]);
  }, () => current), /Sesi atau perusahaan aktif berubah/);
  assert.deepEqual(requested, ['first']);
});

test('RUN-AF internal archive preserves all eight original photo entries and manifest', async () => {
  const photos = [
    photo('check-in','CHECK_IN'),
    ...(['BEFORE',null,null,null,null,'AFTER'] as const).map((photoTag,i)=>photo('work-'+i,'PROGRESS',{photoTag})),
    photo('check-out','CHECK_OUT'),
  ];
  const entries=buildArchivePhotoEntries([report('af-eight',photos)]);
  assert.equal(entries.length,8);
  assert.equal(entries.filter(e=>e.photo.photoType==='PROGRESS').length,6);
  const bytesById=new Map(photos.map((p,i)=>[p.id,Uint8Array.from([...PNG,i])]));
  const archive=await prepareRawPhotoArchive(entries,async p=>new Blob([bytesById.get(p.id)!]));
  assert.equal(archive.totalPhotos,8);
  const records=await readLocalZipRecords(archive.blob);
  assert.equal(records.size,9);
  for(const e of entries) assert.deepEqual(records.get(e.baseFilename+'.png'),Buffer.from(bytesById.get(e.photo.id)!));
  assert.ok([...records.keys()].some(name=>name.includes('CHECK-IN')));
  assert.ok([...records.keys()].some(name=>name.includes('CHECK-OUT')));
  assert.ok(records.has('_DAFTAR_FOTO_LAPORAN.txt'));
});
