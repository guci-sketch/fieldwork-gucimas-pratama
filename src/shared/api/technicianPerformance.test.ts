import test from 'node:test';
import assert from 'node:assert/strict';
import { readTechnicianPerformance, fetchTechnicianPerformance, PerformanceReadError, type PerformanceActor, type PerformanceScope } from './technicianPerformance';
import { useAuthStore } from '@/app/store/authStore';

const uuid = (n:number)=>'00000000-0000-4000-a000-'+n.toString(16).padStart(12,'0');
const company = uuid(1), adminId=uuid(2), technicianId=uuid(3), foreign=uuid(4);
const now = new Date('2026-12-30T07:00:00Z');
const scope:PerformanceScope={companyId:company,actorId:adminId,days:30};
const technician = {id:technicianId,name:'Teknisi Contoh',role:'TEKNISI_LAPANGAN',is_active:true,company_id:company};
function report(n:number, overrides:Record<string,unknown>={}) {
  return {
    id:uuid(1000+n),company_id:company,project_id:uuid(10000+n),executor_id:technicianId,
    status:'REVIEWED',reviewed_by:adminId,reviewed_at:'2026-12-30T06:00:00Z',check_in_at:'2026-12-25T01:00:00Z',check_out_at:'2026-12-25T04:00:00Z',
    projects:{id:uuid(10000+n),company_id:company,project_name:'Proyek',client_name:'Pelanggan',work_date:'2026-12-25',scheduled_start_time:'08:00:00'},
    ...overrides,
  };
}
function photos(n:number) {
  const p=(j:number,photo_type:string,photo_tag:string|null)=>({id:uuid(100000+n*10+j),work_report_id:uuid(1000+n),photo_type,photo_tag,purged_at:null});
  return [p(0,'CHECK_IN',null),p(1,'PROGRESS','BEFORE'),p(2,'PROGRESS',null),p(3,'PROGRESS',null),p(4,'PROGRESS',null),p(5,'PROGRESS',null),p(6,'PROGRESS','AFTER'),p(7,'CHECK_OUT',null)];
}
const qaRow=(entityId:string,entityType:string,state:string)=>({entityId,entityType,state,revision:1,label:'Data uji',runLabel:'QA',eligible:true,reason:null,dependencies:{}});
type Table='users'|'work_reports'|'documentation_photos';
type QueryArgs={table:Table;select:string;ops:[string,...unknown[]][];from:number;to:number};
type PageResult={data:unknown;error:unknown;count:number|null};
type FakeOptions={
  users?:Record<string,unknown>[];reports?:Record<string,unknown>[];photos?:Record<string,unknown>[];
  onPage?:(args:QueryArgs,result:PageResult)=>PageResult;
  onRpc?:(name:string,args:Record<string,unknown>)=>{data:unknown;error:unknown}|undefined;
  ensureActor?:()=>void;
};
function fake(opts:FakeOptions={}) {
  const calls:QueryArgs[]=[], rpcs:{name:string;args:Record<string,unknown>}[]=[];
  let concurrent=0,maxConcurrent=0;
  const tables={users:opts.users??[technician],work_reports:opts.reports??[],documentation_photos:opts.photos??[]};
  const client={
    from(table:Table) {
      const ops:[string,...unknown[]][]=[];
      let select='';
      const query={
        select(columns:string, options:Record<string,unknown>){select=columns;ops.push(['select',options]);return query;},
        eq(...args:unknown[]){ops.push(['eq',...args]);return query;},
        gte(...args:unknown[]){ops.push(['gte',...args]);return query;},
        lte(...args:unknown[]){ops.push(['lte',...args]);return query;},
        in(...args:unknown[]){ops.push(['in',...args]);return query;},
        order(...args:unknown[]){ops.push(['order',...args]);return query;},
        async range(from:number,to:number){
          const args={table,select,ops,from,to};
          calls.push(args);
          let data=tables[table];
          const filter=ops.find(o=>o[0]==='in'&&o[1]==='work_report_id');
          if (filter) data=data.filter(row=>(filter[2] as string[]).includes(row.work_report_id as string));
          const result={data:data.slice(from,to+1),error:null,count:data.length};
          return opts.onPage?.(args,result)??result;
        },
      };
      return query;
    },
    async rpc(name:string,args:Record<string,unknown>) {
      rpcs.push({name,args});
      concurrent++;maxConcurrent=Math.max(concurrent,maxConcurrent);
      // Delayed local result permits asserting max concurrent RPC invocations.
      await new Promise<void>(resolve=>setImmediate(resolve));
      concurrent--;
      return opts.onRpc?.(name,args)??(name==='fieldwork_qa_cleanup_list'?{data:{items:[],total:0},error:null}:{data:'[STRICT_BLIND_PIC_REVIEW] [Rating: 5/5] [Catatan PIC: PRIVATE-NOTE]',error:null});
    },
  } as unknown as PerformanceActor['client'];
  const actor:PerformanceActor={companyId:company,user:{uid:adminId,role:'ADMIN',companyId:company,isActive:true},ensureActor:opts.ensureActor??(()=>{}),client};
  return {actor,calls,rpcs,maxConcurrent:()=>maxConcurrent};
}
const rejectsKind=(kind:PerformanceReadError['kind'])=>(error:unknown)=>error instanceof PerformanceReadError && error.kind===kind;
test('AM-A01: actor bound to company and role, scoped date join, minimal columns; rating RPC only completed; no comments in output',async()=>{
  const f=fake({reports:[report(1),report(2),report(3),report(4,{status:'READY',check_out_at:null,check_in_at:null})],photos:[...photos(1),...photos(2),...photos(3)]});
  const result=await readTechnicianPerformance(scope,f.actor,false,now);
  assert.equal(result.rows[0].score,93);
  assert.equal(result.rows[0].dueJobs,4);
  assert.equal(result.rows[0].completedJobs,3);
  assert.equal(result.excludedUnscheduledReports,null); // dates filtered server-side
  assert.equal(f.rpcs.length,3);
  assert.deepEqual(f.rpcs.map(r=>r.args.p_report_id),[uuid(1001),uuid(1002),uuid(1003)]);
  assert.ok(f.calls[0].ops.some(o=>String(o[1])==='company_id'&&o[2]===company));
  const work=f.calls.find(c=>c.table==='work_reports')!;
  assert.ok(work.ops.some(o=>o[0]==='eq'&&o[1]==='projects.company_id'&&o[2]===company));
  assert.ok(work.ops.some(o=>o[0]==='gte'&&o[1]==='projects.work_date'&&o[2]==='2026-12-01'));
  assert.ok(work.ops.some(o=>o[0]==='lte'&&o[1]==='projects.work_date'&&o[2]==='2026-12-30'));
  const photo=f.calls.find(c=>c.table==='documentation_photos')!;
  assert.deepEqual(photo.ops.find(o=>o[0]==='in')?.slice(1),['work_report_id',[uuid(1001),uuid(1002),uuid(1003)]]);
  assert.doesNotMatch(f.calls.map(c=>c.select).join(','),/customer_feedback|signature|storage_path|phone|email|risk_|latitude|longitude|notes|password|\*/);
  assert.doesNotMatch(JSON.stringify(result),/PRIVATE-NOTE|STRICT_BLIND|Catatan PIC|projectId|reportId/);
});

test('AM-A02: reject unauthorized actor before any data call, including production wrapper before session import',async()=>{
  for (const overrides of [{role:'TEKNISI_LAPANGAN'},{role:'SUPERADMIN'},{role:'MASTER_SUPER_ADMIN'},{isActive:false},{companyId:foreign},{uid:foreign}]) {
    const f=fake();
    f.actor.user={...f.actor.user,...overrides};
    await assert.rejects(readTechnicianPerformance(scope,f.actor,false,now),rejectsKind('DENIED'));
    assert.equal(f.calls.length,0);
    assert.equal(f.rpcs.length,0);
  }
  const f=fake(); f.actor.companyId=foreign;
  await assert.rejects(readTechnicianPerformance(scope,f.actor,false,now),rejectsKind('DENIED'));
  await assert.rejects(readTechnicianPerformance({...scope,actorId:'not-uuid'},fake().actor,false,now),rejectsKind('DENIED'));
  useAuthStore.getState().logout();
  await assert.rejects(fetchTechnicianPerformance(scope),rejectsKind('DENIED'));
});

test('AM-A03: malformed/cross-tenant member/report/project join/photo return fail closed',async()=>{
  const source=report(1);
  const datasets=[
    {users:[{...technician,company_id:foreign}],reports:[source]},
    {reports:[{...source,company_id:foreign}]},
    {reports:[{...source,projects:{...source.projects,company_id:foreign}}]},
    {reports:[{...source,projects:{...source.projects,id:foreign}}]},
    {reports:[{...source,projects:null}]},
    {reports:[source],photos:[{...photos(1)[0],photo_type:'UNEXPECTED'}]},
  ];
  for (const opts of datasets) {
    const f=fake(opts);
    await assert.rejects(readTechnicianPerformance(scope,f.actor,false,now),rejectsKind('INVALID'));
  }
  const photo=fake({reports:[source],onPage:(args,r)=>args.table==='documentation_photos'?{data:[{...photos(1)[0],work_report_id:foreign}],error:null,count:1}:r});
  await assert.rejects(readTechnicianPerformance(scope,photo.actor,false,now),rejectsKind('INVALID'));
});

test('AM-A04: exact paginated count; malformed partial page, count drift, duplicate row and missing count rejected',async()=>{
  const users=Array.from({length:201},(_,i)=>({...technician,id:uuid(100+i),name:'Member '+i}));
  const ok=fake({users});
  const result=await readTechnicianPerformance(scope,ok.actor,false,now);
  assert.equal(result.rows.length,201);
  assert.deepEqual(ok.calls.filter(c=>c.table==='users').map(c=>[c.from,c.to]),[[0,199],[200,399]]);
  for (const mutate of [
    (r:PageResult,a:QueryArgs)=>({...r,count:null}),
    (r:PageResult,a:QueryArgs)=>({...r,data:[]}),
    (r:PageResult,a:QueryArgs)=>a.from===200?{...r,count:202}:r,
    (r:PageResult,a:QueryArgs)=>a.from===200?{...r,data:[users[0]]}:r,
  ]) {
    const f=fake({users,onPage:(args,r)=>args.table==='users'?mutate(r,args):r});
    await assert.rejects(readTechnicianPerformance(scope,f.actor,false,now),rejectsKind('INVALID'));
  }
});

test('AM-A05: manifest active and archived REPORT/PROJECT/USER IDs excluded, only scoped manifest reads, no customer payload or mutation',async()=>{
  const f=fake({reports:[report(1),report(2),report(3),report(4)],photos:photos(3),onRpc:(name,args)=>{
    if (name==='fieldwork_qa_cleanup_list') {
      let items:unknown[]=[];
      if(args.p_type==='REPORT'&&args.p_state==='ACTIVE')items=[qaRow(uuid(1001),'REPORT','ACTIVE')];
      if(args.p_type==='PROJECT'&&args.p_state==='ARCHIVED')items=[qaRow(uuid(10002),'PROJECT','ARCHIVED')];
      return {data:{items,total:items.length},error:null};
    }
    return undefined;
  }});
  const result=await readTechnicianPerformance(scope,f.actor,true,now);
  assert.equal(result.qaManifestChecked,true);
  assert.equal(result.excludedQaReports,2);
  assert.equal(result.rows[0].dueJobs,2);
  assert.equal(result.rows[0].score,null);
  const manifest=f.rpcs.filter(r=>r.name==='fieldwork_qa_cleanup_list');
  assert.equal(manifest.length,6);
  assert.ok(manifest.every(r=>r.args.p_company===company&&r.args.p_type!=='CUSTOMER'));
  assert.deepEqual(f.rpcs.filter(r=>r.name==='fieldwork_read_pic_feedback').map(r=>r.args.p_report_id),[uuid(1003),uuid(1004)]);
  const fail=fake({onRpc:()=>({data:null,error:{message:'Sensitive backend error'}})});
  await assert.rejects(readTechnicianPerformance(scope,fail.actor,true,now),rejectsKind('FAILED'));
});

test('AM-A06: only strict structured PIC ratings; bounded 4 in flight; RPC error or invalid result fails whole load',async()=>{
  const reports=Array.from({length:9},(_,i)=>report(i+1));
  const f=fake({reports,photos:reports.flatMap((_,i)=>photos(i+1)),onRpc:(name,args)=>{
    if(args.p_report_id===uuid(1001))return {data:'Plain legacy review [Rating: 4/5]',error:null};
    if(args.p_report_id===uuid(1002))return {data:'[STRICT_BLIND_PIC_REVIEW] [Rating: 8/5]',error:null};
    if(args.p_report_id===uuid(1003))return {data:null,error:null};
    return undefined;
  }});
  const result=await readTechnicianPerformance(scope,f.actor,false,now);
  assert.equal(result.rows[0].metrics.satisfaction.sample,6);
  assert.equal(result.rows[0].metrics.satisfaction.eligible,9);
  assert.equal(result.rows[0].metrics.satisfaction.value,100);
  assert.equal(f.maxConcurrent(),4);
  for(const value of [{data:null,error:{message:'token secret'}},{data:{feedback:'private'},error:null}]){
    const broken=fake({reports,onRpc:()=>value});
    await assert.rejects(readTechnicianPerformance(scope,broken.actor,false,now), (e:unknown)=>e instanceof PerformanceReadError&&!/secret|private/.test(e.message));
  }
});

test('AM-A07: cancellation and stale actor do not return partial results or launch remaining RPCs',async()=>{
  const abort=new AbortController(); abort.abort();
  const stopped=fake();
  await assert.rejects(readTechnicianPerformance({...scope,signal:abort.signal},stopped.actor,false,now),rejectsKind('ABORTED'));
  assert.equal(stopped.calls.length,0);
  const midway=new AbortController();
  const reports=Array.from({length:9},(_,i)=>report(i+1));
  const during=fake({reports,onRpc:()=>{midway.abort();return undefined;}});
  await assert.rejects(readTechnicianPerformance({...scope,signal:midway.signal},during.actor,false,now),rejectsKind('ABORTED'));
  assert.equal(during.rpcs.length,4);
  let invalidated=false;
  const stale=fake({reports,ensureActor:()=>{if(invalidated)throw new Error('stale actor')},onPage:(args,r)=>{
    if(args.table==='users')invalidated=true;return r;
  }});
  await assert.rejects(readTechnicianPerformance(scope,stale.actor,false,now),rejectsKind('FAILED'));
  assert.equal(stale.rpcs.length,0);
});

test('AM-A08: bounded reads fail rather than truncating; read failures no partial scores',async()=>{
  const overPage=fake({onPage:(args,r)=>args.table==='work_reports'?{...r,count:2001}:r});
  await assert.rejects(readTechnicianPerformance(scope,overPage.actor,false,now),rejectsKind('LIMIT'));
  const many=fake({reports:Array.from({length:401},(_,i)=>report(i+1))});
  await assert.rejects(readTechnicianPerformance(scope,many.actor,false,now),rejectsKind('LIMIT'));
  assert.equal(many.rpcs.length,0);
  assert.ok(many.calls.every(c=>c.table!=='documentation_photos'));
  const fetchFail=fake({reports:[report(1)],onPage:(args,r)=>args.table==='documentation_photos'?{...r,error:new Error('server private')}:r});
  await assert.rejects(readTechnicianPerformance(scope,fetchFail.actor,false,now),rejectsKind('FAILED'));
  assert.equal(fetchFail.rpcs.length,0);
});

test('AN-A01: review-gated bulk reads never request ratings or photo metadata of pending or invalid reports',async()=>{
  const reports=[report(1),report(2),report(3),report(4,{status:'COMPLETED'}),report(5,{status:'FLAGGED'}),report(6,{reviewed_by:null}),report(7,{reviewed_at:'2026-12-31T00:00:00Z'}),report(8,{status:'READY',check_out_at:null})];
  const f=fake({reports,photos:reports.flatMap((_,i)=>photos(i+1))});
  const result=await readTechnicianPerformance(scope,f.actor,false,now);
  const row=result.rows[0];
  assert.equal(row.score,93);
  assert.deepEqual([row.dueJobs,row.completedJobs,row.reviewedJobs,row.pendingReviewJobs,row.invalidReviewJobs,row.overdueJobs],[8,7,3,2,2,1]);
  const expected=[uuid(1001),uuid(1002),uuid(1003)];
  assert.deepEqual(f.rpcs.map(r=>r.args.p_report_id),expected);
  assert.deepEqual(f.calls.find(c=>c.table==='documentation_photos')?.ops.find(o=>o[0]==='in')?.[2],expected);
  assert.match(f.calls.find(c=>c.table==='work_reports')!.select,/reviewed_by,reviewed_at/);
  assert.doesNotMatch(JSON.stringify(result),/reviewedBy|reviewedAt|PRIVATE-NOTE|STRICT_BLIND/);
});

test('AN-A02: 401 pending reports do not trigger evidence limit or perform photo or rating reads',async()=>{
  const f=fake({reports:Array.from({length:401},(_,i)=>report(i+1,{status:'COMPLETED',reviewed_by:null,reviewed_at:null}))});
  const result=await readTechnicianPerformance(scope,f.actor,false,now);
  assert.equal(result.rows[0].pendingReviewJobs,401);
  assert.equal(result.rows[0].score,null);
  assert.equal(f.rpcs.length,0);
  assert.ok(f.calls.every(c=>c.table!=='documentation_photos'));
});

test('AN-A03: previously pending reports are counted only upon a fresh read with recorded review',async()=>{
  const reports=[report(1),report(2),report(3,{status:'FLAGGED',reviewed_by:null,reviewed_at:null})];
  const f=fake({reports,photos:[...photos(1),...photos(2),...photos(3)]});
  let row=(await readTechnicianPerformance(scope,f.actor,false,now)).rows[0];
  assert.equal(row.score,null);
  assert.equal(row.pendingReviewJobs,1);
  reports[2]=report(3);
  row=(await readTechnicianPerformance(scope,f.actor,false,now)).rows[0];
  assert.equal(row.score,100);
  assert.equal(row.pendingReviewJobs,0);
  assert.equal(row.reviewedJobs,3);
});
