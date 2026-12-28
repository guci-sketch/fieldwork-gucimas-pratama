"""Offline computed-layout smoke test against the compiled app CSS, not full app E2E.
Requires npm run build and Chromium on PATH. All fixture content is synthetic.
"""
import json, re, subprocess, tempfile, pathlib, shutil
from html import escape

root=pathlib.Path(__file__).resolve().parents[1]
css_candidates=list((root/'dist/assets').glob('index-*.css'))
assert len(css_candidates)==1,css_candidates
css=css_candidates[0].read_text()
admin=(root/'src/widgets/admin/AdminDashboard.tsx').read_text()
header=(root/'src/widgets/common/Header.tsx').read_text()
shell=re.search(r'data-testid="admin-content-shell" className="([^"]+)"',admin).group(1)
head=re.search(r'<header className="([^"]+)"',header).group(1)
inner=re.search(r'<div className="(w-full min-w-0 flex items-center justify-between gap-4)"',header).group(1)
chromium=shutil.which('chromium') or shutil.which('chromium-browser')
assert chromium,'Chromium not found'
cases=[(500,True),(768,True),(1280,True),(1440,True),(1920,True),(1920,False)]
with tempfile.TemporaryDirectory(prefix='ag-layout-') as td:
    p=pathlib.Path(td)
    (p/'style.css').write_text(css)
    for width,pinned in cases:
        offset=252 if pinned else 64
        doc=f"""<!DOCTYPE html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="style.css"></head><body><div id="header-wrap" class="xl:pl-[{offset}px]"><header id="header" class="{escape(head)}"><div id="header-inner" class="{escape(inner)}"><div>Staging layout fixture</div><div>Admin</div></div></header></div><div class="flex"><main id="main" class="flex-1 min-w-0 w-full xl:ml-[{offset}px]"><div id="shell" class="{escape(shell)}"><div id="content">Synthetic content</div></div></main></div><pre id="result"></pre><script>
const box=id=>document.getElementById(id).getBoundingClientRect();
const s=box('shell'), m=box('main'), c=box('content'), h=box('header-inner');
const result={{viewport:innerWidth,sidebar:{offset if width>=1280 else 0},mainLeft:m.left,mainWidth:m.width,shellWidth:s.width,gutter:c.left-m.left,rightGutter:m.right-c.right,headerLeft:h.left,contentLeft:c.left,rootFont:parseFloat(getComputedStyle(document.documentElement).fontSize)}};
document.getElementById('result').textContent=JSON.stringify(result);
</script></body></html>"""
        (p/'layout.html').write_text(doc)
        proc=subprocess.run([chromium,'--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--no-first-run','--disable-background-networking','--force-device-scale-factor=1','--window-size='+str(width)+',900','--user-data-dir='+str(p/'profile'),'--dump-dom',(p/'layout.html').as_uri()],capture_output=True,text=True,timeout=30)
        assert proc.returncode==0,proc.stderr[-1500:]
        match=re.search(r'<pre id="result">(.*?)</pre>',proc.stdout)
        assert match,proc.stdout[-1500:]
        r=json.loads(match.group(1))
        print(json.dumps({'requested':width,'pinned':pinned,**r}))
        assert abs(r['mainLeft']-r['sidebar'])<1,r
        assert abs(r['shellWidth']-r['mainWidth'])<1,r
        expected=r['rootFont']*(1.25 if r['viewport']>=1024 else 1 if r['viewport']>=640 else .75)
        assert abs(r['gutter']-expected)<1 and abs(r['rightGutter']-expected)<1,r
        assert abs(r['headerLeft']-r['contentLeft'])<1,r
print('PASS 6 computed-layout fixture cases; actual authenticated UI still requires staging retest.')
