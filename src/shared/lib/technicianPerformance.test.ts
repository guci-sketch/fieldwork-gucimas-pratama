import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculatePerformance, preparePerformanceCohort, performanceWindow, wibDate,
  type PerformanceMember, type PerformanceReport, type PerformancePhoto,
} from './technicianPerformance';

const now = new Date('2026-12-30T07:00:00Z');
const window = performanceWindow(30,now);
const member = {id:'tech',name:'Teknisi Contoh',isActive:true};
const inactive = {id:'inactive',name:'Teknisi Nonaktif',isActive:false};
const noQa = {reports:new Set<string>(),projects:new Set<string>(),members:new Set<string>()};
function rep(id:string, props:Partial<PerformanceReport>={}):PerformanceReport {
  return {
    id,projectId:'project-'+id,executorId:member.id,projectName:'Proyek',clientName:'Pelanggan',
    workDate:'2026-12-25',scheduledStartTime:'08:00:00',status:'REVIEWED',
    checkInAt:'2026-12-25T01:00:00Z',checkOutAt:'2026-12-25T04:00:00Z',
    reviewedBy:'00000000-0000-4000-a000-000000000002',reviewedAt:'2026-12-30T06:00:00Z',...props,
  };
}
function evidencePhotos(id:string,processCount=4):PerformancePhoto[] {
  const p=(n:string,photoType:PerformancePhoto['photoType'],photoTag:string|null):PerformancePhoto=>({id:id+n,photoType,photoTag,purgedAt:null});
  return [p('in','CHECK_IN',null),p('before','PROGRESS','BEFORE'),...Array.from({length:processCount},(_,i)=>p('process'+i,'PROGRESS',null)),p('after','PROGRESS','AFTER'),p('out','CHECK_OUT',null)];
}
const empty = {ratings:new Map<string,number>(),photos:new Map<string,PerformancePhoto[]>()};
function scored(reports:PerformanceReport[], ratings=empty.ratings, photos=empty.photos, members:PerformanceMember[]=[member]) {
  return calculatePerformance(preparePerformanceCohort(members,reports,window,noQa),{ratings,photos},window,false);
}

test('AM-M01: WIB windows include exactly 7/30/90 calendar days without UTC leakage',()=>{
  const edge=new Date('2026-12-30T17:00:00Z');
  assert.equal(wibDate(edge),'2026-12-31');
  assert.deepEqual(performanceWindow(7,edge),{days:7,startDate:'2026-12-25',endDate:'2026-12-31',generatedAt:edge.toISOString()});
  assert.equal(performanceWindow(30,edge).startDate,'2026-12-02');
  assert.equal(performanceWindow(90,edge).startDate,'2026-10-03');
  assert.throws(()=>performanceWindow(3 as 7,edge));
  assert.throws(()=>performanceWindow(7,new Date(NaN)));
});

test('AM-M02: cohort excludes QA manifest, QA project/client label, QA technician, drafts, unknown, future and today open, counts only responsible',()=>{
  const qa={reports:new Set(['qa-report']),projects:new Set(['project-qa-project']),members:new Set(['qa-member'])};
  const members=[member,inactive,{id:'empty-inactive',name:'No historic',isActive:false},{id:'qa-member',name:'Manifest user',isActive:true},{id:'qa-label',name:' QA_TEST ',isActive:true}];
  const reports=[
    rep('normal'),rep('prior-open',{status:'READY',checkInAt:null,checkOutAt:null}),rep('today',{workDate:'2026-12-30'}),
    rep('today-open',{workDate:'2026-12-30',status:'READY',checkOutAt:null}),rep('tomorrow',{workDate:'2026-12-31'}),
    rep('old',{workDate:'2026-11-30'}),rep('draft',{status:'DRAFT',checkOutAt:null}),rep('unknown',{status:'INVALID'}),
    rep('unassigned',{executorId:null}),rep('not-roster',{executorId:'other'}),rep('invalid-schedule',{workDate:'2026-12-32'}),
    rep('qa-report'),rep('qa-project'),rep('qa-name',{projectName:' QA_RUN_TEST '}),rep('qa-client',{clientName:'QA_ABC'}),
    rep('memberqa',{executorId:'qa-member'}),rep('memberlabelqa',{executorId:'qa-label'}),
    rep('inactive-history',{executorId:inactive.id}),
  ];
  const c=preparePerformanceCohort(members,reports,window,qa);
  assert.deepEqual(c.due.map(r=>r.id),['normal','prior-open','today','inactive-history']);
  assert.equal(c.excludedQaReports,6);
  assert.equal(c.excludedUnscheduledReports,1);
  const result=calculatePerformance(c,empty,window,true);
  assert.deepEqual(result.rows.map(r=>r.id).sort(),['inactive','tech']);
  assert.equal(result.rows.find(r=>r.id==='tech')!.dueJobs,3);
});

test('AM-M03: observed zero is distinct from null; terminal missing checkout is not credited or treated as failure',()=>{
  const r=scored([rep('a',{status:'READY',checkOutAt:null}),rep('b',{status:'WORKING',checkOutAt:null}),rep('c',{status:'READY',checkOutAt:null}),rep('broken',{checkOutAt:null}),rep('malformed',{checkOutAt:'2026-12-25T05:00:00'}),rep('contradictory',{status:'WORKING'}),rep('future-out',{checkOutAt:'2026-12-31T01:00:00Z'})]).rows[0];
  assert.equal(r.dueJobs,7);
  assert.equal(r.completedJobs,0);
  assert.equal(r.metrics.completion.value,0);
  assert.equal(r.metrics.completion.sample,3);
  assert.equal(r.metrics.completion.eligible,3);
  assert.equal(r.overdueJobs,3);
  assert.equal(r.invalidReviewJobs,3);
  assert.equal(r.metrics.satisfaction.value,null);
  assert.equal(r.score,null);
});

test('AM-M04: exact five weights use unrounded fractions and aggregate actual PIC stars only',()=>{
  const reports=[rep('a'),rep('b',{checkInAt:'2026-12-25T01:15:00Z'}),rep('c',{checkInAt:'2026-12-25T01:15:01Z'}),rep('d',{status:'READY',checkInAt:null,checkOutAt:null})];
  const photos=new Map([['a',evidencePhotos('a')],['b',evidencePhotos('b')],['c',evidencePhotos('c',2).filter(p=>p.photoType!=='CHECK_OUT')]]);
  const ratings=new Map([['a',5],['b',4],['c',3]]);
  const r=scored(reports,ratings,photos).rows[0];
  assert.equal(r.score,73);
  assert.deepEqual(Object.values(r.metrics).map(m=>m.value),[75,80,67,67,67]);
  assert.deepEqual(Object.values(r.metrics).map(m=>[m.pointsEarned,m.pointsPossible]),[[3,4],[12,15],[2,3],[2,3],[2,3]]);
  assert.equal(r.metrics.punctuality.sample,3);
});

test('AM-M05: every component needs three observations; do not reweight missing PIC',()=>{
  const reports=[rep('a'),rep('b'),rep('c')];
  const photos=new Map(reports.map(r=>[r.id,evidencePhotos(r.id)]));
  let r=scored(reports,new Map([['a',5],['b',5],['c',0]]),photos).rows[0];
  assert.equal(r.score,null);
  assert.equal(r.metrics.satisfaction.sample,2);
  assert.equal(r.metrics.satisfaction.value,null);
  r=scored(reports,new Map([['a',5],['b',5],['c',5]]),photos).rows[0];
  assert.equal(r.score,100);
  assert.equal(r.metrics.documentation.weight,15);
});

test('AM-M06: legacy four-work evidence excluded from six-photo scoring cutoff at midnight WIB',()=>{
  const reports=[
    rep('legacy',{workDate:'2026-12-23',checkInAt:'2026-12-23T01:00:00Z',checkOutAt:'2026-12-23T16:59:59Z'}),
    rep('cutoff',{workDate:'2026-12-23',checkInAt:'2026-12-23T01:00:00Z',checkOutAt:'2026-12-23T17:00:00Z'}),rep('modern-a'),rep('modern-b'),
  ];
  const photos=new Map([['legacy',evidencePhotos('l',2)],['cutoff',evidencePhotos('c',2)],['modern-a',evidencePhotos('a')],['modern-b',evidencePhotos('b')]]);
  const r=scored(reports,new Map(),photos).rows[0];
  assert.equal(r.excludedLegacyDocumentation,1);
  assert.deepEqual([r.metrics.documentation.sample,r.metrics.documentation.eligible,r.metrics.documentation.value],[3,3,67]);
});

test('AM-M07: retained purged metadata still counts; malformed/partial purge unknown; authoritative empty zero',()=>{
  const reports=[rep('purged-ok'),rep('purged-bad'),rep('empty'),rep('no-response'),rep('duplicate')];
  const full=evidencePhotos('a').map(p=>({...p,purgedAt:'2026-12-28T00:00:00Z'}));
  const partial=evidencePhotos('b',2).map(p=>({...p,purgedAt:'2026-12-28T00:00:00Z'}));
  const dup=evidencePhotos('d');
  dup[3]={...dup[3],id:dup[2].id};
  const photos=new Map([['purged-ok',full],['purged-bad',partial],['empty',[]],['duplicate',dup]]);
  const r=scored(reports,new Map(),photos).rows[0];
  assert.deepEqual([r.metrics.documentation.sample,r.metrics.documentation.eligible,r.metrics.documentation.pointsEarned,r.metrics.documentation.value],[3,5,1,33]);
});

test('AM-M08: procedure is only recorded attendance evidence, null missing is observed; malformed timestamp unknown; reversed fails',()=>{
  const reports=[rep('valid'),rep('missing',{checkInAt:null}),rep('bad',{checkInAt:'no-zone'}),rep('reverse',{checkInAt:'2026-12-25T06:00:00Z'}),rep('zero-photos')];
  const photos=new Map(reports.map(r=>[r.id,r.id==='zero-photos'?[]:evidencePhotos(r.id)]));
  const r=scored(reports,new Map(),photos).rows[0];
  assert.deepEqual([r.metrics.procedure.pointsEarned,r.metrics.procedure.pointsPossible,r.metrics.procedure.eligible,r.metrics.procedure.value],[1,4,5,25]);
  assert.equal(r.metrics.punctuality.sample,2);
});

test('AM-M09: missing/unreadable schedule time never guessed; no data and inactive without history excluded',()=>{
  const reports=[rep('a',{scheduledStartTime:null}),rep('b',{scheduledStartTime:'invalid'}),rep('c')];
  const r=scored(reports,new Map(),new Map(),[member,inactive]).rows;
  assert.equal(r.length,1);
  assert.equal(r[0].metrics.punctuality.sample,1);
  assert.equal(r[0].metrics.punctuality.value,null);
  const emptyResult=scored([],new Map(),new Map(),[member,inactive]);
  assert.equal(emptyResult.rows.length,1);
  assert.equal(emptyResult.rows[0].score,null);
});

test('AN-M01: completed/flagged with all evidence do not contribute until recorded review; third review unlocks final score',()=>{
  const base=[rep('a',{status:'COMPLETED'}),rep('b',{status:'FLAGGED'}),rep('c',{status:'COMPLETED'})];
  const photos=new Map(base.map(r=>[r.id,evidencePhotos(r.id)]));
  const ratings=new Map(base.map(r=>[r.id,5]));
  for(let reviewed=0;reviewed<=3;reviewed++){
    const reports=base.map((r,i)=>i<reviewed?{...r,status:'REVIEWED'}:r);
    const row=scored(reports,ratings,photos).rows[0];
    assert.equal(row.completedJobs,3);
    assert.equal(row.reviewedJobs,reviewed);
    assert.equal(row.pendingReviewJobs,3-reviewed);
    assert.equal(row.invalidReviewJobs,0);
    assert.deepEqual(Object.values(row.metrics).map(m=>m.sample),Array(5).fill(reviewed));
    assert.equal(row.score,reviewed===3?100:null);
  }
});

test('AN-M02: pending review and invalid review are neutral, overdue prior days count; today open not counted',()=>{
  const base=[rep('a'),rep('b'),rep('c'),rep('late',{status:'READY',checkInAt:null,checkOutAt:null})];
  const extras=[rep('pending',{status:'FLAGGED'}),rep('invalid',{reviewedBy:null}),rep('today-open',{workDate:window.endDate,status:'WORKING',checkOutAt:null})];
  const all=base.concat(extras);
  const photos=new Map(all.map(r=>[r.id,evidencePhotos(r.id)]));
  const ratings=new Map(all.map(r=>[r.id,5]));
  const prior=scored(base,ratings,photos).rows[0], next=scored(all,ratings,photos).rows[0];
  assert.equal(prior.score,93);
  assert.equal(next.score,prior.score);
  assert.deepEqual(next.metrics,prior.metrics);
  assert.deepEqual([next.dueJobs,next.completedJobs,next.reviewedJobs,next.pendingReviewJobs,next.invalidReviewJobs,next.overdueJobs],[6,5,3,1,1,1]);
  assert.equal(next.metrics.completion.value,75);
});

test('AN-M03: reviewed without authenticated reviewer UUID, zoned/nonfuture review time or valid checkout never contributes',()=>{
  const bad=[
    {reviewedBy:null}, {reviewedBy:'not-uuid'}, {reviewedAt:null}, {reviewedAt:'2026-12-30T06:00:00'},
    {reviewedAt:'2026-12-25T03:59:59Z'}, {reviewedAt:'2026-12-30T07:00:01Z'},
    {checkOutAt:null}, {checkOutAt:'2026-12-25T04:00:00'}, {checkOutAt:'2026-12-31T04:00:00Z'},
  ];
  const reports=bad.map((props,i)=>rep('bad'+i,props));
  const row=scored(reports,new Map(reports.map(r=>[r.id,5])),new Map(reports.map(r=>[r.id,evidencePhotos(r.id)]))).rows[0];
  assert.equal(row.reviewedJobs,0);
  assert.equal(row.invalidReviewJobs,9);
  assert.equal(row.pendingReviewJobs,0);
  assert.equal(row.completedJobs,6);
  assert.deepEqual(Object.values(row.metrics).map(m=>m.sample),[0,0,0,0,0]);
  assert.equal(row.score,null);
  const valid=rep('equal',{reviewedAt:'2026-12-25T11:00:00+07:00'});
  assert.equal(scored([valid]).rows[0].reviewedJobs,1);
});

test('AN-M04: even valid review preserves minimum evidence, QA and legacy documentation exclusions',()=>{
  const reports=[rep('a'),rep('b'),rep('c',{workDate:'2026-12-23',checkInAt:'2026-12-23T01:00:00Z',checkOutAt:'2026-12-23T04:00:00Z'}),rep('qa',{projectName:'QA_TEST'})];
  const row=scored(reports,new Map(reports.map(r=>[r.id,5])),new Map(reports.map(r=>[r.id,evidencePhotos(r.id)]))).rows[0];
  assert.equal(row.reviewedJobs,3);
  assert.equal(row.excludedLegacyDocumentation,1);
  assert.equal(row.metrics.documentation.sample,2);
  assert.equal(row.score,null);
});
