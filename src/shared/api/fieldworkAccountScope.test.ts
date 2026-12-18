import test from 'node:test';
import assert from 'node:assert/strict';
import { canManageFieldworkAccount, scopeFieldworkAccounts } from './fieldworkAccountScope';
const admin = { role: 'ADMIN', uid: 'a', companyId: 'tenant-a', isActive: true };
const tech = { id: 't', role: 'TEKNISI_LAPANGAN', company_id: 'tenant-a' };
test('RUN-O: Fieldwork roster includes only its two roles in its tenant', () => {
  const rows = [tech, { id:'a',role:'ADMIN',company_id:'tenant-a' }, ...['MARKETING','INVENTORY','SUPERADMIN','MASTER_SUPER_ADMIN'].map(role=>({id:role,role,company_id:'tenant-a'})),{...tech,id:'other',company_id:'tenant-b'}];
  assert.deepEqual(scopeFieldworkAccounts(rows,'tenant-a').map(r=>r.id), ['t','a']);
});
test('RUN-O: Fieldwork management guard denies other roles, other tenant, inactive and self', () => {
  assert.equal(canManageFieldworkAccount(admin,tech),true);
  for(const target of [{...tech,role:'MARKETING'},{...tech,role:'INVENTORY'},{...tech,role:'ADMIN'},{...tech,role:'SUPERADMIN'},{...tech,company_id:'tenant-b'},{...tech,id:'a'}]) assert.equal(canManageFieldworkAccount(admin,target),false);
  assert.equal(canManageFieldworkAccount({...admin,isActive:false},tech),false);
  assert.equal(canManageFieldworkAccount({...admin,role:'TEKNISI_LAPANGAN'},tech),false);
});
