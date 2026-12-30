import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read=(name:string)=>readFileSync(name,'utf8');
test('AJ overlay only scopes Admin presentation; direct report detail and technician bundle remain independent',()=>{
  const admin=read('src/shared/api/admin.ts');
  assert.match(admin,/useAuthStore\.getState\(\)\.user\?\.role !== 'ADMIN'\) return \{report_ids: \[\], project_ids: \[\]\}/);
  assert.match(admin,/withoutArchivedIds\(q\.eq\('company_id', companyId\), hidden\.report_ids\)/);
  assert.match(admin,/withoutArchivedIds\(baseQuery, hidden\.report_ids\)/);
  assert.match(admin,/withoutArchivedIds\(q, hidden\.project_ids\)/);
  assert.match(admin,/const scope = await requireAdminReportScope\(id\);\s*const report = await fetchWorkReport\(id\);/);
  assert.doesNotMatch(read('src/shared/api/workReports.ts'),/readQaHiddenIds|withoutArchivedIds/);
  assert.doesNotMatch(read('src/shared/api/quotationService.ts'),/readQaHiddenIds|withoutArchivedIds/);
});
test('deployment keeps feature flags off until SQL and role-runtime proof',()=>{
  const env=read('.env.example');
  assert.match(env,/^VITE_FIELDWORK_CUSTOMER_DIRECTORY_V1=false$/m);
  assert.match(env,/^VITE_FIELDWORK_QA_CLEANUP_V1=false$/m);
  for (const k of ['VITE_FIELDWORK_DEMO_ADMIN_PASSWORD','VITE_FIELDWORK_DEMO_TECH_PASSWORD','SUPABASE_SERVICE_ROLE_KEY','DATABASE_URL']) {
    assert.match(env,new RegExp('^'+k+'=$','m'));
  }
});
