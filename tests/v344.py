#!/usr/bin/env python3
"""v344: Relight & fix — one picture in another light, or one painted part changed / removed; versions, the price,
the painted copy, server refusals, before / after. Port 8845. The engine is stood in by routes on the page."""
import os, sys, json, subprocess, tempfile, time, urllib.request, base64
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8845; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v344-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
fails = []
def ok(c, m):
    print(("  ok  " if c else "  FAIL ") + m)
    if not c: fails.append(m)
from PIL import Image
env = dict(os.environ, PORT=str(PORT), SECRET_KEY="v" * 40, FIREBASE_PROJECT_ID="", AGENTS_AUTO_LEARN="false", MIRROR_MEDIA="false", NV_AUTOCHECK="false", FREE_PERIOD="false", KIE_API_KEY="stand-in", KIE_BASE_URL="http://127.0.0.1:9")
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
def post(body):
    req = urllib.request.Request(B + "/v1/jobs", data=json.dumps(body).encode(), headers={"content-type": "application/json"}, method="POST")
    try: return 200, json.loads(urllib.request.urlopen(req, timeout=10).read())
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b"{}")
try:
    for _ in range(80):
        try: urllib.request.urlopen(B + "/v1/health", timeout=1); break
        except Exception: time.sleep(0.25)
    c, r = post({"kind": "image", "model": "nano", "prompt": "relight", "aspect": "1:1", "meta": {"rl344": {"gid": "x", "mode": "light"}}})
    ok(c == 400 and "picture first" in (r.get("error") or ""), f"server: no picture → refused {c} {r}")
    c, r = post({"kind": "image", "model": "nano", "prompt": "fix", "aspect": "1:1", "inputs": {"iRef": "/media/up1.png"}, "meta": {"rl344": {"gid": "x", "mode": "fix"}}})
    ok(c == 400 and "Paint over" in (r.get("error") or ""), f"server: fix without the painted copy → refused {c} {r}")
    pic = D + "/pic.png"; Image.new("RGB", (400, 300), (60, 90, 140)).save(pic)
    for n in (1, 2, 3): Image.open(pic).save(D + "/media/up%d.png" % n)
    Image.new("RGB", (400, 300), (230, 160, 70)).save(D + "/media/res.png")
    with sync_playwright() as p:
        b = p.chromium.launch()
        for w, lang in [(1440, "en"), (390, "ar")]:
            ctx = b.new_context(viewport={"width": w, "height": 900 if w > 800 else 844}); pg = ctx.new_page(); errs = []
            pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
            posts, jobs, ups = [], {}, []
            def jobs_route(route):
                req = route.request
                if req.method == "POST" and req.url.split("?")[0].endswith("/v1/jobs"):
                    body = json.loads(req.post_data or "{}"); posts.append(body); jid = "r%d" % len(posts); jobs[jid] = {"id": jid, "status": "rendering", "progress": .3, "kind": body.get("kind")}
                    return route.fulfill(status=200, content_type="application/json", body=json.dumps(jobs[jid]))
                if "/v1/jobs/live" in req.url:
                    ids = req.url.split("ids=")[1].split("&")[0].split(",") if "ids=" in req.url else []
                    return route.fulfill(status=200, content_type="application/json", body=json.dumps({"jobs": {i: jobs.get(i) for i in ids}}))
                jid = req.url.split("?")[0].rsplit("/", 1)[-1]
                if req.method == "GET" and jid in jobs: return route.fulfill(status=200, content_type="application/json", body=json.dumps(jobs[jid]))
                return route.continue_()
            pg.route("**/v1/jobs**", jobs_route)
            def up_route(route):
                n = len(ups) + 1; ups.append(route.request.url); return route.fulfill(status=200, content_type="application/json", body=json.dumps({"url": "/media/up%d.png" % min(n, 3)}))
            pg.route("**/v1/uploads**", up_route)
            pg.goto(B + "/"); pg.wait_for_function("typeof API!=='undefined'&&API.mode==='server'", timeout=30000)
            pg.evaluate("l=>{S.langAsked=true;S.user={name:'T',method:'google'};AU.showAuth=false;setUILang(l);document.getElementById('modalRoot').innerHTML='';S.rl344=null;S.credits=5000;go('relight344')}", lang); pg.wait_for_timeout(1200)
            pre = f"{w}/{lang}: "
            r = pg.evaluate("()=>({h1:document.querySelector('#main .view h1').textContent,lights:document.querySelectorAll('.rlt344').length,dirs:document.querySelectorAll('[data-set=\"rl344.dir\"]').length,make:document.querySelector('[data-act=rl344-make]').disabled,empty:!!document.querySelector('.gempty342')})")
            ok(r["h1"] in ("Relight & fix", "الإضاءة والتعديل") and r["lights"] == 10 and r["dirs"] == 6 and r["make"] and r["empty"], pre + f"the page: title, 10 lights, 6 directions, Make waits for a picture {r}")
            r = pg.evaluate("()=>[!!TOOLS82.find(t=>t[1]==='relight344'&&t[0]==='image'),!!HUBS.find(h=>h[0]==='image')[4].find(t=>t[0]==='relight344'),!!STUDIOS336.find(x=>x[0]==='relight344'),DROPS336.some(x=>x[0]==='relight344')?'relight344':DROPS336[0][0]]")
            ok(r[:3] == [True, True, True] and r[3] == "relight344", pre + f"in the Image section, Studios and New drops {r}")
            pg.set_input_files("input[data-rl344up]", pic); pg.wait_for_timeout(700)
            pg.click(".rlt344[data-val='neon']"); pg.click("[data-set='rl344.dir'][data-val='left']"); pg.click("[data-set='rl344.strong'][data-val='true']"); pg.click("[data-set='rl344.n'][data-val='2']"); pg.wait_for_timeout(300)
            price = pg.evaluate("cost344()")
            ok(not pg.evaluate("document.querySelector('[data-act=rl344-make]').disabled") and str(price) in pg.evaluate("document.querySelector('[data-act=rl344-make]').textContent") and price == 2 * pg.evaluate("(IMG_MODELS[img344()]||{}).cr||2"), pre + f"picture in, two versions, the price on the button ({price})")
            pg.click("[data-act=rl344-make]"); pg.wait_for_timeout(2000)
            ok(len(posts) == 2 and len(ups) == 1, pre + f"two picture jobs, the picture uploaded once ({len(posts)} jobs, {len(ups)} uploads)")
            p1 = posts[0] if posts else {}; inp = p1.get("inputs") or {}; pr = p1.get("prompt") or ""; m = (p1.get("meta") or {}).get("rl344") or {}
            ok(inp.get("iRef") and not inp.get("iRef2") and "neon" in pr and "coming from the left" in pr and "strong" in pr and "Keep everything else exactly the same" in pr, pre + f"relight words: the light, its direction, keep the rest {pr[:150]}")
            ok(m.get("mode") == "light" and m.get("orig") == inp.get("iRef") and p1.get("aspect") == "4:3", pre + f"the original kept, the picture's shape {p1.get('aspect')}")
            # fix a part: nothing painted → waits; paint a stroke → the copy has magenta there and nowhere else
            pg.click("[data-set='rl344.mode'][data-val='fix']"); pg.click("[data-set='rl344.n'][data-val='1']"); pg.wait_for_timeout(500)
            ok(pg.evaluate("!!document.getElementById('mk344')") and pg.evaluate("document.querySelector('[data-act=rl344-make]').disabled"), pre + "fix: the paint layer shows, Make waits for paint")
            pg.evaluate("document.getElementById('mk344').scrollIntoView({block:'center'})"); pg.wait_for_timeout(200)
            bx = pg.evaluate("(()=>{const r=document.getElementById('mk344').getBoundingClientRect();return [r.left,r.top,r.width,r.height]})()")
            pg.mouse.move(bx[0] + bx[2] * .2, bx[1] + bx[3] * .3); pg.mouse.down(); pg.mouse.move(bx[0] + bx[2] * .4, bx[1] + bx[3] * .35, steps=6); pg.mouse.up(); pg.wait_for_timeout(300)
            r = pg.evaluate("async()=>{const bl=await marked344(),im=await createImageBitmap(bl),c=document.createElement('canvas');c.width=im.width;c.height=im.height;const x=c.getContext('2d');x.drawImage(im,0,0);const g=(u,v)=>[...x.getImageData(Math.round(u*im.width),Math.round(v*im.height),1,1).data];return {n:MK344.strokes.length,w:im.width,a:g(.3,.33),b:g(.8,.8)}}")
            mag = lambda c: c[0] > 200 and c[1] < 80 and c[2] > 200
            ok(r["n"] == 1 and mag(r["a"]) and not mag(r["b"]) and r["w"] == 400, pre + f"the painted copy: magenta where painted, the picture elsewhere {r}")
            pg.fill("#rl344fix", "a red handbag"); pg.wait_for_timeout(300)
            n0, u0 = len(posts), len(ups)
            pg.click("[data-act=rl344-make]"); pg.wait_for_timeout(2000)
            p2 = posts[-1] if len(posts) > n0 else {}; inp2 = p2.get("inputs") or {}; pr2 = p2.get("prompt") or ""
            ok(len(posts) == n0 + 1 and len(ups) == u0 + 1 and inp2.get("iRef") == inp.get("iRef") and inp2.get("iRef2") and inp2["iRef"] != inp2["iRef2"], pre + f"fix: one job, the painted copy uploaded, the picture not again {inp2}")
            ok("a red handbag" in pr2 and "marked area" in pr2 and "no magenta" in pr2, pre + f"fix words: what goes there, only the marked area {pr2[:150]}")
            pg.click("[data-act=rl344-undo]"); pg.wait_for_timeout(300)
            ok(pg.evaluate("MK344.strokes.length") == 0 and pg.evaluate("document.querySelector('[data-act=rl344-make]').disabled"), pre + "Undo takes the stroke away and Make waits again")
            for k in jobs: jobs[k].update(status="done", progress=1, url="/media/res.png")
            pg.wait_for_function("()=>document.querySelectorAll('.rl344 .cmp343').length===3", timeout=20000); pg.wait_for_timeout(500)
            r = pg.evaluate("()=>{const c=document.querySelector('.rl344 .cmp343'),i=c.querySelector('input');i.value=30;i.dispatchEvent(new Event('input',{bubbles:true}));return [c.style.getPropertyValue('--p'),c.querySelector('img').getAttribute('src')]}")
            ok(r[0] == "30%" and r[1].startswith("/media/up"), pre + f"before / after slider on the results {r}")
            ok(pg.evaluate("[...document.querySelectorAll('.rl344 .cmp343 img')].every(i=>i.complete&&i.naturalWidth>0)"), pre + "before and after pictures load")
            r = pg.evaluate("()=>document.documentElement.scrollWidth-innerWidth")
            ok(r <= 1, pre + f"nothing sideways {r}")
            r = pg.evaluate("()=>[...document.querySelectorAll('.rl344f .seg button,.rlt344 b')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.textContent)")
            ok(not r, pre + f"no label is cut {r}")
            ok(not errs, pre + f"no page errors {errs}")
            if os.environ.get("SHOTS"): pg.screenshot(path=f"{os.environ['SHOTS']}/v344-{w}.png", full_page=True)
            ctx.close()
        b.close()
finally:
    srv.terminate()
print("v344:", "PASS" if not fails else "FAIL (%d)" % len(fails))
sys.exit(1 if fails else 0)
