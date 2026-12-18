import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { TechnicianGpsGate } from './TechnicianGpsGate';
test('entry gate initial render blocks dashboard content, supports exit, no skip', () => {
  const html = renderToStaticMarkup(<TechnicianGpsGate onLogout={async () => {}}><div>PRIVATE_DASHBOARD</div></TechnicianGpsGate>);
  assert.match(html,/Memeriksa lokasi/);
  assert.match(html,/Keluar akun/);
  assert.doesNotMatch(html,/PRIVATE_DASHBOARD|Nanti Saja/);
});
