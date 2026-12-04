#!/usr/bin/env python3
"""v359: one picture for all the box's example pictures (each tile cut from it, no file of its own), one picture for the font samples
(no font downloaded just to show its name), and moving examples cut from ONE grid video (each tile draws its own panel). Port 8859."""
import os, sys, subprocess, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8859; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v359-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
GRID = ROOT + "/tests/fixtures359_grid.webm"
fails = []
def ok(c, m):
    print(("  ok  " if c else "  FAIL ") + m)
    if not c: fails.append(m)
env = dict(os.environ, PORT=str(PORT), SECRET_KEY="v" * 40, FIREBASE_PROJECT_ID="", AGENTS_AUTO_LEARN="false", MIRROR_MEDIA="false", NV_AUTOCHECK="false")
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
OPEN = "l=>{S.langAsked=true;S.user={name:'T',method:'google'};AU.showAuth=false;setUILang(l);document.getElementById('modalRoot').innerHTML='';document.getElementById('langsug')?.remove();S.jobs=[];S.draft.cine93={};S.studio93={open:''};go('video')}"
# the grid fixture: 9 panels red, lime, blue / yellow, magenta, cyan / white, orange, purple, with black lines
COL = [(255, 0, 0), (0, 255, 0), (0, 0, 255), (255, 255, 0), (255, 0, 255), (0, 255, 255), (255, 255, 255), (255, 165, 0), (128, 0, 128)]
GENRES = "drama action thriller horror comedy romance scifi fantasy documentary".split()
try:
    for _ in range(80):
        try: urllib.request.urlopen(B + "/v1/health", timeout=1); break
        except Exception: time.sleep(0.25)
    with sync_playwright() as p:
        b = p.chromium.launch()
        for w, lang in [(1440, "en"), (390, "ar")]:
            pg = b.new_page(viewport={"width": w, "height": 900 if w > 800 else 844}); errs = []; req = []; allreq = []
            pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
            pg.on("request", lambda r: (req.append(r.url), allreq.append(r.url)))
            pg.route("**/fonts.gstatic.com/**", lambda r: r.abort()); pg.route("**/fonts.googleapis.com/**", lambda r: r.fulfill(status=200, body="", content_type="text/css"))
            pg.route("**/grid359test.webm", lambda r: r.fulfill(path=GRID, content_type="video/webm"))
            pg.goto(B + "/"); pg.wait_for_function("typeof API!=='undefined'&&API.mode==='server'", timeout=30000)
            pg.evaluate(OPEN, lang); pg.wait_for_timeout(1200); pre = f"{w}/{lang}: "
            # ---- (1) the pictures: one sheet, each tile its own cell
            req.clear()
            pg.click(".o93[data-o93='setup337']"); pg.wait_for_timeout(900)
            pg.click("#sec93-setup337 [data-act=sub353][data-v='0']"); pg.wait_for_timeout(1800)
            own = [u for u in req if "/ex357/" in u or "/ex356/" in u or "/style353/" in u or "/cine284/g_" in u or "/cine284/m_" in u]
            sheet = [u for u in allreq if "atlas359/pictures.webp" in u]
            r = pg.evaluate("""()=>{const t=[...document.querySelectorAll('#sec93-setup337 .c284 img.bg284')].filter(i=>!i.closest('.stg357')&&i.offsetParent);
              return{n:t.length,blob:t.filter(i=>/^blob:/.test(i.getAttribute('src'))&&i.naturalWidth===240).length,stage:(document.querySelector('.stg357 .sc357 img')||{}).getAttribute?.('src')}}""")
            ok(r["n"] > 10 and r["blob"] == r["n"], pre + f"every tile shows its cell of the one sheet {r['blob']}/{r['n']}")
            ok(len(sheet) == 1, pre + f"the sheet is downloaded once ({len(sheet)})")
            big = [u for u in own if r["stage"] and u.endswith(r["stage"].split("/")[-1])]
            ok(len(own) - len(big) <= 4, pre + f"tiles don't download their own pictures (only the big example's) {len(own)} {own[:6]}")
            ok(r["stage"] and r["stage"].endswith(".webp") and not r["stage"].startswith("data:"), pre + f"the big example shows the full picture {r['stage']}")
            # the right cell: a tile's cell matches its own picture
            d = pg.evaluate("""async()=>{const t=[...document.querySelectorAll('#sec93-setup337 .c284 img.bg284')].filter(i=>!i.closest('.stg357')&&i.offsetParent).slice(0,6);let worst=0;
              for(const im of t){const k=im.dataset.s359,a=new Image();a.src=k+'.webp';await a.decode();const c=document.createElement('canvas');c.width=24;c.height=18;const x=c.getContext('2d');
                const s=Math.max(240/a.naturalWidth,180/a.naturalHeight),w=a.naturalWidth*s,h=a.naturalHeight*s;x.drawImage(a,(240-w)/2*24/240,(180-h)/2*18/180,w*24/240,h*18/180);const A=x.getImageData(0,0,24,18).data;
                x.clearRect(0,0,24,18);x.drawImage(im,0,0,24,18);const B=x.getImageData(0,0,24,18).data;let e=0;for(let i=0;i<A.length;i+=4)e+=Math.abs(A[i]-B[i])+Math.abs(A[i+1]-B[i+1])+Math.abs(A[i+2]-B[i+2]);worst=Math.max(worst,e/(A.length/4)/3)}return worst}""")
            ok(d < 18, pre + f"each tile's cell is its own picture (mean difference {d:.1f})")
            # the camera moves keep their motion
            pg.evaluate("()=>{ST93().open='rig341';const s=ST93();s.sub353=s.sub353||{};s.sub353.rig341=2;renderView()}"); pg.wait_for_timeout(1200)
            r = pg.evaluate("()=>{const t=[...document.querySelectorAll('#sec93-rig341 img.bg284[data-s359^=\"cine284/m_\"]')];return{n:t.length,mv:t.filter(i=>i.dataset.mv355).length}}")
            ok(r["n"] > 5 and r["mv"] == r["n"], pre + f"camera-move tiles keep their movement {r}")
            pg.keyboard.press("Escape"); pg.wait_for_timeout(500)
            # ---- (2) the fonts: one sheet, nothing downloaded to show the list
            req.clear()
            pg.evaluate("()=>{S.fcat='all';S.fq='';openFontSheet(fontTargets.img())}"); pg.wait_for_timeout(1200)
            r = pg.evaluate("""()=>{const c=[...document.querySelectorAll('.fontsheet .fontcard[data-v]')].filter(x=>x.dataset.v);const f=c.filter(x=>x.querySelector('.fs>i.f359'));
              const i=f[0]&&f[0].querySelector('i.f359'),r=i&&i.getBoundingClientRect();return{n:c.length,f:f.length,w:r&&Math.round(r.width),h:r&&Math.round(r.height),lab:f[0]&&f[0].querySelector('.fs').getAttribute('aria-label'),
              col:i&&getComputedStyle(i).backgroundColor,txt:getComputedStyle(document.querySelector('.fontsheet')).color}}""")
            ok(r["n"] > 100 and r["f"] >= r["n"] - 3, pre + f"the font list shows each sample from the one sheet {r['f']}/{r['n']}")
            ok(r["w"] and r["w"] > 30 and 20 <= r["h"] <= 30 and r["lab"], pre + f"a sample has its size and its words for screen readers {r}")
            ok(r["col"] == r["txt"], pre + f"the samples take the theme's colour {r['col']} {r['txt']}")
            fr = [u for u in req if "fonts.g" in u]; fs = [u for u in req if "atlas359/fonts.webp" in u]
            ok(not fr, pre + f"no font downloaded to show the list ({len(fr)})")
            ok(len(fs) <= 1, pre + f"the font sheet once ({len(fs)})")
            req.clear(); pg.click(".fontsheet .fontcard[data-v='Lobster']"); pg.wait_for_timeout(600)
            ok(any("Lobster" in u for u in req), pre + "the picked font downloads (only then)")
            # ---- (3) moving examples cut from ONE grid video
            pg.evaluate("g=>{VID359.genre=[{src:'/grid359test.webm',cols:3,rows:3,keys:g}];ST93().open='setup337';const s=ST93();s.sub353=s.sub353||{};s.sub353.setup337=0;C337().genre='action';renderView()}", GENRES)
            pg.wait_for_timeout(2500)
            r = pg.evaluate("""()=>{const o={};document.querySelectorAll('#sec93-setup337 [data-set$=".genre"]').forEach(b=>{const c=b.querySelector('canvas.v359');if(!c||b.closest('.stg357'))return;const q=c.getBoundingClientRect();if(q.bottom<0||q.top>innerHeight)return;
                const d=c.getContext('2d').getImageData(c.width/2,c.height/2,1,1).data;o[b.dataset.val]=[d[0],d[1],d[2],c.closest('.on359')?1:0]});
              const s=document.querySelector('.stg357 .sc357 canvas.v359');let big=null;if(s){const d=s.getContext('2d').getImageData(s.width/2,s.height/2,1,1).data;big=[d[0],d[1],d[2]]}
              const e=document.querySelector('.stg357 .sc357 canvas.v359')?.getContext('2d').getImageData(1,1,1,1).data;return{o,big,edge:e&&[e[0],e[1],e[2]],vids:Object.keys(AV359.v).length}}""")
            good = 0
            for i, g in enumerate(GENRES):
                c = r["o"].get(g)
                if c and c[3] and sum(abs(c[j] - COL[i][j]) for j in range(3)) < 90: good += 1
            vis = len(r["o"])
            ok(vis >= 4 and good == vis, pre + f"each genre tile plays its own panel of the one video {good}/{vis} {r['o']}")
            ok(r["vids"] == 1, pre + f"one video for the whole section ({r['vids']})")
            ok(r["big"] and sum(abs(r["big"][j] - COL[1][j]) for j in range(3)) < 90, pre + f"the big example plays the chosen one's panel (action = lime) {r['big']}")
            ok(r["edge"] and sum(r["edge"]) > 200, pre + f"cut inside the black lines (the edge isn't black) {r['edge']}")
            pg.click("#sec93-setup337 .c284[data-set$='.genre'][data-val='horror']"); pg.wait_for_timeout(1200)
            big = pg.evaluate("()=>{const s=document.querySelector('.stg357 .sc357 canvas.v359');if(!s)return null;const d=s.getContext('2d').getImageData(s.width/2,s.height/2,1,1).data;return[d[0],d[1],d[2]]}")
            ok(big and sum(abs(big[j] - COL[3][j]) for j in range(3)) < 90, pre + f"picking another one plays its panel (horror = yellow) {big}")
            pg.keyboard.press("Escape"); pg.wait_for_timeout(800)
            paused = pg.evaluate("()=>Object.values(AV359.v).every(v=>v.paused)")
            ok(paused, pre + "the video stops when its tiles leave the screen")
            ok(not errs, pre + f"no page errors {errs[:3]}")
            pg.close()
        # reduced motion: the picture stays
        pg = b.new_page(viewport={"width": 1440, "height": 900}, reduced_motion="reduce")
        pg.route("**/grid359test.webm", lambda r: r.fulfill(path=GRID, content_type="video/webm"))
        pg.goto(B + "/"); pg.wait_for_function("typeof API!=='undefined'&&API.mode==='server'", timeout=30000); pg.evaluate(OPEN, "en"); pg.wait_for_timeout(800)
        pg.evaluate("g=>{VID359.genre=[{src:'/grid359test.webm',cols:3,rows:3,keys:g}];ST93().open='setup337';renderView()}", GENRES); pg.wait_for_timeout(1500)
        ok(pg.evaluate("()=>!document.querySelector('canvas.v359')"), "reduced motion: no video, the pictures stay")
        b.close()
finally:
    srv.terminate()
print("\nv359:", "OK" if not fails else f"{len(fails)} FAILED")
sys.exit(1 if fails else 0)
