import test from 'node:test';
import assert from 'node:assert/strict';
import { createZipArchiveBlob } from './zipArchive';
test('standard ZIP includes each synthetic entry and manifest; empty archives denied',async()=>{
 const b=createZipArchiveBlob([{filename:'QA.png',data:new Uint8Array([1,2,3]),modifiedAt:new Date('2026-12-14')},{filename:'MANIFEST.txt',data:new TextEncoder().encode('1 photo'),modifiedAt:new Date('2026-12-14')}]);
 const bytes=Buffer.from(await b.arrayBuffer());
 assert.equal(bytes.readUInt32LE(0),0x04034b50); assert.equal(bytes.readUInt32LE(bytes.length-22),0x06054b50);
 assert.equal(bytes.readUInt16LE(bytes.length-12),2);
 assert.ok(bytes.includes('QA.png')); assert.ok(bytes.includes('MANIFEST.txt'));
 assert.throws(()=>createZipArchiveBlob([]));
});
