import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

// Static release-contract tests. These do NOT execute PostgreSQL or prove live RLS,
// row locking, concurrency, token provenance, or physical GPS authenticity.
const read = (path: string) => readFileSync(path, 'utf8');
const sha256 = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');

test('AH SEC-R01 historical SQL and RUN-AF apply are unchanged from RUN-AG archive', () => {
  const baseline = {
    'supabase/migrations/00_baseline.sql': '0c0a8c7fc7d2446362819693fe5d85e834758223c828389e122c003c92f6d5be',
    'supabase/migrations/01_atomic_transactions.sql': '9ccdb13d1626b98dcaf96f7b89d4c01200e25ea8250ced9c4aaae44ecb2bd4cf',
    'supabase/migrations/02_fix_drift_and_rpc.sql': '527dc379cc100ebf856878505e41a309ee7998aad078f094c07e31a903aa59b4',
    'supabase/migrations/03_tenant_hardening.sql': '49be060d9063f21eda170240bec0068bbafe8fe968d44fb7dc7be4f56e7830e0',
    'supabase/migrations/04_rls_policies.sql': 'a08b9fe291bf44f06f9e742acd672d3c7c19aa87fb148daa4e7dae44ec54b614',
    'supabase/migrations/05_quotation_automation_drf_apr.sql': 'e303a3b6b9a2dbf5e8d527d61c2bbefd6fc72003252ce3962230bfd68f87dae6',
    'supabase/migrations/06_fix_invite_auth_and_autoconfirm.sql': 'fed9b9ddc63955b0f186630966c6c575e4a52717439cd76532842d0f78552607',
    'supabase/migrations/07_dual_signature_and_spk_multivisit.sql': 'ace688b16b4352d271559cfe9ec823ecf7203fa5a9f89121e15a9f2036a02583',
    'release/RUN-AF/02_RUN_AF_APPLY.sql': '6e38a0c03f57de29b9cc116e7f72053d4387c3827c4c38e6bd3236917d8a5b41',
  };
  for (const [path, expected] of Object.entries(baseline)) {
    assert.equal(sha256(path), expected, path);
  }
});

test('AH SEC-R02 GPS permission and existing tracker source unchanged from RUN-AG archive', () => {
  const baseline = {
    'src/shared/api/location.ts': '4a35d5d9d772584a233e4e32c963b67bd2fc6f6294d35b0ef18ef7b30c5ef523',
    'src/shared/utils/deviceGps.ts': '29149081a63685490bb2f49b1efd45bdfa6762e23ae22b74607c993c8a50ba44',
    'src/app/providers/TechnicianGpsGate.tsx': '0df20e67e9f2411887d500cba6d3567b08f97100e0e029b8f6a7e40640650e96',
  };
  for (const [path, expected] of Object.entries(baseline)) {
    assert.equal(sha256(path), expected, path);
  }
});

test('AH SEC-I01 web and alternate HTTP attendance use the same caller-bound SQL issue/commit boundary', () => {
  const web = read('src/shared/api/workReports.ts');
  const commit = read('src/shared/api/attendanceCommit.ts');
  const http = read('backend-src/modules/workReports/workReportRoutes.ts');
  const httpCaller = read('backend-src/lib/callerSupabase.ts');
  assert.match(web, /challenge:\s*args\s*=>\s*actor\.client\.rpc\('fieldwork_ah_issue_challenge', args\)/);
  assert.match(web, /rpc:\s*args\s*=>\s*actor\.client\.rpc\('fieldwork_commit_attendance', args\)/);
  assert.match(commit, /prepareAttendancePayload\(id, action, payload, deps\.challenge, deps\.ensureActor\)/);
  assert.match(commit, /p_evidence:\s*rpcPayload/);
  assert.match(http, /const client = getCallerClient\(req\);[\s\S]*prepareAttendancePayload\(id, action, p_evidence,[\s\S]*client\.rpc\('fieldwork_ah_issue_challenge', args\)/);
  assert.match(http, /if \(!hasPersistedAttendance\(report, action\)\) \{/);
  assert.match(http, /client\.rpc\('fieldwork_commit_attendance',\s*\{ p_report_id: id, p_action: action, p_evidence: rpcEvidence/);
  assert.match(httpCaller, /createClient\(url, anonKey, \{ accessToken: async \(\) => token \}\)/);
  assert.doesNotMatch(httpCaller, /createClient\([^\n]+(?:SERVICE_ROLE|serviceRole)/);
});

test('AH SEC-I02 browser helper does not authorize with simulated GPS/travel or log evidence', () => {
  const helper = read('src/shared/api/attendanceChallenge.ts');
  const commit = read('src/shared/api/attendanceCommit.ts');
  assert.doesNotMatch(helper, /console\.(?:log|warn|error|info)|localStorage|sessionStorage/);
  assert.doesNotMatch(commit, /evaluateTravel|ahHaversineMeters|AH_TRAVEL_POLICY|isMock|NATIVE_ATTESTED/);
  assert.match(helper, /new TextEncoder\(\)\.encode\(serialized\)/);
  assert.match(helper, /return \{ ahChallengeId: result\.challengeId, ahPayload: serialized \}/);
});

const ahApply = 'release/RUN-AH/02_RUN_AH_APPLY_CLONE_ONLY.sql';
const sqlBody = (path: string, tag: string) => {
  const script = read(path);
  const delimiter = '$' + tag + '$';
  const start = script.indexOf('AS ' + delimiter);
  assert.ok(start >= 0, 'Missing SQL body: ' + tag);
  const bodyStart = start + ('AS ' + delimiter).length;
  const end = script.indexOf(delimiter, bodyStart);
  assert.ok(end > bodyStart, 'Unterminated SQL body: ' + tag);
  return script.slice(bodyStart, end).replace(/\r\n/g, '\n').trim();
};

test('AH SEC-S01 clone apply default-denied with RUN-AF anchors and unchanged private-feedback/RLS guards', () => {
  const script = read(ahApply);
  assert.match(script, /SET LOCAL fieldwork\.run_ah_confirm = 'NO'/);
  assert.match(script, /I_CONFIRM_ISOLATED_DUMMY_CLONE_WITH_VERIFIED_RESTORE/);
  assert.doesNotMatch(script, /I_CONFIRM_[A-Z_]*(?:SHARED|LIVE|PRODUCTION|ERP)[A-Z_]*/);
  assert.match(script, /BEGIN;/);
  assert.match(script, /COMMIT;/);
  for (const hash of ['3316d969e68d5198e3eacba1c0397222', 'f0df2b34cc7c9b60678c11338025d502',
    '666ff6833038baaf5a40482c3c115566', 'af81b27757510245baa1fd9a6692e883', '3e6760ce581b9bbe09fba2a89815bab0',
    'cb7c0019ec5751b3fc4c65807a9c04e1']) {
    assert.ok(script.includes(hash), 'absent metadata anchor: ' + hash);
  }
  assert.match(script, /relrowsecurity/);
  assert.match(script, /fieldwork_k_%'\)<>15/);
  assert.doesNotMatch(script, /DISABLE ROW LEVEL SECURITY/);
});

test('AH SEC-S02 private schema locks down API roles and original AF helper; public grants stay narrow', () => {
  const script = read(ahApply);
  for (const table of ['policy','attendance_challenges','attendance_assessments','migration_checkpoint']) {
    assert.ok(script.includes('ALTER TABLE fieldwork_ah_private.' + table + ' ENABLE ROW LEVEL SECURITY;'));
  }
  assert.match(script, /REVOKE ALL ON SCHEMA fieldwork_ah_private FROM PUBLIC, anon, authenticated, service_role/);
  assert.match(script, /REVOKE ALL ON ALL TABLES IN SCHEMA fieldwork_ah_private FROM PUBLIC, anon, authenticated, service_role/);
  assert.match(script, /ALTER FUNCTION public\.fieldwork_commit_attendance\(uuid,text,jsonb\) SET SCHEMA fieldwork_ah_private/);
  assert.match(script, /REVOKE ALL ON FUNCTION fieldwork_ah_private\.commit_attendance_af\(uuid,text,jsonb\) FROM PUBLIC, anon, authenticated, service_role/);
  assert.match(script, /GRANT EXECUTE ON FUNCTION public\.fieldwork_ah_issue_challenge\(uuid,text,text\),public\.fieldwork_ah_read_assessment\(uuid\) TO authenticated;/);
  assert.doesNotMatch(script, /GRANT[^;]* ON (?:ALL TABLES IN SCHEMA |SCHEMA |FUNCTION )?fieldwork_ah_private[^;]*;/i);
  assert.match(script, /GRANT EXECUTE ON FUNCTION public\.fieldwork_commit_attendance\(uuid,text,jsonb\) TO authenticated,service_role;/);
});

test('AH SEC-S03 independently computed SQL body hashes match postcondition literals', () => {
  const script = read(ahApply);
  for (const tag of ['issue','wrapper','read']) {
    const body = sqlBody(ahApply, tag);
    const hash = createHash('md5').update(body, 'utf8').digest('hex');
    assert.ok(script.includes("'" + hash + "'"), tag + ' body hash not anchored: ' + hash);
  }
});

test('AH SEC-S04 exact retry precedes new challenge enforcement; session + actor + company + action bound', () => {
  const wrapper = sqlBody(ahApply, 'wrapper');
  const issue = sqlBody(ahApply, 'issue');
  const mutex = wrapper.indexOf('pg_advisory_xact_lock');
  const reportLock = wrapper.indexOf('FOR UPDATE', mutex);
  const retry = wrapper.indexOf('Under report lock, only known committed actions', reportLock);
  const enforce = wrapper.indexOf('IF NOT envelope AND pol.challenge_enforced', retry);
  const baselineWrite = wrapper.indexOf('receipt:=fieldwork_ah_private.commit_attendance_af', enforce);
  const assessment = wrapper.indexOf('INSERT INTO fieldwork_ah_private.attendance_assessments', baselineWrite);
  const consume = wrapper.indexOf('SET consumed_at=clock_timestamp()', assessment);
  assert.ok(mutex >= 0 && reportLock > mutex && retry > reportLock && enforce > retry &&
    baselineWrite > enforce && assessment > baselineWrite && consume > assessment);
  // Baseline exact normalized fingerprint and operationActor logic remains in private AF function
  // (actual runtime semantics and lock graph must be verified on clone).
  assert.match(wrapper.slice(retry,enforce), /q\.company_id=a\.company_id AND q\.actor_id=a\.id AND q\.report_id=r\.id AND q\.action=p_action/);
  assert.match(wrapper.slice(retry,enforce), /q\.payload_sha256=digest AND q\.session_sha256=session_digest AND q\.consumed_at IS NOT NULL/);
  assert.match(wrapper.slice(retry,enforce), /RETURN fieldwork_ah_private\.commit_attendance_af\(p_report_id,p_action,original_evidence\)/);
  for (const body of [wrapper, issue]) {
    assert.match(body, /id=auth\.uid\(\) AND is_active AND role::text='TEKNISI_LAPANGAN'/);
    assert.ok(body.includes("auth.jwt()->>'session_id'"));
    assert.match(body, /sha256\(convert_to\(lower\(session_id\),'UTF8'\)\)/);
  }
  assert.match(wrapper, /octet_length\(raw_payload\)>12000000/);
  assert.match(wrapper, /q\.session_sha256=session_digest AND q\.policy_mode=pol\.mode AND q\.policy_version=pol\.version/);
  assert.match(issue, /interval '120 seconds'/);
  assert.match(issue, /interval '60 seconds'\)\s*>=6/);
});

test('AH SEC-T01 travel uses same actor/company sidecar and server photo time, conservative metrics; no native claim', () => {
  const script = read(ahApply);
  const wrapper = sqlBody(ahApply,'wrapper');
  assert.match(wrapper, /WHERE s\.company_id=a\.company_id AND s\.actor_id=a\.id/);
  assert.match(wrapper, /op_at:=new_photo\.captured_at;/);
  assert.match(wrapper, /prev\.evidence_snapshot_sha256 IS DISTINCT FROM/);
  assert.match(wrapper, /elapsed_s<30/);
  assert.match(wrapper, /elapsed_s>21600/);
  assert.match(wrapper, /new_photo\.accuracy>100/);
  assert.match(wrapper, /old_photo\.accuracy>100/);
  assert.match(wrapper, /greatest\(0,public\.fieldwork_k_distance\([\s\S]*?-old_photo\.accuracy-new_photo\.accuracy\)/);
  assert.match(wrapper, /IF d_lower>1000 AND speed_lower>160/);
  assert.doesNotMatch(wrapper, /FROM public\.user_locations|UPDATE public\.risk_config/);
  assert.match(script, /CHECK \(provenance = 'WEB_UNVERIFIED'\)/);
  assert.match(script, /CHECK \(device_integrity = 'WEB_UNVERIFIED'\)/);
  assert.match(script, /CHECK \(\(challenge_id IS NULL\) = \(evidence_integrity='UNBOUND'\)\)/);
  assert.match(wrapper, /CASE WHEN envelope THEN 'CHALLENGE_BOUND' ELSE 'UNBOUND' END/);
});

test('AH SEC-A01 Admin read is scoped and only projects non-sensitive assessment summary', () => {
  const body = sqlBody(ahApply, 'read');
  assert.match(body, /id=auth\.uid\(\) AND a\.company_id=w\.company_id/);
  assert.match(body, /a\.is_active AND a\.role::text IN \('ADMIN','SUPERADMIN'\)/);
  assert.match(body, /public\.fieldwork_k_report_scope\(w\.id,'ADMIN'\)/);
  assert.match(body, /s\.company_id=cid AND s\.report_id=p_report_id/);
  assert.doesNotMatch(body, /payload_sha256|session_sha256|challenge_id|photo_id|actor_id|latitude|longitude|customer_feedback|\btoken\b/);
});

const ahDir = 'release/RUN-AH/';
test('AH SEC-S05 preview/verify read-only; verify/revert pin exact candidate hashes', () => {
  const preview = read(ahDir + '01_RUN_AH_PREVIEW_READONLY.sql');
  const verify = read(ahDir + '03_RUN_AH_VERIFY_READONLY.sql');
  const revert = read(ahDir + '04_RUN_AH_REVERT_CLONE_ONLY.sql');
  for (const script of [preview, verify]) {
    const code = script.replace(/^\s*--[^\n]*$/gm,'');
    assert.match(code, /BEGIN READ ONLY;/);
    assert.match(code, /'runtime_proved',false/);
    assert.doesNotMatch(code, /\b(?:CREATE (?:SCHEMA|TABLE|FUNCTION)|ALTER (?:SCHEMA|TABLE|FUNCTION)|DROP (?:SCHEMA|TABLE|FUNCTION)|INSERT INTO |UPDATE [a-z._]+ SET |DELETE FROM |TRUNCATE )/i);
  }
  for (const tag of ['issue','wrapper','read']) {
    const h = createHash('md5').update(sqlBody(ahApply,tag),'utf8').digest('hex');
    assert.ok(verify.includes("'" + h + "'"), 'verify hash: ' + tag);
    assert.ok(revert.includes("'" + h + "'"), 'revert hash: ' + tag);
  }
});

test('AH SEC-S06 revert preserves audit rows and restores original AF identity; policy script cannot enable enforcement', () => {
  const revert = read(ahDir + '04_RUN_AH_REVERT_CLONE_ONLY.sql');
  const code = revert.replace(/^\s*--[^\n]*$/gm,'');
  const toggle = read(ahDir + '05_RUN_AH_SET_OBSERVE_MODE_CLONE_ONLY.sql');
  assert.match(code, /SET LOCAL fieldwork\.run_ah_confirm='NO'/);
  assert.match(code, /AND p\.oid=cp\.baseline_oid AND p\.proowner=cp\.baseline_owner/);
  assert.match(code, /ALTER FUNCTION fieldwork_ah_private\.fieldwork_commit_attendance\(uuid,text,jsonb\) SET SCHEMA public/);
  assert.match(code, /GRANT EXECUTE ON FUNCTION public\.fieldwork_commit_attendance\(uuid,text,jsonb\) TO authenticated,service_role/);
  assert.doesNotMatch(code, /\bDELETE FROM\b|\bTRUNCATE\b|\bDROP (?:TABLE|SCHEMA)\b|\bCASCADE\b/i);
  assert.match(toggle, /SET LOCAL fieldwork\.run_ah_confirm='NO'/);
  assert.match(toggle, /SET LOCAL fieldwork\.run_ah_company='NO'/);
  assert.match(toggle, /SET LOCAL fieldwork\.run_ah_mode='NO'/);
  assert.match(toggle, /requested_mode NOT IN \('OBSERVE','OFF'\)/);
  assert.match(toggle, /challenge_enforced=false/);
  assert.doesNotMatch(toggle, /challenge_enforced\s*=\s*true/);
});
