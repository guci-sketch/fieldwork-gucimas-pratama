"""Structural and body hash QA; no SQL server mutation, not PostgreSQL syntax/runtime proof."""
from pathlib import Path
import hashlib, re
D=Path(__file__).resolve().parent
files={p.name:p.read_text() for p in D.glob('0*.sql')}
assert len(files)==8
passed=[]
def check(name,cond):
    if not cond: raise AssertionError(name)
    passed.append(name)

for name,s in sorted(files.items()):
    tags=re.findall(r'\$[A-Za-z_][A-Za-z_0-9]*\$|\$\$',s)
    check(name+' balanced tagged delimiters',all(tags.count(t)%2==0 for t in set(tags)))
    check(name+' transaction envelope',re.search(r'^BEGIN(?: READ ONLY)?;',s,re.M) is not None and re.search(r'^COMMIT;',s,re.M) is not None)
    if 'READONLY' in name:
        check(name+' one outer SELECT JSON',s.count(' AS run_aj_preflight;')==1 if name.startswith('01_') else s.count(' AS run_aj_verify;')==1 if name.startswith('05_') else True)
    else:
        check(name+' explicit shared/rehearsal guard defaults STOP',s.index("SET LOCAL fieldwork.run_aj_ack = 'NO';")<s.index('DO $aj_gate$') and "SET LOCAL fieldwork.run_aj_target = 'NO';" in s and 'I_CONFIRM_SHARED_ERP_BACKUP_RESTORE_APPROVED_MAINTENANCE' in s and 'I_CONFIRM_DISPOSABLE_REHEARSAL_NOT_SHARED' in s)
        check(name+' no clone bypass acknowledgement', 'I_CONFIRM_ISOLATED_DUMMY_CLONE_WITH_VERIFIED_RESTORE' not in s)
        check(name+' guard before lock/DDL',s.index('END $aj_gate$;')<min((m.start() for m in re.finditer(r'^(?:LOCK|CREATE|ALTER|DROP|REVOKE|GRANT) ',s,re.M)),default=len(s)))
AH=files['04_GPS_SHARED_INSTALL.sql']
AH0=(D.parent/'RUN-AH'/'02_RUN_AH_APPLY_CLONE_ONLY.sql').read_text()
check('Original reviewed AH SQL after lock unchanged byte-for-byte',AH[AH.index('LOCK TABLE public.work_reports'):]==AH0[AH0.index('LOCK TABLE public.work_reports'):])
for tag,exp in [('issue','ec9f9fcdf62573731f8a98abee257874'),('wrapper','315279c97398f930742f18772f9c2b01'),('read','9b78f378b24f326170929c2452046f96')]:
    body=re.search(r'AS \$'+tag+r'\$(.*?)\$'+tag+r'\$;',AH,re.S).group(1).strip()
    check('AH '+tag+' exact body hash',hashlib.md5(body.encode()).hexdigest()==exp)
check('AF baseline hash/child guard preserved and private relocation',all(x in AH for x in ('3316d969e68d5198e3eacba1c0397222','f0df2b34cc7c9b60678c11338025d502','ALTER FUNCTION public.fieldwork_commit_attendance(uuid,text,jsonb) SET SCHEMA fieldwork_ah_private;','EXISTS(SELECT 1 FROM fieldwork_ah_private.policy)')))
ledger=files['02_LEDGER_HARDEN_SHARED.sql']
check('ledger RLS without browser grant/column mutation', 'REVOKE ALL PRIVILEGES ON TABLE public.schema_migrations FROM PUBLIC, anon, authenticated;' in ledger and 'ALTER TABLE public.schema_migrations ENABLE ROW LEVEL SECURITY;' in ledger and 'FORCE ROW LEVEL SECURITY' not in ledger and re.search(r'^(INSERT|DELETE|UPDATE|TRUNCATE)\b',ledger,re.M) is None)
check('ledger owner/service SELECT+INSERT postcondition', 'has_table_privilege(current_user,t,\'INSERT\')' in ledger and 'has_table_privilege(\'service_role\',t,\'INSERT\')' in ledger)
AI=files['03_CUSTOMER_DIRECTORY_SHARED.sql'];V=files['05_SHARED_VERIFY_READONLY.sql']
defs=re.findall(r'CREATE FUNCTION ([.\w]+)\([^\n]*\).*?AS (\$\w*\$)(.*?)\2;',AI,re.S)
check('4 customer helpers/RPCs discovered',len(defs)==4)
for name,tag,body in defs:
    h=hashlib.md5(body.strip().encode()).hexdigest()
    check(name+' exact body hash appears in postcheck+verifier',h in AI and h in V)
check('same API signatures', 'public.fieldwork_customer_directory_list(p_company uuid) RETURNS jsonb' in AI and 'public.fieldwork_customer_directory_mutate(p_company uuid,p_action text,p_id uuid,p_revision integer,p_payload jsonb)' in AI)
check('department admin + active tenant + locks after advisory',AI.count("PERFORM 1 FROM public.companies c WHERE c.id=p_company AND c.status::text IN ('ACTIVE','TRIAL') FOR SHARE;")==2 and AI.count("PERFORM 1 FROM public.users u WHERE u.id=auth.uid() AND u.company_id=p_company AND u.is_active AND u.role::text='ADMIN' FOR SHARE;")==2)
check('bounded customer/alias sizes and ambiguity block',all(x in AI for x in ('LIMIT 1001','LIMIT 1000','>=32','Ambiguous legacy name','Unexpected archive data')))
check('no public DML in directory',re.search(r'\b(?:INSERT INTO|DELETE FROM|UPDATE|ALTER TABLE|TRUNCATE)\s+public\.',AI) is None)
P=files['06_GPS_SHARED_POLICY.sql']
check('observe company-wide acknowledgement; enforcement blocked', "requested_mode NOT IN ('OBSERVE','OFF')" in P and "I_CONFIRM_OBSERVE_AFFECTS_ALL_CLIENTS_FOR_THIS_TENANT" in P and "challenge_enforced=false" in P)
R=files['07_GPS_REVERT_SHARED.sql']
check('revert to baseline not destructive table operations', 'SET SCHEMA public;' in R and re.search(r'^(DROP TABLE|TRUNCATE|DELETE FROM)\b',R,re.M) is None)
for item in passed:print('PASS STATIC:',item)
print('STATIC_CASES=',len(passed),'PASSED=',len(passed),'FAILED=0; DDL runtime NOT RUN')
