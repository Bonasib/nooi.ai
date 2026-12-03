#!/usr/bin/env python3
"""v343: Face swap — a face photo + a picture → the picture with that face; versions, the face to replace, the hair,
consent (page and server), before / after. Port 8844. The engine is stood in by routes on the page."""
import os, sys, json, subprocess, tempfile, time, urllib.request, base64
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8844; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v343-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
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
    # the server refuses a swap without the person's permission, and without both pictures
    c, r = post({"kind": "image", "model": "nano", "prompt": "swap", "aspect": "1:1", "meta": {"fs343": {"gid": "x"}}})
    ok(c == 400 and "right to use" in (r.get("error") or ""), f"server: no consent → refused {c} {r}")
    c, r = post({"kind": "image", "model": "nano", "prompt": "swap", "aspect": "1:1", "meta": {"fs343": {"gid": "x"}, "consent": True}})
    ok(c == 400 and "face photo" in (r.get("error") or ""), f"server: no pictures → refused {c} {r}")
    face, pic = D + "/face.png", D + "/pic.png"
    Image.new("RGB", (400, 400), (200, 160, 130)).save(face); Image.new("RGB", (300, 400), (60, 90, 140)).save(pic)
    Image.open(face).save(D + "/media/up1.png"); Image.open(pic).save(D + "/media/up2.png"); Image.new("RGB", (300, 400), (200, 90, 60)).save(D + "/media/res.png")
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
                n = len(ups) + 1; ups.append(route.request.url); return route.fulfill(status=200, content_type="application/json", body=json.dumps({"url": "/media/up%d.png" % n}))
            pg.route("**/v1/uploads**", up_route)
            pg.goto(B + "/"); pg.wait_for_function("typeof API!=='undefined'&&API.mode==='server'", timeout=30000)
            pg.evaluate("l=>{S.langAsked=true;S.user={name:'T',method:'google'};AU.showAuth=false;setUILang(l);document.getElementById('modalRoot').innerHTML='';S.fs343=null;S.credits=5000;go('swap343')}", lang); pg.wait_for_timeout(1200)
            pre = f"{w}/{lang}: "
            r = pg.evaluate("()=>({h1:document.querySelector('#main .view h1').textContent,drops:document.querySelectorAll('.fpic343').length,who:document.querySelectorAll('[data-set=\"fs343.who\"]').length,make:document.querySelector('[data-act=fs343-make]').disabled,empty:!!document.querySelector('.gempty342')})")
            ok(r["h1"] in ("Face swap", "تبديل الوجه") and r["drops"] == 2 and r["who"] == 5 and r["make"] and r["empty"], pre + f"the page: title, two pictures, 5 faces to choose, Make waits {r}")
            r = pg.evaluate("()=>[!!TOOLS82.find(t=>t[1]==='swap343'&&t[0]==='image'),!!HUBS.find(h=>h[0]==='image')[4].find(t=>t[0]==='swap343'),!!STUDIOS336.find(x=>x[0]==='swap343'),DROPS336[0][0]]")
            ok(r[:3] == [True, True, True] and r[3] == "swap343", pre + f"in the Image section, Studios and New drops {r}")
            pg.set_input_files("input[data-fs343up=fs343f]", face); pg.wait_for_timeout(400)
            pg.set_input_files("input[data-fs343up=fs343t]", pic); pg.wait_for_timeout(700)
            ok(pg.evaluate("document.querySelectorAll('.fpic343.has img').length") == 2 and pg.evaluate("document.querySelector('[data-act=fs343-make]').disabled"), pre + "both pictures show; Make waits for the permission tick")
            pg.click(".fok343 input"); pg.wait_for_timeout(300)
            pg.click("[data-set='fs343.who'][data-val='left']"); pg.click("[data-set='fs343.hair'][data-val='face']"); pg.click("[data-set='fs343.n'][data-val='2']"); pg.wait_for_timeout(300)
            price = pg.evaluate("cost343()")
            ok(price == 2 * pg.evaluate("(IMG_MODELS[img343()]||{}).cr||2") and str(price) in pg.evaluate("document.querySelector('[data-act=fs343-make]').textContent"), pre + f"two versions, the price on the button ({price})")
            pg.click("[data-act=fs343-make]"); pg.wait_for_timeout(2000)
            ok(len(posts) == 2 and all(x.get("kind") == "image" for x in posts), pre + f"two picture jobs {[x.get('kind') for x in posts]}")
            ok(len(ups) == 2, pre + f"each picture uploaded once, not once per version {len(ups)}")
            p1 = posts[0] if posts else {}; inp = p1.get("inputs") or {}; pr = p1.get("prompt") or ""; m = p1.get("meta") or {}
            ok(inp.get("iRef") and inp.get("iRef2") and inp.get("iRef") != inp.get("iRef2"), pre + f"the picture is reference 1, the face reference 2 {inp}")
            ok("on the left" in pr and "hairstyle and hair colour from reference picture 2" in pr and "exactly the same" in pr, pre + f"the words: which face, the hair, keep the rest {pr[:160]}")
            ok(m.get("consent") is True and (m.get("fs343") or {}).get("orig") == inp.get("iRef") and p1.get("aspect") == "3:4", pre + f"permission sent, the original kept, the picture's shape {p1.get('aspect')}")
            ok(posts[0].get("cid") != (posts[1] if len(posts) > 1 else {}).get("cid"), pre + "the two versions are two jobs")
            ok(pg.evaluate("document.querySelectorAll('.fcard343').length") == 2, pre + "two cards while they are made")
            for k in jobs: jobs[k].update(status="done", progress=1, url="/media/res.png")
            pg.wait_for_function("()=>document.querySelectorAll('.cmp343').length===2", timeout=20000); pg.wait_for_timeout(500)
            r = pg.evaluate("()=>{const c=document.querySelector('.cmp343'),i=c.querySelector('input');i.value=20;i.dispatchEvent(new Event('input',{bubbles:true}));return [c.style.getPropertyValue('--p'),c.querySelectorAll('img').length,c.querySelector('img').getAttribute('src')]}")
            ok(r[0] == "20%" and r[1] == 2 and r[2].startswith("/media/up"), pre + f"before / after: the slider moves the line, the original is the uploaded picture {r}")
            ok(pg.evaluate("!!document.querySelector('.fcard343 a[download]')"), pre + "Download on the made picture")
            r = pg.evaluate("()=>document.documentElement.scrollWidth-innerWidth")
            ok(r <= 1, pre + f"nothing sideways {r}")
            r = pg.evaluate("()=>[...document.querySelectorAll('.fform343 .seg button,.fpic343 b')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.textContent)")
            ok(not r, pre + f"no label is cut {r}")
            ok(pg.evaluate("[...document.querySelectorAll('.cmp343 img')].every(i=>i.complete&&i.naturalWidth>0)"), pre + "before and after pictures load")
            ok(not errs, pre + f"no page errors {errs}")
            if os.environ.get("SHOTS"): pg.screenshot(path=f"{os.environ['SHOTS']}/v343-{w}.png", full_page=True)
            ctx.close()
        b.close()
finally:
    srv.terminate()
print("v343:", "PASS" if not fails else "FAIL (%d)" % len(fails))
sys.exit(1 if fails else 0)
