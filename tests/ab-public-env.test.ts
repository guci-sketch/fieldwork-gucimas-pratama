import test from 'node:test';
import assert from 'node:assert/strict';
import {assertPublicSupabaseEnvironment} from '../scripts/verify-public-env';
const key=(role:string)=>['fixture',Buffer.from(JSON.stringify({role})).toString('base64url'),'fixture'].join('.');
test('public env accepts legacy anon or publishable keys, and server-only secret env',()=>{
  assert.doesNotThrow(()=>assertPublicSupabaseEnvironment({VITE_SUPABASE_ANON_KEY:key('anon'),SUPABASE_SERVICE_ROLE_KEY:'not-public'}));
  assert.doesNotThrow(()=>assertPublicSupabaseEnvironment({VITE_SUPABASE_ANON_KEY:'sb_publishable_fixture'}));
});
test('build refuses public server key without leaking its value',()=>{
  for(const env of [{VITE_SUPABASE_ANON_KEY:key('service_role')},{VITE_SUPABASE_ANON_KEY:'sb_secret_fixture'},{VITE_SUPABASE_SERVICE_ROLE_KEY:'fixture'}]){
    assert.throws(()=>assertPublicSupabaseEnvironment(env),e=>e instanceof Error&&!e.message.includes('fixture'));
  }
});
