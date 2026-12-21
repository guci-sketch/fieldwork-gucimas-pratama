import assert from 'node:assert/strict';
import test from 'node:test';
import type { AddressInfo } from 'node:net';

// HTTP blackbox of Express router: no database, Auth server or credentials.
// Dotenv does not override existing empty variables, so a local developer's .env
// cannot accidentally connect these requests to Supabase.
for (const key of ['DATABASE_URL','SUPABASE_URL','VITE_SUPABASE_URL','VITE_SUPABASE_ANON_KEY','SUPABASE_ANON_KEY','SUPABASE_SERVICE_ROLE_KEY','SUPABASE_JWT_SECRET','CRON_SECRET','VERCEL_GIT_COMMIT_SHA']) process.env[key] = '';
process.env.NODE_ENV = 'production';
process.env.FIELDWORK_ENABLE_EVIDENCE_PURGE = 'false';

test('AB local HTTP blackbox – actual Express boundary, isolated configuration', async t => {
  const {createApp} = await import('../backend-src/app.js');
  const server = createApp().listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  const address = server.address() as AddressInfo;
  const base = 'http://127.0.0.1:' + address.port;
  const request = async (path: string, method = 'GET', data?: string, auth?: string) => {
    const response = await fetch(base + path, {method, headers: {
      ...(data !== undefined ? {'content-type':'application/json'} : {}),
      ...(auth ? {authorization:auth} : {}),
    }, ...(data !== undefined ? {body:data} : {})});
    const body = await response.json();
    assert.equal('stack' in body, false);
    assert.equal('details' in body, false);
    return {status:response.status, headers:response.headers, body};
  };
  const id='00000000-0000-4000-a000-000000000001';
  try {
    await t.test('health release, no cache, secure headers', async () => {
      const r=await request('/api/health');
      assert.equal(r.status,200); assert.equal(r.body.release,'RUN-AB-20261221');
      assert.equal(r.headers.get('cache-control'),'no-store');
      assert.equal(r.headers.get('x-content-type-options'),'nosniff');
    });
    const guarded: [string,string,number,string?,string?][] = [
      ['GET','/api/auth/me',401],
      ['GET','/api/projects',401],
      ['GET','/api/work-reports/mine',401],
      ['GET','/api/work-reports/'+id,401],
      ['POST','/api/work-reports/'+id+'/check-in',401,'{}'],
      ['POST','/api/work-reports/'+id+'/check-out',401,'{}'],
      ['GET','/api/photos/'+id+'/file',401],
      ['GET','/api/locations/latest',401],
      ['POST','/api/locations',401,'{}'],
      ['GET','/api/admin/users',401],
      ['POST','/api/admin/users',401,'{}'],
      ['POST','/api/admin/invites',401,'{"role":"TEKNISI_LAPANGAN"}'],
      ['POST','/api/admin/invites',400,'{"role":"MASTER_SUPER_ADMIN"}'],
      ['GET','/api/auth/me',401,undefined,'Bearer invalid-token'],
      ['POST','/api/auth/auto-confirm-email',410,'{}'],
      ['GET','/api/auth/invite/qa-fake-token',410],
      ['POST','/api/auth/invite/validate',400,'{}'],
      ['POST','/api/auth/register-invite',400,'{}'],
      ['POST','/api/auth/register-invite',400,'{broken'],
      ['GET','/api/cron/purge-photos',405],
      ['POST','/api/cron/purge-photos',503,'{}'],
      ['GET','/api/does-not-exist',404],
    ];
    for(const [method,path,status,body,auth] of guarded) await t.test(method+' '+path+' -> '+status, async () => {
      const r=await request(path,method,body,auth);
      assert.equal(r.status,status);
      assert.equal(typeof r.body.error,'string');
      assert.equal(r.body.error.includes('invalid-token'),false);
    });
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve,reject)=>server.close(err=>err?reject(err):resolve()));
  }
});
