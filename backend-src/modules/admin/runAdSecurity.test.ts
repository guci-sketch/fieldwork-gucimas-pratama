import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mapListRow } from './adminRoutes';
import { workReportRouter } from '../workReports/workReportRoutes';
import { reportExportRows, reportRowsToCsv } from '../../../src/shared/utils/reportExportRows';

const source = (path: string) => readFileSync(path, 'utf8');

test('RUN-AD read APIs no longer import or execute ERP-to-Fieldwork reconciliation', () => {
  for (const name of ['projects', 'admin', 'workReports']) {
    assert.doesNotMatch(source(`src/shared/api/${name}.ts`), /syncCompanyProjectsAndReports|createSyncCoordinator\s*\(/);
  }
  const projects = source('src/shared/api/projects.ts');
  for (const name of ['fetchMyProjects', 'fetchProject']) {
    const fn = projects.slice(projects.indexOf(`export async function ${name}(`)).split(/\nexport async function /)[0];
    assert.doesNotMatch(fn, /\.(?:insert|upsert|update|delete|rpc)\(/);
  }
});

test('RUN-AD retired alternate review never writes or logs notes', () => {
  const route = source('backend-src/modules/workReports/workReportRoutes.ts').split("'/:id/review'")[1];
  assert.ok(route);
  assert.match(route, /status\(410\)/);
  assert.doesNotMatch(route, /\bquery\(|\brpc\(|\blogAction\(|req\.body/);
  const registered = (workReportRouter.stack as any[]).find(layer => layer.route?.path === '/:id/review')?.route;
  assert.ok(registered?.methods.post);
  const headers: Record<string,string> = {};
  let statusCode = 0;
  let response: unknown;
  const res = {
    set(name: string, value: string) { headers[name] = value; return this; },
    status(code: number) { statusCode = code; return this; },
    json(body: unknown) { response = body; return this; },
  };
  // Invoke the retired application handler directly, not HTTP or a live DB.
  registered.stack.at(-1).handle({ body: { notes: 'private-qa-notes' } }, res);
  assert.equal(statusCode, 410);
  assert.equal(headers['Cache-Control'], 'no-store');
  assert.doesNotMatch(JSON.stringify(response), /private-qa-notes/);
});

test('RUN-AD privileged report/admin relationship joins match the row tenant', () => {
  const routes = source('backend-src/modules/admin/adminRoutes.ts');
  for (const relation of [
    'p.id = wr.project_id and p.company_id = wr.company_id',
    'u.id = wr.executor_id and u.company_id = wr.company_id',
    'wr.executor_id = u.id and wr.company_id = u.company_id',
    'u.id = p.created_by and u.company_id = p.company_id',
  ]) {
    const [bare] = relation.split(' and ');
    assert.ok(routes.includes(relation));
    assert.ok(routes.split(bare).length === routes.split(relation).length,
      `Every ${bare} relationship must be tenant scoped`);
  }
  const projectRoutes = source('backend-src/modules/projects/projectRoutes.ts');
  assert.equal(projectRoutes.split('u.id = p.created_by').length, projectRoutes.split('u.id = p.created_by and u.company_id = p.company_id').length);
  assert.match(routes, /reportRowsToCsv\(reportExportRows\(rows\.map\(mapListRow\)\)\)/);
  assert.match(routes, /rows\.length > 5000/);
});

test('RUN-AD backend list and CSV preserve unassigned/missing labels, UTC instant, invalid timestamp and zero duration', () => {
  const row = {
    id: 'report', status: 'READY', check_in_at: '2026-12-22T10:00:00',
    check_out_at: new Date('2026-12-22T00:00:00Z'), duration_seconds: 0,
    risk_score: 0, risk_level: 'NORMAL', created_at: new Date('2026-12-22T00:00:00Z'),
    project_id: 'project', project_name: ' \uFEFF=1', service_type: 'PEST_CONTROL',
  };
  for (const [assigned_executor_id, expected] of [[null, 'Belum ditetapkan'], ['missing', 'Nama pelaksana belum tersedia']]) {
    const dto = mapListRow({ ...row, assigned_executor_id, executor_id: null, executor_name: null });
    assert.equal(dto.executor.id, '');
    assert.equal(dto.executor.name, expected);
    assert.equal(dto.createdAt, '2026-12-22T00:00:00.000Z');
    const exportRows = reportExportRows([dto]);
    assert.equal(exportRows[0]['Check-in'], '');
    assert.equal(exportRows[0]['Check-out'], '2026-12-22 07:00:00 WIB');
    assert.equal(exportRows[0]['Durasi (detik)'], 0);
    assert.ok(reportRowsToCsv(exportRows).includes(`"' \uFEFF=1"`));
  }
});

test('RUN-AD customer/project diagnostics avoid raw console errors', () => {
  const customers = source('src/pages/customers/CustomersPage.tsx');
  assert.doesNotMatch(customers, /console\.(?:error|warn)\(/);
  assert.match(customers, /reportFailure\("CUSTOMER_IMPORT_CONTROL"/);
  assert.match(customers, /reportFailure\("CUSTOMER_LOAD_PROJECTS"/);
  assert.match(customers, /if \(projRes\.error\) throw projRes\.error/);
  assert.doesNotMatch(source('src/shared/api/projects.ts'), /console\.(?:error|warn)\(/);
});
