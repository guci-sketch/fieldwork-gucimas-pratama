import test from 'node:test';
import assert from 'node:assert/strict';
import type { Request, Response, NextFunction } from 'express';
import { createTenantMiddleware, type AuthUser } from '../backend-src/middleware/auth';
import { HttpError } from '../backend-src/utils/asyncHandler';

const companyA = '11111111-1111-4111-8111-111111111111';
const companyB = '22222222-2222-4222-8222-222222222222';
const missingCompany = '33333333-3333-4333-8333-333333333333';

async function runTenant(role: AuthUser['role'], ownCompany: string | null, header?: string) {
  const lookups: string[] = [];
  const middleware = createTenantMiddleware(async companyId => {
    lookups.push(companyId);
    return companyId === companyA || companyId === companyB;
  });
  const user: AuthUser = { id: 'owner', name: 'Demo', email: 'demo@example.invalid', role, companyId: ownCompany };
  const req = { user, header: (name: string) => name.toLowerCase() === 'x-company-id' ? header : undefined } as unknown as Request;
  const error = await new Promise<unknown>(resolve => middleware(req, {} as Response, ((err?: unknown) => resolve(err)) as NextFunction));
  return { error, companyId: req.user?.companyId, lookups };
}

test('SUPERADMIN remains in their own company and cannot switch to another', async () => {
  for (const requested of [undefined, companyA]) {
    const result = await runTenant('SUPERADMIN', companyA, requested);
    assert.equal(result.error, undefined);
    assert.equal(result.companyId, companyA);
    assert.deepEqual(result.lookups, []);
  }
  const denied = await runTenant('SUPERADMIN', companyA, companyB);
  assert.ok(denied.error instanceof HttpError);
  assert.equal(denied.error.status, 403);
  assert.equal(denied.companyId, companyA);
  assert.deepEqual(denied.lookups, []);
});

test('MASTER_SUPER_ADMIN can select only an existing company', async () => {
  const allowed = await runTenant('MASTER_SUPER_ADMIN', null, companyB);
  assert.equal(allowed.error, undefined);
  assert.equal(allowed.companyId, companyB);
  assert.deepEqual(allowed.lookups, [companyB]);

  const missing = await runTenant('MASTER_SUPER_ADMIN', null, missingCompany);
  assert.ok(missing.error instanceof HttpError);
  assert.equal(missing.error.status, 404);
  assert.equal(missing.companyId, null);

  const noCompany = await runTenant('MASTER_SUPER_ADMIN', null);
  assert.ok(noCompany.error instanceof HttpError);
  assert.equal(noCompany.error.status, 403);
});

test('tenant-bound staff cannot switch company and invalid headers are rejected', async () => {
  for (const role of ['ADMIN', 'TEKNISI_LAPANGAN', 'MARKETING', 'INVENTORY'] as const) {
    const allowed = await runTenant(role, companyA);
    assert.equal(allowed.error, undefined, role);
    const forbidden = await runTenant(role, companyA, companyB);
    assert.ok(forbidden.error instanceof HttpError);
    assert.equal(forbidden.error.status, 403, role);
    assert.equal(forbidden.companyId, companyA);
  }
  const invalid = await runTenant('MASTER_SUPER_ADMIN', null, 'not-a-uuid');
  assert.ok(invalid.error instanceof HttpError);
  assert.equal(invalid.error.status, 400);
  assert.deepEqual(invalid.lookups, []);
});
