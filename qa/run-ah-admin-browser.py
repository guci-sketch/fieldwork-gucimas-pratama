"""Synthetic browser regression for RUN-AH Admin detail. Actual compiled UI, mocked API;
no database/Auth service, no real data and no evidence of SQL enforcement."""
import base64, json, os, time
from urllib.parse import urlsplit, parse_qs
from playwright.sync_api import sync_playwright, expect

BASE=os.environ.get('AH_TEST_ORIGIN','http://127.0.0.1:3179')
assert urlsplit(BASE).hostname=='127.0.0.1'
AUTH='http://127.0.0.1:54321'
COMPANY='00000000-0000-4000-a000-000000000001'
UID='00000000-0000-4000-a000-000000000002'
TECH='00000000-0000-4000-a000-000000000003'
PROJECT='00000000-0000-4000-a000-000000000004'
REPORT='00000000-0000-4000-a000-000000000005'
EMAIL='qa-browser@fieldwork.invalid'
NOW='2026-12-28T08:00:00Z'
expires=int(time.time()+3600)
def b64(v): return base64.urlsafe_b64encode(json.dumps(v).encode()).decode().rstrip('=')
TOKEN=b64({'alg':'HS256','typ':'JWT'})+'.'+b64({'sub':UID,'aud':'authenticated','exp':expires,'role':'authenticated'})+'.c3ludGhldGlj'
user={'id':UID,'aud':'authenticated','role':'authenticated','email':EMAIL,'email_confirmed_at':NOW,'created_at':NOW,'user_metadata':{},'app_metadata':{},'is_anonymous':False}
session={'access_token':TOKEN,'refresh_token':'synthetic-session-only','token_type':'bearer','expires_in':3600,'expires_at':expires,'user':user}
profile={'id':UID,'company_id':COMPANY,'name':'QA Local','email':EMAIL,'role':'ADMIN','is_active':True,'phone':None,'nip':None}
tech={'id':TECH,'company_id':COMPANY,'name':'QA Technician','email':'tech@fieldwork.invalid','role':'TEKNISI_LAPANGAN','is_active':True}
project={'id':PROJECT,'company_id':COMPANY,'project_name':'QA RUN-AH Synthetic','client_name':'QA_ONLY_SYNTHETIC_CLIENT_LONG_NAME_123456789ABCDEFGHIJK',
         'latitude':-6.2,'longitude':106.8,'radius':100,'address':'Synthetic only','service_type':'GENERAL_PEST_CONTROL','created_by':UID}
report={'id':REPORT,'company_id':COMPANY,'project_id':PROJECT,'executor_id':TECH,'status':'COMPLETED','check_in_at':NOW,
        'check_in_latitude':-6.2,'check_in_longitude':106.8,'check_in_accuracy':10,'check_in_distance':2,'check_in_valid':True,
        'check_out_at':'2026-12-28T09:00:00Z','check_out_latitude':-6.2,'check_out_longitude':106.8,'check_out_accuracy':10,'check_out_distance':2,
        'check_out_valid':True,'duration_seconds':3600,'risk_score':0,'risk_level':'NORMAL','created_at':NOW,'updated_at':NOW,
        'projects':project,'users':tech,'team_members':[],'treatment_records':[],'risk_events':[],'documentation_photos':[]}
assessment=[{'action':'CHECK_IN','assessedAt':NOW,'result':'INCONCLUSIVE','reason':'NO_HISTORY','provenance':'WEB_UNVERIFIED',
             'deviceIntegrity':'WEB_UNVERIFIED','evidenceIntegrity':'CHALLENGE_BOUND','policyMode':'OBSERVE','policyVersion':1,
             'distanceLowerBoundM':None,'speedLowerBoundKmh':None},
            {'action':'CHECK_OUT','assessedAt':'2026-12-28T09:00:00Z','result':'SUSPECTED_ANOMALY','reason':'TRAVEL_THRESHOLD',
             'provenance':'WEB_UNVERIFIED','deviceIntegrity':'WEB_UNVERIFIED','evidenceIntegrity':'CHALLENGE_BOUND',
             'policyMode':'OBSERVE','policyVersion':1,'distanceLowerBoundM':170000,'speedLowerBoundKmh':170}]
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('AH_CHROMIUM_PATH','/usr/bin/chromium'),
        args=['--no-sandbox','--disable-dev-shm-usage'])
    passed=0
    for mode,width in [('observe',390),('observe',1280),('off',1280),('rpc-missing',1280),('error',1280)]:
        ctx=browser.new_context(viewport={'width':width,'height':900},reduced_motion='reduce')
        calls=[]
        def intercept(route):
            req=route.request; u=urlsplit(req.url)
            if req.url.startswith(BASE+'/'):
                route.continue_(); return
            if not req.url.startswith(AUTH+'/'):
                route.abort(); return
            path=u.path; calls.append((req.method,path))
            headers={'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,OPTIONS,PATCH,DELETE,HEAD',
                     'access-control-allow-headers':'*','access-control-expose-headers':'content-range','content-type':'application/json'}
            if req.method=='OPTIONS': route.fulfill(status=204,headers=headers); return
            def respond(v,status=200,is_rows=False):
                if is_rows:
                    headers['content-range']='0-'+str(max(0,len(v)-1))+'/'+str(len(v)) if v else '*/0'
                    if 'vnd.pgrst.object' in req.headers.get('accept',''):
                        v=v[0] if len(v)==1 else None
                route.fulfill(status=status,headers=headers,body='' if req.method=='HEAD' else json.dumps(v))
            if path=='/auth/v1/token': respond(session); return
            if path=='/auth/v1/user': respond(user); return
            if path=='/rest/v1/users':
                q=parse_qs(u.query)
                vals=[tech] if 'role' in q and 'TEKNISI_LAPANGAN' in str(q['role']) else [profile]
                respond(vals,is_rows=True); return
            if path=='/rest/v1/companies': respond([{'id':COMPANY,'name':'QA Local Company','status':'ACTIVE'}],is_rows=True); return
            if path=='/rest/v1/work_reports': respond([report],is_rows=True); return
            if path=='/rest/v1/projects': respond([project],is_rows=True); return
            if path=='/rest/v1/rpc/fieldwork_read_pic_feedback': respond(None); return
            if path=='/rest/v1/rpc/fieldwork_ah_read_assessment':
                if mode=='rpc-missing': respond({'code':'PGRST202','message':'Could not find the function public.fieldwork_ah_read_assessment(p_report_id) in the schema cache'},404)
                elif mode=='error': respond({'code':'42501','message':'private internal error'},403)
                else: respond(assessment if mode=='observe' else [])
                return
            respond([],is_rows=True)
        ctx.route('**/*',intercept)
        page=ctx.new_page()
        page.goto(BASE+'/login',wait_until='domcontentloaded')
        expect(page.get_by_role('heading',name='Masuk',exact=True)).to_be_visible(timeout=25000)
        page.get_by_placeholder('nama@gucimaspratama.co.id').fill(EMAIL)
        page.get_by_placeholder('Masukkan kata sandi').fill('SyntheticOnly123!')
        page.get_by_role('button',name='Masuk',exact=True).click()
        expect(page.get_by_text('Tim & Akun',exact=True).first).to_be_visible(timeout=20000 if width>=1280 else 7000) if width>=1280 else expect(page.get_by_text('Dashboard',exact=True).first).to_be_attached(timeout=20000)
        expect(page.get_by_test_id('gps-recovery-alert')).to_have_count(0)
        # Mobile sidebar may be hidden, but the authenticated desktop report table works for all test sizes.
        if width<1280:
            page.set_viewport_size({'width':1280,'height':900})
        page.get_by_text('Laporan Kerja',exact=True).first.click()
        expect(page.get_by_text('QA RUN-AH Synthetic',exact=True).first).to_be_visible(timeout=20000)
        page.get_by_role('button',name='Buka Detail').first.click()
        expect(page.get_by_text('Catatan Evaluasi & Anomali',exact=True)).to_be_visible(timeout=20000)
        page.wait_for_timeout(350)
        if width<1280: page.set_viewport_size({'width':width,'height':900})
        for _ in range(40):
            if ('POST','/rest/v1/rpc/fieldwork_ah_read_assessment') in calls: break
            page.wait_for_timeout(100)
        assert ('POST','/rest/v1/rpc/fieldwork_ah_read_assessment') in calls
        card=page.get_by_role('region',name='Evaluasi integritas lokasi internal')
        if mode=='observe':
            expect(card).to_be_visible(timeout=15000)
            expect(card).to_contain_text('Bukti belum cukup')
            expect(card).to_contain_text('Perlu pemeriksaan Admin/QC')
            expect(card).to_contain_text('bukan bukti kecurangan')
            expect(card).to_contain_text('Bukti terikat ke challenge server; bukan verifikasi sensor.')
            assert card.evaluate('(e)=>e.scrollWidth <= e.clientWidth+2')
        elif mode=='error':
            expect(page.get_by_text('Evaluasi integritas lokasi belum dapat dimuat.',exact=False)).to_be_visible(timeout=15000)
            expect(card).to_have_count(0)
        else:
            page.wait_for_timeout(500)
            expect(card).to_have_count(0)
            expect(page.get_by_text('Evaluasi integritas lokasi belum dapat dimuat.',exact=False)).to_have_count(0)
        print('PASS mocked browser',mode,width,flush=True); passed+=1
        ctx.close()
    browser.close()
print('TOTAL',passed,'PASS (mocked Auth/REST only; no SQL runtime)',flush=True)
