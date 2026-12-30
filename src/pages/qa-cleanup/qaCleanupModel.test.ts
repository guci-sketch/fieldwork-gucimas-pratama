import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildQaSelection, parseQaHiddenIds, parseQaList, parseQaPreview, parseQaReceipt, qaIdentity, qaImpact, type QaRow } from './qaCleanupModel';

const id='00000000-0000-4000-a000-000000000001',other='00000000-0000-4000-a000-000000000002',token='00000000-0000-4000-a000-000000000003';
const now='2026-12-29T02:00:00.000Z';
const row:QaRow={entityType:'REPORT',entityId:id,revision:2,label:'Fixture QA',state:'ACTIVE',eligible:true,reason:null,runLabel:'QA',dependencies:{photos:6}};
test('QA list and selection preserve typed identity and revision, reject blocked/mismatched rows',()=>{
 assert.deepEqual(parseQaList({items:[row],total:1},'ACTIVE','REPORT'),{items:[row],total:1});
 assert.deepEqual(buildQaSelection([row],new Set([qaIdentity(row)]),'ACTIVE'),[{entityType:'REPORT',entityId:id,revision:2}]);
 assert.throws(()=>buildQaSelection([{...row,eligible:false}],new Set([qaIdentity(row)]),'ACTIVE'));
 assert.throws(()=>buildQaSelection([row],new Set(['REPORT:'+other]),'ACTIVE'));
 assert.throws(()=>parseQaList({items:[row,row],total:2},'ACTIVE','ALL'));
 assert.throws(()=>parseQaList({items:[row],total:1},'ARCHIVED','ALL'));
 assert.throws(()=>parseQaList({items:[{...row,entityId:'not-a-uuid'}],total:1},'ACTIVE','ALL'));
});
test('QA preview binds exact revision/identity/action; receipt rejects partial or unrelated results',()=>{
 const selection=buildQaSelection([row],new Set([qaIdentity(row)]),'ACTIVE');
 const preview=parseQaPreview({token,expiresAt:now,action:'archive',items:[row]},'archive',selection);
 const raw={token,action:'archive',items:[{entityType:'REPORT',entityId:id,state:'ARCHIVED'}],appliedAt:now};
 assert.deepEqual(parseQaReceipt(raw,preview),raw);
 assert.throws(()=>parseQaPreview({token,expiresAt:now,action:'archive',items:[{...row,revision:3}]},'archive',selection));
 assert.throws(()=>parseQaReceipt({...raw,token:other},preview));
 assert.throws(()=>parseQaReceipt({...raw,items:[]},preview));
 assert.throws(()=>parseQaReceipt({...raw,items:[{...raw.items[0],entityId:other}]},preview));
});
test('hidden list contract rejects injection, duplicate and over-cap values',()=>{
 assert.deepEqual(parseQaHiddenIds({report_ids:[id],project_ids:[other]}),{report_ids:[id],project_ids:[other]});
 for (const v of [[id,id],['x),id.eq.foo'],Array(101).fill(id),null])
   assert.throws(()=>parseQaHiddenIds({report_ids:v,project_ids:[]}));
 assert.match(qaImpact('USER','archive'),/ERP/);
 assert.match(qaImpact('REPORT','archive'),/tetap tersimpan/);
});
test('QA SQL static boundary: no business deletion, four public RPCs, target guard, scope and restore check',()=>{
 const sql=readFileSync('release/RUN-AJ/10_RUN_AJ_CLEANUP_SHARED_APPLY.sql','utf8');
 assert.match(sql,/fieldwork\.run_aj_ack = 'NO'/);
 assert.match(sql,/fieldwork\.run_aj_target = 'NO'/);
 assert.match(sql,/I_CONFIRM_DISPOSABLE_REHEARSAL_NOT_SHARED/);
 assert.doesNotMatch(sql,/\bDELETE\s+FROM\b|\bTRUNCATE\s+TABLE\b|\bDROP\s+TABLE\b|UPDATE\s+public\.(?:projects|work_reports|quotations)/i);
 assert.match(sql,/UPDATE public\.users u SET is_active=\(q\.action='restore'\)/);
 assert.match(sql,/a\.email_confirmed_at IS NOT NULL AND lower\(a\.email\)=lower\(u\.email\)/);
 assert.match(sql,/w\.check_out_at IS NOT NULL AND w\.status::text IN \('COMPLETED','REVIEWED'\)/);
 assert.match(sql,/cardinality\(report_ids\)>100 OR cardinality\(project_ids\)>100/);
 assert.match(sql,/q\.receipt IS NOT NULL THEN RETURN q\.receipt/);
 assert.match(sql,/LOCK TABLE public\.work_reports IN SHARE ROW EXCLUSIVE MODE/);
 assert.equal((sql.match(/CREATE FUNCTION public\.fieldwork_qa_cleanup_/g)||[]).length,4);
 assert.equal((sql.match(/ENABLE ROW LEVEL SECURITY/g)||[]).length,2);
 assert.match(sql,/REVOKE ALL ON ALL FUNCTIONS IN SCHEMA fieldwork_aj_cleanup_private FROM PUBLIC,anon,authenticated,service_role/);
 assert.match(sql,/IF NOT FOUND OR r\.revision<>\(x->>'revision'\)::integer/);
 const enroll=readFileSync('release/RUN-AJ/12_RUN_AJ_CLEANUP_ENROLL_OWNER_ONLY.sql','utf8');
 assert.match(enroll,/v_company uuid:=NULL/);
 assert.match(enroll,/v_manifest jsonb:='\[\]'/);
 assert.match(enroll,/I_CONFIRM_EACH_UUID_IS_VERIFIED_QA_DUMMY_IN_THIS_COMPANY/);
});
