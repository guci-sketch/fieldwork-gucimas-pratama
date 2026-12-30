import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// Source-wiring checks: the former shared FULL_SIDEBAR_MENU is no longer in
// this repo. ERP menu modules are not a requirement of the thesis application.
const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8')
const admin = read('../src/widgets/admin/AdminDashboard.tsx')
const field = read('../src/widgets/executor/ExecutorHome.tsx')
const shell = read('../src/app/App.tsx')

test('Thesis admin sidebar: six core operational menu IDs plus flag-gated QA cleanup and role filter', () => {
  const segment = admin.split('const ALL_ITEMS:')[1]?.split('// Petakan alias tab lama')[0]
  assert.ok(segment, 'Admin sidebar source not found')
  const ids = [...segment.matchAll(/\bid:\s*'([^']+)'/g)].map(m => m[1])
  assert.deepEqual(ids.filter(id => id !== 'qa-cleanup'), ['dashboard','reports','tracking','customers','approval','templates'])
  assert.deepEqual(ids, ['dashboard','reports','tracking','customers','approval','qa-cleanup','templates'])
  assert.match(segment, /\.\.\.\(qaCleanupEnabled \? \[\{\s*id: 'qa-cleanup' as const,[\s\S]*?roles: \['ADMIN'\][\s\S]*?\}\] : \[\]\)/)
  assert.match(admin, /activeTab === 'qa-cleanup' && qaCleanupEnabled && user\?\.role === 'ADMIN'/)
  assert.equal(new Set(ids).size, ids.length)
  const blocks = [...segment.matchAll(/roles:\s*\[([^\]]+)\]/g)]
  assert.equal(blocks.length, ids.length)
  for (const match of blocks) {
    assert.match(match[1], /'ADMIN'/)
    assert.doesNotMatch(match[1], /'TEKNISI_LAPANGAN'/)
  }
  assert.match(admin, /ALL_ITEMS\.filter\(i => user && i\.roles\.includes\(user\.role\)\)/)
})

test('Thesis field navigation: yesterday, today, tomorrow, archive', () => {
  const ids = [...field.matchAll(/\{ id: '(yesterday|today|tomorrow|archive)', label: '[^']+', count: categorizedProjects\.\w+\.length \}/g)].map(m => m[1])
  assert.deepEqual(ids, ['yesterday','today','tomorrow','archive'])
  assert.match(shell, /user\.role === 'TEKNISI_LAPANGAN'\)\s*\{\s*return <TechnicianGpsGate\b[^>]*><ExecutorHome \/><\/TechnicianGpsGate>/)
  assert.match(shell, /user\.role === 'ADMIN'\) return <AdminDashboard \/>/)
})

test.skip('Legacy ten-module ERP and Marketing/Inventory sidebar matrix — separate Guci-App repository')
