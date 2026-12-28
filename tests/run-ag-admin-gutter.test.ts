import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';

const admin = readFileSync(new URL('../src/widgets/admin/AdminDashboard.tsx', import.meta.url), 'utf8');
const header = readFileSync(new URL('../src/widgets/common/Header.tsx', import.meta.url), 'utf8');
const layout = readFileSync(new URL('../src/widgets/common/AppLayout.tsx', import.meta.url), 'utf8');

test('AG01 one fluid admin shell across all tabs, retains AF responsive gutter', () => {
  assert.equal((admin.match(/data-testid="admin-content-shell"/g) || []).length, 1);
  assert.match(admin, /data-testid="admin-content-shell" className="space-y-6 w-full min-w-0 max-w-none p-3 sm:p-4 lg:px-5 lg:py-4"/);
  assert.doesNotMatch(admin, /max-w-7xl/);
  for (const tab of ['dashboard','reports','tracking','customers','approval','templates']) {
    assert.ok(admin.includes("activeTab === '" + tab + "'"), tab);
  }
  assert.match(admin, /data-app-tour="tracking-mode-switcher"/);
  assert.match(admin, /data-app-tour="tracking-map-panel"/);
  assert.match(admin, /w-full max-w-2xl p-6 space-y-6/);
});

test('AG01 title and page share responsive horizontal spacing; sidebar offsets preserved', () => {
  assert.match(header, /sticky top-0 z-40 px-3 sm:px-4 lg:px-5 flex items-center/);
  assert.match(header, /w-full min-w-0 flex items-center justify-between gap-4/);
  assert.doesNotMatch(header, /max-w-\[1510px\]/);
  assert.match(layout, /isPinnedDesktop \? 'xl:pl-\[252px\]' : 'xl:pl-\[64px\]'/);
  assert.match(layout, /isPinnedDesktop \? 'xl:ml-\[252px\]' : 'xl:ml-\[64px\]'/);
});
