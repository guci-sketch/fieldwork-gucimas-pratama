import test from 'node:test';
import assert from 'node:assert/strict';
import { signatureImageSource } from './storedSignatureImage';
import { prepareSignatureForPdf } from './pdfSignature';

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aL1sAAAAASUVORK5CYII=';
const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="110" viewBox="0 0 320 110"><rect width="320" height="110" fill="#ffffff"/><path d="M1 1L9 9" stroke="#012d1d" stroke-width="3.2" stroke-linecap="round"/><text x="160" y="102">A &amp; B</text></svg>';
const svgUrl = (value: string) => 'data:image/svg+xml;utf8,' + encodeURIComponent(value);
const svgBase64 = (value: string) => 'data:image/svg+xml;base64,' + Buffer.from(value).toString('base64');

test('Stored signature allowlist preserves current raster evidence and passive legacy SVG', () => {
  assert.equal(signatureImageSource(PNG), PNG);
  assert.equal(signatureImageSource(svgUrl(svg)), svgUrl(svg));
  assert.equal(signatureImageSource(svgBase64(svg)), svgBase64(svg));
  assert.equal(signatureImageSource('data:image/svg+xml,' + encodeURIComponent(svg)), 'data:image/svg+xml,' + encodeURIComponent(svg));
  const jpeg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAACAAIDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD3+iiigD//2Q==';
  assert.equal(signatureImageSource(jpeg), jpeg);
  const webp = 'data:image/webp;base64,UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoCAAIAAUAmJaQAA3AA/vz0AAA=';
  assert.equal(signatureImageSource(webp), webp);
});

test('Remote and malformed signature data cannot enter image loader', async () => {
  let rasterizations = 0;
  const rasterize = async () => { rasterizations++; return PNG; };
  const rejected = [
    'https://invalid.example/path?signature=secret', 'blob:https://invalid.example/id', '/uploads/signature.png',
    '//invalid.example/signature.png', 'javascript:alert(0)', 'data:text/html;base64,AAA=',
    'data:image/png;base64,', 'data:image/png;base64,AAAA', 'data:image/png;base64,%%%',
    'data:image/jpeg;base64,iVBORw0KGgo=', 'data:image/svg+xml,%bad',
    svgUrl('<svg><script>alert(0)</script></svg>'),
    svgUrl('<svg><image href="https://invalid.example/resource"/></svg>'),
    svgBase64('<svg><path d="M1 1L2 2" stroke="url(https://invalid.example/r)" /></svg>'),
    svgUrl('<svg><path fill="u&#114;l(https://invalid.example/r)" /></svg>'),
    svgUrl('<svg><style>@import "https://invalid.example/r";</style></svg>'),
    svgUrl('<!DOCTYPE svg [<!ENTITY external SYSTEM "https://invalid.example/r">]><svg><text>&external;</text></svg>'),
    svgUrl('<svg onload="evil()"></svg>'),
    svgUrl('<svg><foreignObject /></svg>'),
    svgUrl('<svg><path></svg>'),
  ];
  for (const raw of rejected) {
    assert.equal(signatureImageSource(raw), null);
    await assert.rejects(prepareSignatureForPdf(raw, rasterize), /^Error: Tanda tangan tersimpan belum dapat dibaca\.$/);
  }
  assert.equal(rasterizations, 0);
  assert.equal(await prepareSignatureForPdf(undefined, rasterize), undefined);
  assert.equal(await prepareSignatureForPdf('  ', rasterize), undefined);
  assert.equal(await prepareSignatureForPdf(PNG, rasterize), PNG);
  assert.equal(rasterizations, 0);
});

test('Accepted local SVG is rasterized to a local PNG only, bad rasterization is an explicit error', async () => {
  const source = svgUrl(svg);
  assert.equal(await prepareSignatureForPdf(source, async (value, mime, maxDim) => {
    assert.equal(value, source);
    assert.equal(mime, 'image/png');
    assert.equal(maxDim, 640);
    return PNG;
  }), PNG);
  for (const failure of [undefined, 'https://invalid.example/image.png', 'data:image/png;base64,AAAA', source]) {
    await assert.rejects(prepareSignatureForPdf(source, async () => failure), /Tanda tangan tersimpan belum dapat dibaca/);
  }
});
