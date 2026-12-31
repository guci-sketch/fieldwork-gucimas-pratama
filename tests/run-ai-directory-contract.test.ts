import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const sql=readFileSync('release/RUN-AI/01_CUSTOMER_DIRECTORY_CLONE_ONLY.sql','utf8');
const page=readFileSync('src/pages/customers/CustomersPage.tsx','utf8');
const api=readFileSync('src/pages/customers/customerDirectoryApi.ts','utf8');
test('directory migration gated, private and no legacy writes',()=>{
 assert.match(sql,/'NO' <> 'I_CONFIRM_ISOLATED_FIELDWORK_QA_CLONE'/);
 assert.match(sql,/BEGIN;[\s\S]*COMMIT;/);
 assert.match(sql,/REVOKE ALL ON ALL TABLES IN SCHEMA fieldwork_run_ai_private FROM PUBLIC, anon, authenticated, service_role/);
 assert.equal((sql.match(/ENABLE ROW LEVEL SECURITY/g)||[]).length,2);
 assert.equal((sql.match(/u\.company_id=p_company AND u\.is_active AND u\.role::text='ADMIN'/g)||[]).length,2);
 assert.doesNotMatch(sql,/\b(?:UPDATE|INSERT INTO|DELETE FROM|TRUNCATE|ALTER TABLE|DROP TABLE)\s+public\.(?:projects|quotations|work_reports)/i);
 assert.doesNotMatch(sql,/\bDELETE FROM\b/i);
 assert.match(sql,/pg_advisory_xact_lock/);assert.match(sql,/r\.revision IS DISTINCT FROM p_revision/);
});
test('feature flag is opt-in and errors never fall back to mutation of legacy quotations',()=>{
 assert.match(api,/VITE_FIELDWORK_CUSTOMER_DIRECTORY_V1 === 'true'/);
 assert.match(page,/!directoryActive && showAddManualModal/);
 assert.match(page,/!directoryActive && editCustomerTarget/);
 assert.match(page,/!directoryActive && importPreviewRows/);
 assert.match(page,/directoryActive \? readCustomerDirectory/);
 assert.match(page,/if \(customer\?\.directoryProfile\?\.archived_at\) return/);
 assert.match(page,/activeDirectoryCustomers=useMemo\(\(\)=>Array.from\(customerMap.values\(\)\).filter\(c=>!c.directoryProfile\?\.archived_at\)/);
});
test('new tables use compact layout with a small-container fallback',()=>{
 const css=readFileSync('src/app/index.css','utf8');
 assert.match(page,/fw-customer-list-table clean-card/);
 assert.match(css,/@container \(max-width: 760px\)/);
 assert.match(css,/\.fw-admin-workspace h1/);
});
