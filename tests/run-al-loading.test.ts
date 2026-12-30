import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const admin = readFileSync('src/widgets/admin/AdminDashboard.tsx', 'utf8');
const warranty = readFileSync('src/pages/customers/KontrolRayapPage.tsx', 'utf8');
const template = readFileSync('src/widgets/admin/TemplateSettingsPanel.tsx', 'utf8');

function deferred<T>() {
  let resolve!: (value:T) => void;
  let reject!: (error:unknown) => void;
  const promise = new Promise<T>((yes,no) => { resolve=yes; reject=no; });
  return { promise, resolve, reject };
}

// Compile just the actual production callback into a test-local closure. The
// surrounding hooks and network APIs are mocked; never mount or contact Supabase.
function productionLoader(source:string, name:string, mocks:Record<string,unknown>) {
  const start=source.indexOf(`const ${name} = `);
  assert.ok(start>=0);
  const end=source.indexOf('useEffect(', start);
  assert.ok(end>start);
  const js=ts.transpileModule(source.slice(start,end), {
    compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.None},
  }).outputText;
  return Function(...Object.keys(mocks), `${js}\nreturn ${name};`)(...Object.values(mocks)) as ()=>Promise<unknown>;
}
const callback=(fn:unknown)=>fn;

test('AL D03 account load: pending, successful empty, error and retry', async()=>{
  let result:unknown = { scope:'actor:company', rows:[{id:'old'}], error:null };
  let pending=deferred<unknown[]>();
  const ref={current:0}, scope={current:'actor:company'};
  const load=productionLoader(admin,'loadAdminUsers',{
    useCallback:callback, isAdmin:true,isSuper:false,activeCompanyId:'company',
    user:{companyId:'company'},dashboardScope:scope.current,dashboardScopeRef:scope,adminUsersRequestRef:ref,
    fetchUsers:()=>pending.promise,
    setAdminUsersResult:(x:unknown)=>{result=x;},
    reportFailure:(_id:unknown,_err:unknown,message:string)=>({message}),
  });
  const first=load();
  assert.equal(result,null);
  pending.resolve([]);
  await first;
  assert.deepEqual(result,{scope:scope.current,rows:[],error:null});
  pending=deferred();
  const failed=load();
  pending.reject(new Error('offline'));
  await failed;
  assert.match((result as {error:string}).error,/belum dapat dimuat/);
  pending=deferred();
  const retried=load();
  assert.equal(result,null);
  pending.resolve([{id:'valid'}]);
  await retried;
  assert.deepEqual(result,{scope:scope.current,rows:[{id:'valid'}],error:null});
});

test('AL D03 account load: older request and old tenant cannot publish',async()=>{
  let result:unknown;
  let pending=deferred<unknown[]>();
  const ref={current:0}, scope={current:'actor:company'};
  const load=productionLoader(admin,'loadAdminUsers',{
    useCallback:callback,isAdmin:true,isSuper:false,activeCompanyId:'company',
    user:{companyId:'company'},dashboardScope:scope.current,dashboardScopeRef:scope,adminUsersRequestRef:ref,
    fetchUsers:()=>pending.promise,setAdminUsersResult:(x:unknown)=>{result=x;},
    reportFailure:(_id:unknown,_err:unknown,message:string)=>({message}),
  });
  const older=pending, first=load();
  pending=deferred();
  const second=load();
  pending.resolve([{id:'latest'}]);await second;
  older.resolve([{id:'stale'}]);await first;
  assert.deepEqual(result,{scope:scope.current,rows:[{id:'latest'}],error:null});
  pending=deferred();
  const third=load();
  scope.current='actor:other';
  pending.resolve([{id:'foreign'}]);await third;
  assert.equal(result,null);
});

test('AL D03 warranty load: pending through all reads, empty success, error and retry',async()=>{
  let loading=false, error='', rows:unknown[]=[{id:'old'}];
  let pending=deferred<unknown[]>();
  const ref={current:0};
  const chain={select:()=>chain,eq:()=>chain,order:()=>chain,range:async()=>({data:[],error:null})};
  const load=productionLoader(warranty,'load',{
    requestVersion:ref,companyId:'company',setRows:(x:unknown[])=>{rows=x;},setLoading:(x:boolean)=>{loading=x;},
    setLoadError:(x:string)=>{error=x;},getQuotations:()=>pending.promise,supabase:{from:()=>chain},
    eligibleWarrantyQuotations:()=>[],eligibleWarrantyProjects:()=>[],
  });
  const first=load();assert.equal(loading,true);assert.equal(error,'');
  pending.resolve([]);await first;
  assert.equal(loading,false);assert.deepEqual(rows,[]);assert.equal(error,'');
  pending=deferred();const failed=load();pending.reject(new Error('offline'));await failed;
  assert.equal(loading,false);assert.match(error,/belum dapat dimuat/);
  pending=deferred();const retried=load();assert.equal(loading,true);assert.equal(error,'');
  pending.resolve([]);await retried;
  assert.equal(loading,false);assert.deepEqual(rows,[]);
  pending=deferred();const stale=load();ref.current++;pending.reject(new Error('old'));
  await stale;assert.equal(error,'');assert.equal(loading,true);
});

test('AL D04 template load: pending, defaults vs saved settings, error retry and stale response',async()=>{
  let loading=false,error:string|null=null,settings:unknown=null,dirty=true;
  let pending=deferred<unknown>();
  const version={current:0},mounted={current:true};
  const load=productionLoader(template,'load',{
    useCallback:callback,companyId:'company',requestVersion:version,mounted,
    getCompanySettings:()=>pending.promise,setLoading:(x:boolean)=>{loading=x;},setMsg:()=>{},
    setLoadError:(x:string|null)=>{error=x;},setSettings:(x:unknown)=>{settings=x;},setDirty:(x:boolean)=>{dirty=x;},
  });
  const first=load();assert.equal(loading,true); assert.equal(settings,null);
  pending.resolve({hasSaved:false});assert.equal(await first,true);
  assert.equal(loading,false);assert.deepEqual(settings,{hasSaved:false});assert.equal(dirty,false);
  pending=deferred();const failed=load();pending.reject(new Error('offline'));assert.equal(await failed,false);
  assert.equal(loading,false);assert.match(error!,/belum dapat dimuat/);assert.equal(settings,null);
  pending=deferred();const retry=load();pending.resolve({hasSaved:true});assert.equal(await retry,true);
  assert.deepEqual(settings,{hasSaved:true});
  pending=deferred();const stale=load();mounted.current=false;version.current++;
  pending.resolve({hasSaved:false});assert.equal(await stale,false);
  assert.deepEqual(settings,{hasSaved:true});
});

test('AL D03/D04 render gates suppress false-zero/empty and allow explicit retry',()=>{
  assert.match(admin,/const currentAdminUsers = adminUsersResult\?\.scope === dashboardScope/);
  assert.match(admin,/adminUsersLoading \? 'Memuat daftar akun\.\.\.' : adminUsersError \? 'Jumlah akun belum tersedia\.'/);
  assert.match(admin,/\{adminUsersLoading \? \([\s\S]*?\) : adminUsersError \? \([\s\S]*?onClick=\{\(\) => void loadAdminUsers\(\)\}[\s\S]*?\) : adminUsers\.length === 0 \?/);
  assert.match(warranty,/KontrolRayapContent key=\{JSON\.stringify\(\[user\?\.uid, companyId\]\)\}/);
  assert.match(warranty,/const \[loading, setLoading\] = useState\(true\)/);
  assert.match(warranty,/\{loading \? \([\s\S]*?\) : loadError \? \([\s\S]*?Coba lagi<\/button>[\s\S]*?\) : \(<>[\s\S]*?\{rows\.length\}[\s\S]*?<Pagination[\s\S]*?<\/>\)\}/);
  assert.match(template,/TemplateSettingsEditor key=\{JSON\.stringify\(\[user\?\.uid, companyId\]\)\}/);
  assert.match(template,/const \[loading, setLoading\] = useState\(true\)/);
  assert.match(template,/if \(loading\) return <div role="status"[\s\S]*?if \(loadError \|\| !settings\) return \([\s\S]*?Coba lagi<\/button>/);
  assert.match(template,/!settings\.hasSaved &&/);
  assert.doesNotMatch(template,/Pengaturan tidak tersedia\./);
});
