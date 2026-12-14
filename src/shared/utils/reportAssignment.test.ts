import test from 'node:test';
import assert from 'node:assert/strict';
import { isActiveTechnicianForCompany, readyReportAssignment, resolveNewReportExecutor, resolveReconciledExecutor, resolveProjectCompanyId, resolveScheduledExecutor, UNASSIGNED_TASK_OPTION } from './reportAssignment';
test('admin must explicitly choose active technician or null; blank is not unassigned', () => {
  const admin = {uid:'admin',role:'ADMIN'};
  assert.throws(() => resolveNewReportExecutor(undefined, admin));
  assert.throws(() => resolveNewReportExecutor('', admin));
  assert.throws(() => resolveNewReportExecutor(' tech ', admin));
  assert.equal(resolveNewReportExecutor(null, admin),null);
  assert.equal(resolveNewReportExecutor('tech',admin),'tech');
});
test('technician-created own task cannot be unassigned or sent to another technician', () => {
  const tech = {uid:'tech',role:'TEKNISI_LAPANGAN'};
  assert.equal(resolveNewReportExecutor(undefined,tech),'tech');
  assert.equal(resolveNewReportExecutor('tech',tech),'tech');
  assert.throws(() => resolveNewReportExecutor(null,tech));
  assert.throws(() => resolveNewReportExecutor('other-tech',tech));
  assert.throws(() => resolveNewReportExecutor('',tech));
});
test('other roles cannot silently create unassigned tasks', () => {
  assert.throws(() => resolveNewReportExecutor(null,{uid:'m',role:'MARKETING'}));
  assert.equal(resolveNewReportExecutor('tech',{uid:'m',role:'MARKETING'}),'tech');
  assert.throws(() => resolveNewReportExecutor('tech',{uid:'i',role:'INVENTORY'}));
});
test('only MASTER_SUPER_ADMIN can select a different company', () => {
  assert.equal(resolveProjectCompanyId({companyId:'a',role:'ADMIN'},'b'),'a');
  assert.equal(resolveProjectCompanyId({companyId:'a',role:'SUPERADMIN'},'b'),'a');
  assert.equal(resolveProjectCompanyId({companyId:'a',role:'TEKNISI_LAPANGAN'},'b'),'a');
  assert.equal(resolveProjectCompanyId({companyId:'a',role:'MASTER_SUPER_ADMIN'},'b'),'b');
  assert.equal(resolveProjectCompanyId(null,'b'),null);
});
test('schedule assignment uses only a current active roster and explicit unassigned choice', () => {
  const ids = new Set(['tech-1']);
  assert.equal(resolveScheduledExecutor('tech-1','admin-a','admin-a',ids),'tech-1');
  assert.equal(resolveScheduledExecutor(UNASSIGNED_TASK_OPTION,'admin-a','admin-a',new Set()),null);
  assert.throws(() => resolveScheduledExecutor('', 'admin-a','admin-a',ids));
  assert.throws(() => resolveScheduledExecutor('tech-2','admin-a','admin-a',ids));
  assert.throws(() => resolveScheduledExecutor('tech-1','admin-a','admin-b',ids));
  assert.throws(() => resolveScheduledExecutor(UNASSIGNED_TASK_OPTION,'admin-a',null,ids));
});
test('fresh roster validation rejects stale, inactive, wrong role, and foreign tenant IDs', () => {
  const row = {id:'tech', company_id:'a', role:'TEKNISI_LAPANGAN', is_active:true};
  assert.equal(isActiveTechnicianForCompany(row,'tech','a'),true);
  assert.equal(isActiveTechnicianForCompany(row,'other','a'),false);
  assert.equal(isActiveTechnicianForCompany(row,'tech','b'),false);
  assert.equal(isActiveTechnicianForCompany({...row,is_active:false},'tech','a'),false);
  assert.equal(isActiveTechnicianForCompany({...row,role:'ADMIN'},'tech','a'),false);
  assert.equal(isActiveTechnicianForCompany(null,'tech','a'),false);
});
test('explicit unassigned and assigned report payloads are READY with empty team arrays', () => {
  assert.deepEqual(readyReportAssignment(null),{executor_id:null,status:'READY',team_members:[]});
  assert.deepEqual(readyReportAssignment('tech'),{executor_id:'tech',status:'READY',team_members:[]});
});
test('reconciliation never defaults administrator or inactive account as executor', () => {
  const active = new Set(['tech']);
  assert.equal(resolveReconciledExecutor('admin',active),null);
  assert.equal(resolveReconciledExecutor(null,active),null);
  assert.equal(resolveReconciledExecutor('inactive',active),null);
  assert.equal(resolveReconciledExecutor('tech',active),'tech');
});
