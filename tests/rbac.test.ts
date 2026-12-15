import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { ADMIN_ROLES, FIELD_ROLES } from '../backend-src/types.ts'
import { DB_ROLES, isUserRole, isAdminOrAbove, isMasterSuperAdmin, isDirectorUser } from '../src/shared/lib/roles.ts'
import { isAssignedTechnician } from '../src/shared/utils/taskAccess.ts'

// Former rbacEngine permission identifiers are absent; the current app uses
// route roles and RLS. This suite verifies local gates, not live RLS.
test('Thesis API role sets separate administrator and field technician', () => {
  assert.ok(ADMIN_ROLES.includes('ADMIN'))
  assert.ok(!ADMIN_ROLES.includes('TEKNISI_LAPANGAN'))
  assert.deepEqual(FIELD_ROLES,['TEKNISI_LAPANGAN'])
  for (const role of ['MARKETING','INVENTORY','MASTER_SUPER_ADMIN'] as const) assert.ok(!ADMIN_ROLES.includes(role))
  assert.equal(isAdminOrAbove('ADMIN'),true)
  assert.equal(isAdminOrAbove('TEKNISI_LAPANGAN'),false)
})

test('Shared database role enumeration preserves owner boundaries and no obsolete SUPERVISOR', () => {
  for (const role of DB_ROLES) assert.equal(isUserRole(role),true)
  assert.equal(isUserRole('SUPERVISOR'),false)
  assert.equal(isUserRole(undefined),false)
  assert.equal(isMasterSuperAdmin('MASTER_SUPER_ADMIN'),true)
  assert.equal(isMasterSuperAdmin('SUPERADMIN'),false)
  assert.equal(isDirectorUser({role:'ADMIN',email:'director@example.test'}),false)
})

test('Thesis shell exposes only Admin and Technician screens, routes other roles to explicit denial', () => {
  const shell = readFileSync(new URL('../src/app/App.tsx', import.meta.url),'utf8')
  assert.match(shell,/status === 'unauthenticated' \|\| !user/)
  assert.match(shell,/user\.role === 'TEKNISI_LAPANGAN'/)
  assert.match(shell,/user\.role === 'ADMIN'\) return <AdminDashboard \/>/)
  // The denial remains explicit after the Indonesian copy revision.
  assert.ok(shell.includes('Akses tidak tersedia'))
  assert.ok(shell.includes('Fieldwork hanya mendukung Admin Operasional dan Teknisi Lapangan. Gunakan aplikasi ERP untuk peran lainnya.'))
  assert.match(shell,/role="alert"/)
  assert.doesNotMatch(shell,/if \(user\.role === '(?:MARKETING|INVENTORY|SUPERADMIN|MASTER_SUPER_ADMIN|SUPERVISOR)'\)/)
})

test('Field display scope: executor, designated team member, unrelated or manual-id member', () => {
  const report = {executorId:'primary',executorRole:'TEKNISI_LAPANGAN' as const,teamMembers:[{id:'assigned',name:'QA teammate',isManual:false},{id:'manual',name:'QA manual',isManual:true}]}
  assert.equal(isAssignedTechnician(report,'primary'),true)
  assert.equal(isAssignedTechnician(report,'assigned'),true)
  assert.equal(isAssignedTechnician(report,'manual'),false)
  assert.equal(isAssignedTechnician(report,'unrelated'),false)
  assert.equal(isAssignedTechnician({...report,executorRole:'ADMIN'},'assigned'),false)
})

test.skip('Legacy ERP Marketing/Inventory/Supervisor fine-grained permission matrix — not a thesis route or permission model')
