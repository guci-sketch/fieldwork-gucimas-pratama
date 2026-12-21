"""Local-only browser blackbox with synthetic Auth/Data API replies; no live DB.
Start build/dev server bound to loopback, VITE_SUPABASE_URL=http://127.0.0.1:54321
and a dummy anon key. All network outside loopback is blocked. No fixture secrets.
"""
from playwright.sync_api import sync_playwright, expect
import base64, json, os, time
from urllib.parse import urlsplit

BASE=os.environ.get('AB_TEST_ORIGIN','http://127.0.0.1:3178')
assert urlsplit(BASE).hostname=='127.0.0.1'
AUTH='http://127.0.0.1:54321'
COMPANY='00000000-0000-4000-a000-000000000001'
UID='00000000-0000-4000-a000-000000000002'
EMAIL='qa-browser@fieldwork.invalid'
expires=int(time.time()+3600)
def b64(v): return base64.urlsafe_b64encode(json.dumps(v).encode()).decode().rstrip('=')
TOKEN=b64({'alg':'HS256','typ':'JWT'})+'.'+b64({'sub':UID,'aud':'authenticated','exp':expires,'role':'authenticated'})+'.c3ludGhldGlj'
passed=[]
def ok(case):
    passed.append(case); print('PASS',case,flush=True)

with sync_playwright() as p:
    browser=p.chromium.launch(**({'executable_path':os.environ['AB_CHROMIUM_PATH']} if os.environ.get('AB_CHROMIUM_PATH') else {}),args=['--no-sandbox','--disable-dev-shm-usage'])
    def context(role=None, active=True, mobile=False):
        ctx=browser.new_context(viewport={'width':390,'height':844} if mobile else {'width':1280,'height':900},
            geolocation={'latitude':1.0,'longitude':1.0,'accuracy':10}, reduced_motion='reduce')
        user={'id':UID,'aud':'authenticated','role':'authenticated','email':EMAIL,'email_confirmed_at':'2026-01-01T00:00:00Z','created_at':'2026-01-01T00:00:00Z','user_metadata':{},'app_metadata':{},'is_anonymous':False}
        session={'access_token':TOKEN,'refresh_token':'synthetic-session-only','token_type':'bearer','expires_in':3600,'expires_at':expires,'user':user}
        calls=[]
        def mock(route):
            req=route.request; u=urlsplit(req.url)
            if req.url.startswith(AUTH+'/'):
                path=u.path; calls.append((req.method,path))
                headers={'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,OPTIONS,PATCH,DELETE','access-control-allow-headers':'*','content-type':'application/json'}
                if req.method=='OPTIONS': route.fulfill(status=204,headers=headers); return
                def respond(v,status=200): route.fulfill(status=status,headers=headers,body=json.dumps(v))
                if path=='/auth/v1/token':
                    if role: respond(session)
                    else: respond({'code':'invalid_credentials','msg':'Invalid login credentials'},400)
                    return
                if path=='/auth/v1/user': respond(user if role else {'msg':'Not found'},200 if role else 401); return
                if path=='/auth/v1/logout': route.fulfill(status=204,headers=headers); return
                if path=='/rest/v1/users':
                    respond([{'id':UID,'company_id':COMPANY,'name':'QA Local','email':EMAIL,'role':role,'is_active':active,'phone':None,'nip':None}]); return
                if path=='/rest/v1/companies':
                    respond([{'id':COMPANY,'name':'QA Local Company','status':'ACTIVE'}]); return
                respond([]); return
            if req.url.startswith(BASE+'/api/auth/invite/validate'):
                calls.append((req.method,u.path)); route.fulfill(status=400,json={'error':'Token undangan tidak valid.'});return
            if req.url.startswith(BASE+'/'):
                route.continue_();return
            route.abort()
        ctx.route('**/*',mock)
        return ctx,ctx.new_page(),calls
    def login(page):
        page.goto(BASE+'/login',wait_until='domcontentloaded')
        expect(page.get_by_role('heading',name='Masuk',exact=True)).to_be_visible(timeout=25000)
        page.get_by_placeholder('nama@gucimaspratama.co.id').fill(EMAIL)
        page.get_by_placeholder('Masukkan kata sandi').fill('SyntheticOnly123!')
        page.get_by_role('button',name='Masuk',exact=True).click()
    ctx,page,calls=context(mobile=True)
    page.goto(BASE+'/',wait_until='domcontentloaded')
    expect(page.get_by_role('heading',name='Masuk',exact=True)).to_be_visible(timeout=25000)
    expect(page.get_by_text('Akun Demo',exact=True)).to_have_count(0)
    ok('UI01 unauth protected route redirects; demo login disabled')
    page.get_by_placeholder('Masukkan kata sandi').fill('SyntheticOnly123!')
    page.get_by_role('button',name='Lihat kata sandi').click()
    expect(page.get_by_placeholder('Masukkan kata sandi')).to_have_attribute('type','text')
    page.get_by_role('button',name='Sembunyikan kata sandi').click()
    expect(page.get_by_placeholder('Masukkan kata sandi')).to_have_attribute('type','password')
    ok('UI02 password visibility control')
    login(page)
    expect(page.get_by_role('alert')).to_contain_text('Email atau kata sandi salah',timeout=15000)
    ok('UI03 invalid login message from synthetic Auth denial')
    page.goto(BASE+'/signup?invite=qa-local-invalid',wait_until='domcontentloaded')
    expect(page.get_by_text('Token undangan tidak valid',exact=False).first).to_be_visible(timeout=15000)
    assert ('POST','/api/auth/invite/validate') in calls
    assert page.url.split('#')[0].endswith('/signup')
    ok('UI04 invalid invitation; POST body route; query removed')
    assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth + 2')
    ok('UI05 narrow mobile signup no horizontal overflow')
    ctx.close()
    ctx,page,calls=context('ADMIN')
    login(page)
    expect(page.get_by_text('Tim & Akun',exact=True).first).to_be_visible(timeout=20000)
    expect(page.get_by_test_id('gps-recovery-alert')).to_have_count(0)
    ok('UI06 Admin admitted without GPS (synthetic account/profile)')
    ctx.set_offline(True)
    expect(page.get_by_role('heading',name='Masuk',exact=True)).to_be_visible(timeout=20000)
    ok('UI07 offline session no longer authorizes protected screen')
    ctx.close()
    ctx,page,calls=context('TEKNISI_LAPANGAN',mobile=True)
    login(page)
    expect(page.get_by_test_id('gps-recovery-alert')).to_be_visible(timeout=20000)
    ok('UI08 technician GPS gate before dashboard (synthetic account/profile)')
    ctx.grant_permissions(['geolocation'],origin=BASE)
    if page.get_by_test_id('gps-recovery-action').is_visible():
        try:
            page.get_by_test_id('gps-recovery-action').click(timeout=3000)
        except Exception:
            pass
    expect(page.get_by_test_id('gps-recovery-alert')).to_have_count(0,timeout=20000)
    expect(page.get_by_text('Beranda',exact=True).first).to_be_visible(timeout=20000)
    ok('UI09 technician enters dashboard after simulated browser permission grant')
    ctx.close()
    ctx,page,calls=context('TEKNISI_LAPANGAN',active=False,mobile=True)
    login(page)
    expect(page.get_by_role('alert')).to_contain_text('ditangguhkan',timeout=20000)
    expect(page.get_by_test_id('gps-recovery-alert')).to_have_count(0)
    ok('UI10 inactive synthetic user blocked before GPS')
    ctx.close()
    browser.close()
print('TOTAL',len(passed),'PASS; synthetic Auth/DB, no external execution')
