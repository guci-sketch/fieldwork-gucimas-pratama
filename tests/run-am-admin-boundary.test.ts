import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const admin = readFileSync('src/widgets/admin/AdminDashboard.tsx', 'utf8');
const navigation = admin.slice(admin.indexOf('const ALL_ITEMS'), admin.indexOf('// Petakan alias tab lama'));

test('AM integration: only a Tim & Akun subview, no new sidebar route', () => {
  assert.match(navigation, /id: 'approval'\s*,\s*label: 'Tim & Akun'/);
  assert.doesNotMatch(navigation, /Evaluasi Kinerja|TechnicianPerformancePanel|performanceScope/);
  assert.equal((admin.match(/<TechnicianPerformancePanel\b/g) || []).length, 1);
  assert.match(admin, /activeTab === 'approval' && canOpenPerformance/);
  assert.match(admin, /activeTab === 'approval' && !showPerformance/);
  assert.match(admin, /\[performanceScope, setPerformanceScope\] = useState<string \| null>\(null\)/);
});
test('AM integration: strict active ADMIN and own company, lazy mounted scope', () => {
  assert.match(admin, /canOpenPerformance = user\?\.role === 'ADMIN' && user\.isActive && Boolean\(user\.companyId\)/);
  assert.match(admin, /showPerformance = canOpenPerformance && activeTab === 'approval' && performanceScope === dashboardScope/);
  assert.match(admin, /showPerformance && user\?\.companyId && \(\s*<TechnicianPerformancePanel key=\{dashboardScope\} companyId=\{user\.companyId\}\s*actorId=\{user\.uid\} refreshKey=\{performanceRefresh\}/);
});
test('AM integration: account guide and refresh path remain available', () => {
  assert.match(admin, /if \(showPerformance\) \{\s*setPerformanceRefresh\(value => value \+ 1\);\s*return;\s*\}/);
  assert.match(admin, /if \(activeTab === 'approval' \|\| activeTab === 'executors'\) \{\s*void loadAdminUsers\(\)/);
  assert.match(admin, /onNavigateTab=\{tabId => \{\s*setCameFromDashboard\(false\);\s*setPerformanceScope\(null\);/);
  for (const target of ['approval-create-form', 'approval-invite-card', 'approval-user-list']) assert.ok(admin.includes(target));
});
