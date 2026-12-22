import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

test('release marker is identical for static artifact, HTML and backend, uncached', () => {
  const release = JSON.parse(readFileSync('public/fieldwork-release.json', 'utf8')).release;
  assert.equal(release, 'RUN-AE-20261222');
  assert.ok(readFileSync('index.html', 'utf8').includes('name="fieldwork-release" content="' + release + '"'));
  assert.ok(readFileSync('backend-src/app.ts', 'utf8').includes("release: '" + release + "'"));
  const config = JSON.parse(readFileSync('vercel.json', 'utf8'));
  assert.ok(config.headers.some((rule: any) => rule.source === '/fieldwork-release.json' && rule.headers.some((header: any) => header.key === 'Cache-Control' && header.value === 'no-store')));
});
