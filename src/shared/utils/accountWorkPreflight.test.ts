import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkOpenAccountResponsibilities } from './accountWorkPreflight';
function mock(lead: any, linked: any) {
  const calls: any[] = [];
  const client: any = {from(table: string) {
    const query = {
      select(...args: any[]) {calls.push([table,'select',...args]); return query;},
      eq(...args: any[]) {calls.push(['eq',...args]); return args[0] === 'executor_id' ? Promise.resolve(lead) : query;},
      is(...args: any[]) {calls.push(['is',...args]); return query;},
      in(...args: any[]) {calls.push(['in',...args]); return query;},
      contains(...args: any[]) {calls.push(['contains',...args]); return Promise.resolve(linked);}
    }; return query;
  }};
  return {client,calls};
}
test('advisory suspend preflight covers owner and linked team without writes, scoped to tenant and open task states',async()=>{
  const {client,calls}=mock({count:0},{count:1});
  assert.equal(await checkOpenAccountResponsibilities(client,'tenant','tech'),'OPEN');
  assert.equal(calls.filter(c=>c[0]==='eq'&&c[1]==='company_id'&&c[2]==='tenant').length,2);
  assert.ok(calls.some(c=>c[0]==='contains'&&c[1]==='team_members'&&c[2][0].id==='tech'));
  assert.ok(calls.some(c=>c[0]==='in'&&c[2].includes('READY')&&c[2].includes('FLAGGED')));
  assert.equal(await checkOpenAccountResponsibilities(mock({count:1},{count:0}).client,'tenant','tech'),'OPEN');
  assert.equal(await checkOpenAccountResponsibilities(mock({count:0},{count:0}).client,'tenant','tech'),'CLEAR');
});
test('advisory suspend preflight fails closed on count uncertainty or read error',async()=>{
  assert.equal(await checkOpenAccountResponsibilities(mock({count:0},{count:null}).client,'tenant','tech'),'UNKNOWN');
  assert.equal(await checkOpenAccountResponsibilities(mock({count:1,error:{}},{count:0}).client,'tenant','tech'),'UNKNOWN');
});
