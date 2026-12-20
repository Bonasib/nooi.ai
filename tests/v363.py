#!/usr/bin/env python3
"""v363: the pictures, icons and layout of every prompt box. Port 8863."""
import os, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8863; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v363-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
fails = []
def ok(c, m):
    print(("  ok  " if c else "  ✗ ") + m)
    if not c: fails.append(m)
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=dict(os.environ, PORT=str(PORT), SECRET_KEY="v" * 40, FIREBASE_PROJECT_ID="", AGENTS_AUTO_LEARN="false", MIRROR_MEDIA="false", NV_AUTOCHECK="false"), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
OPEN = "l=>{S.langAsked=true;S.user={name:'T',method:'google'};AU.showAuth=false;setUILang(l);document.getElementById('modalRoot').innerHTML='';document.getElementById('langsug')?.remove();S.adv361=true;go('video')}"
# every picture option: one shade that starts below the middle, a bold readable name inside the tile
TILE = """sel=>{const bad=[],t=[...document.querySelectorAll(sel+' .c284.ph284')].filter(b=>b.offsetParent);t.forEach(b=>{const r=b.getBoundingClientRect(),i=b.querySelector('.ph284i'),a=getComputedStyle(i,'::after'),l=b.querySelector('.lb')||b.querySelector(':scope>b:not(.n337)'),n=l&&l.textContent.trim();
  if(!n){bad.push('no name');return}const q=l.getBoundingClientRect(),c=getComputedStyle(l);if(Math.abs(parseFloat(a.bottom))>1||parseFloat(a.height)<r.height*.5)bad.push(n+': shade '+a.bottom+'/'+a.height);
  if(+c.fontWeight<700||parseFloat(c.paddingLeft)<8||c.color!=='rgb(255, 255, 255)'||q.bottom>r.bottom+1||q.top<r.top)bad.push(n+': name')});return{n:t.length,bad:bad.slice(0,4)}}"""
LOGO = "()=>[...document.querySelectorAll('#main .sec93 :is(.gl[data-logo],.mlogo.img)')].filter(g=>g.offsetParent).map(g=>{const i=g.querySelector('img');return i&&(getComputedStyle(g).backgroundColor===(i.getAttribute('src')===LOGO_SRC.nooi?'rgb(11, 13, 8)':'rgb(255, 255, 255)'))})"
try:
    for _ in range(80):
        try: urllib.request.urlopen(B + "/v1/health", timeout=1); break
        except Exception: time.sleep(0.25)
    with sync_playwright() as p:
        b = p.chromium.launch()
        for w, h, lang in [(1054, 761, "en"), (390, 844, "ar")]:
            pg = b.new_page(viewport={"width": w, "height": h}); pg.add_init_script("window.__tn279=true;window.__tn282=true"); errs = []; pre = f"{w}/{lang}: "; pg.on("pageerror", lambda e: errs.append(str(e)[:200])); E = pg.evaluate
            pg.goto(B + "/"); pg.wait_for_function("typeof API!=='undefined'&&API.mode==='server'", timeout=30000); E(OPEN, lang); pg.wait_for_timeout(900)
            for k, tab, least in [("type", None, 11), ("look", None, 13), ("dir254", None, 20), ("c_light", None, 16), ("pal337", None, 12), ("rig341", 1, 30), ("rig341", 2, 20), ("setup337", 0, 19), ("setup337", 1, 14), ("setup337", 2, 4)]:
                E("([k,t])=>{const s=sub353();if(t!=null)s[k]=t;ST93().open=k;persist();renderView()}", [k, tab]); pg.wait_for_timeout(900)
                r = E(TILE, f"#sec93-{k}"); ok(r["n"] >= least and not r["bad"], pre + f"{k}{'' if tab is None else ' ' + str(tab)}: names readable on every picture {r}")
                q = E("k=>{const r=document.querySelector('#sec93-'+k).getBoundingClientRect(),b=document.querySelector('#main>.topm').getBoundingClientRect();return[r.top,r.top>=0&&(document.documentElement.classList.contains('dlg357')||r.top>=b.bottom)]}", k); ok(q[1], pre + f"{k}: the panel starts below the top bar {q}")
            E("()=>{sub353().rig341=0;ST93().open='rig341';renderView()}"); pg.wait_for_timeout(700); ok(E("!!document.querySelector('.pv341 .ph341')"), pre + "the camera wheels open with an example")
            E("()=>{ST93().open='pal337';renderView()}"); pg.wait_for_timeout(900); r = E("()=>{const r=document.querySelector('.pv356').getBoundingClientRect();return r.width/r.height}"); ok(1.4 < r < 1.8, pre + f"the palette's example shows the face {r:.2f}")
            E("()=>{ST93().open='model';renderView()}"); pg.wait_for_timeout(800); r = E(LOGO); ok(len(r) > 8 and all(r), pre + f"video engine logos seen {len(r)}")
            r = E("[...document.querySelectorAll('#main .opt93 :is(.o93,.pk84c)')].filter(x=>x.offsetParent).map(x=>Math.round(x.getBoundingClientRect().height))"); ok(len(set(r)) == 1, pre + f"the chips share one height {sorted(set(r))}")
            E("()=>{ST93().open='';go('image');ST93().open='imodel';renderView()}"); pg.wait_for_timeout(900); r = E(LOGO); ok(len(r) >= 8 and all(r), pre + f"picture engine logos seen {len(r)}")
            E("()=>{ST93().open='icount';renderView()}"); pg.wait_for_timeout(700); r = E("[...document.querySelectorAll('#sec93-icount .lb')].map(x=>x.textContent)"); ok(r[0] == ("صورة واحدة" if lang == "ar" else "1 image"), pre + f"counts read well {r}")
            E("()=>{ST93().open='';go('relight344')}"); pg.wait_for_timeout(900); r = E(TILE, "#main .rlg344"); ok(r["n"] == 10 and not r["bad"], pre + f"every light has its picture {r}")
            E("go('greet342')"); pg.wait_for_timeout(700); ok(E("[...document.querySelectorAll('.gocc342t i svg')].filter(s=>s.innerHTML).length===10&&document.querySelector('.gsty342t img')!==null"), pre + "every occasion has an icon")
            E("go('drama346')"); pg.wait_for_timeout(700); ok(E("[...document.querySelectorAll('.dgen346 button svg')].filter(s=>s.innerHTML).length===10"), pre + "every genre has an icon")
            E("go('world')"); pg.wait_for_timeout(1500); r = E("()=>{const r=document.querySelector('#nwstage').getBoundingClientRect();return[r.left,r.right,innerWidth]}"); ok(r[0] >= 0 and r[1] <= r[2], pre + f"the 3D stage fits the screen {r}")
            ok(E("document.documentElement.scrollWidth<=innerWidth") and not errs, pre + f"fits, no page errors {errs[:2]}"); pg.close()
        b.close()
finally:
    srv.terminate()
print("PASS" if not fails else f"{len(fails)} failed: {fails}"); sys.exit(1 if fails else 0)
