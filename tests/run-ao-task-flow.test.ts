import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=(path:string)=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const customers=source('src/pages/customers/CustomersPage.tsx');
const dashboard=source('src/widgets/admin/AdminDashboard.tsx');
const bento=source('src/widgets/admin/OperationsAnalyticsBento.tsx');
test('AO all three entry points use scoped customer scheduling and preserve existing row action',()=>{
    assert.match(dashboard,/onCreateTask=\{canCreateTask \? openTaskCreator : undefined\}/);
    assert.match(bento,/onClick=\{onCreateTask\}/);
    assert.match(dashboard,/activeTab === 'reports' && canCreateTask/);
    assert.match(dashboard,/user\.companyId && \(!isSuper \|\| activeCompanyId === user\.companyId\)/);
    assert.match(customers,/taskRequest===`\$\{user\?\.uid\}:\$\{user\?\.companyId\}`/);
    assert.match(customers,/id="customer-create-task"/);
    assert.match(customers,/onScheduleTechnician=\{\(\)=>openSchedule\(c\)\}/);
    assert.match(customers,/customers=\{activeDirectoryCustomers\}/);
});
test('AO assigned/unassigned and tenant enforcement still use existing guarded writer',()=>{
    assert.match(customers,/resolveScheduledExecutor\(executorId, currentScope, loadedScope, new Set\(technicians\.map\(t => t\.id\)\)\)/);
    assert.match(customers,/\.eq\("company_id", companyId\)\.eq\("role", "TEKNISI_LAPANGAN"\)\.eq\("is_active", true\)/);
    assert.match(customers,/executorId: assignedExecutor,\s*expectedCompanyId: customerCompanyId/);
    assert.match(customers,/parseScheduleCoordinates\(latitude, longitude\)/);
    assert.match(customers,/partialFailure \|\| submitInFlight\.current/);
    assert.match(customers,/disabled=\{busy\|\|creationIncomplete\}/);
    assert.match(customers,/onPartialFailure\(\)/);
});
test('AO accessible dialog and explicit customer change; no new recurrence semantics',()=>{
    assert.match(customers,/Dialog\.Title[^>]*>Buat Tugas/);
    assert.match(customers,/onEscapeKeyDown=\{e=>\{if\(busy\)e\.preventDefault\(\);\}\}/);
    assert.match(customers,/onCloseAutoFocus/);
    assert.match(customers,/window\.confirm\("Ganti pelanggan/);
    assert.match(customers,/contractType: "ONE_TIME"/);
    assert.match(customers,/Simpan tugas/);
});
test('AQ clean task UI has a single form, compact optional detail groups and atomic location update',()=>{
    assert.match(customers,/const next = changeAddressPin\(location,value\)/);
    assert.match(customers,/setLocation\(next\)/);
    assert.match(customers,/Alamat berubah\. Titik lama dikosongkan/);
    assert.match(customers,/matchingWarrantyMonths\(customer.warranties,serviceType\)/);
    assert.match(customers,/warrantyMonths,\s*scheduledStartTime/);
    assert.doesNotMatch(customers,/defaultWarrantyMonths|Ringkasan tugas/);
    assert.match(customers,/Detail tambahan/);
    assert.match(customers,/locationExpanded&&<MapPicker/);
});
