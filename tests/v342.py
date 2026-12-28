#!/usr/bin/env python3
"""v342: Animated greeting — a photo + an occasion → a picture of that person in the scene, then a video that starts on it,
with the message (drawn on the page) laid over its end. Port 8843. The engine is stood in by routes on the page."""
import os, sys, json, subprocess, tempfile, time, urllib.request, base64
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8843; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v342-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
fails = []
def ok(c, m):
    print(("  ok  " if c else "  FAIL ") + m)
    if not c: fails.append(m)
# the server's words for a greeting (not an advert)
r = subprocess.run(["node", "--input-type=module", "-e", "import {intentLines} from '" + ROOT + "/lib/intent.js';console.log(JSON.stringify([intentLines('video',{greet342:'eid',title157:{url:'/media/x.png'}}),intentLines('video',{title157:{url:'/media/x.png'}})]));process.exit(0)"], capture_output=True, text=True, cwd=ROOT)
g, a = json.loads(r.stdout.strip().splitlines()[-1])
ok(any("greeting" in x for x in g) and not any("advert" in x for x in g), f"a greeting gets greeting words, not advert words {g}")
ok(any("advert" in x for x in a), "a promo still gets its advert words")
PNG = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==")
env = dict(os.environ, PORT=str(PORT), SECRET_KEY="v" * 40, FIREBASE_PROJECT_ID="", AGENTS_AUTO_LEARN="false", MIRROR_MEDIA="false", NV_AUTOCHECK="false", FREE_PERIOD="false")
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    for _ in range(80):
        try: urllib.request.urlopen(B + "/v1/health", timeout=1); break
        except Exception: time.sleep(0.25)
    photo = D + "/face.png"
    open(photo, "wb").write(PNG)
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
            pg.evaluate("l=>{S.langAsked=true;S.user={name:'T',method:'google'};AU.showAuth=false;setUILang(l);document.getElementById('modalRoot').innerHTML='';S.gr342=null;S.credits=5000;go('greet342')}", lang); pg.wait_for_timeout(1200)
            pre = f"{w}/{lang}: "
            r = pg.evaluate("()=>({h1:document.querySelector('#main .view h1').textContent,occ:document.querySelectorAll('.gocc342t').length,sty:[...document.querySelectorAll('.gsty342t')].filter(x=>x.querySelector('svg,img,canvas,video')).length,make:document.querySelector('[data-act=gr342-make]').disabled,empty:!!document.querySelector('.gempty342')})")
            ok(r["h1"] in ("Animated greeting", "تهنئة متحركة") and r["occ"] == 10 and r["sty"] == 7 and r["make"] and r["empty"], pre + f"the page: title, 10 occasions, 7 drawn looks, Make waits for a photo {r}")
            # the tool is in the menus, the Studios list and New drops
            r = pg.evaluate("()=>[!!TOOLS82.find(t=>t[1]==='greet342'&&t[0]==='video'),!!HUBS.find(h=>h[0]==='video')[4].find(t=>t[0]==='greet342'),!!STUDIOS336.find(x=>x[0]==='greet342'),DROPS336.some(x=>x[0]==='greet342')?'greet342':'']")
            ok(r[:3] == [True, True, True] and r[3] == "greet342", pre + f"in the Video section, Studios and New drops {r}")
            pg.set_input_files("input[data-gr342up]", photo); pg.wait_for_timeout(700)
            ok(pg.evaluate("!document.querySelector('[data-act=gr342-make]').disabled&&!!document.querySelector('.gpic342.has img')"), pre + "the photo shows and Make is ready")
            # the occasion sets the message in the page's language; your own words stay
            pg.click(".gocc342t[data-v='birthday']"); pg.wait_for_timeout(300)
            r = pg.evaluate("document.getElementById('gr342m').value")
            ok(r == ("Happy Birthday" if lang == "en" else "عيد ميلاد سعيد"), pre + f"the occasion fills the message {r}")
            pg.fill("#gr342m", "Kul aam wa enti bkhair" if lang == "en" else "كل عام وأنتِ بخير"); pg.fill("#gr342to", "Sara" if lang == "en" else "سارة")
            pg.click(".gocc342t[data-v='eid']"); pg.wait_for_timeout(300)
            ok(pg.evaluate("document.getElementById('gr342m').value") != ("Eid Mubarak" if lang == "en" else "عيد مبارك"), pre + "your own message stays when the occasion changes")
            pg.click(".gsty342t[data-val='anime']"); pg.click("[data-set='gr342.dur'][data-val='10']"); pg.wait_for_timeout(300)
            price = pg.evaluate("cost342()")
            ok(str(price) in pg.evaluate("document.querySelector('[data-act=gr342-make]').textContent"), pre + f"the price is on the button ({price})")
            pg.click("[data-act=gr342-make]"); pg.wait_for_timeout(1500)
            ok(len(posts) == 1 and posts[0].get("kind") == "image", pre + f"step 1 is a picture {[x.get('kind') for x in posts]}")
            p1 = posts[0] if posts else {}
            ok((p1.get("inputs") or {}).get("iRef") and "reference picture 1" in (p1.get("prompt") or "") and "anime" in (p1.get("prompt") or "") and "Eid" in (p1.get("prompt") or ""), pre + f"the photo is the reference, the look and the scene in the words {str(p1)[:300]}")
            ok((p1.get("meta") or {}).get("style") == "anime" and (p1.get("meta") or {}).get("styleChosen136"), pre + "the picked look goes as the style")
            ok(pg.evaluate("!!document.querySelector('.gcard342')") and not pg.evaluate("!!document.querySelector('.gempty342')"), pre + "a card shows while it is made")
            # the picture is made → the video starts on it, with the message picture on its end
            for k in jobs: jobs[k].update(status="done", progress=1, url="/media/pic1.png")
            pg.wait_for_function("()=>document.querySelectorAll('.gcard342').length>=1&&S.jobs.some(j=>j.meta&&j.meta.gr342&&j.meta.gr342.step===2)", timeout=20000); pg.wait_for_timeout(2500)
            vid = [x for x in posts if x.get("kind") == "video"]
            ok(len(vid) == 1, pre + f"step 2 is one video {[x.get('kind') for x in posts]}")
            v = vid[0] if vid else {}; m = v.get("meta") or {}
            ok((v.get("inputs") or {}).get("vStart") == "/media/pic1.png", pre + f"the video starts on the picture {v.get('inputs')}")
            ok(m.get("greet342") == "eid" and (m.get("title157") or {}).get("url", "").startswith("/media/up") and "Sara" in (m.get("title157") or {}).get("word", "") + ("Sara" if lang == "ar" else ""), pre + f"the message goes on its end {m.get('title157')}")
            ok(v.get("dur") == 10 and v.get("aspect") == "9:16", pre + f"length and format kept {v.get('dur')} {v.get('aspect')}")
            ok(len(ups) >= 2, pre + f"the photo and the message picture were uploaded {len(ups)}")
            # one card per greeting; the page fits
            ok(pg.evaluate("document.querySelectorAll('.gcard342').length") == 1, pre + "one card for the greeting")
            r = pg.evaluate("()=>document.documentElement.scrollWidth-innerWidth")
            ok(r <= 1, pre + f"nothing sideways {r}")
            r = pg.evaluate("()=>[...document.querySelectorAll('.gocc342t b,.gsty342t b')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.textContent)")
            ok(not r, pre + f"no label is cut {r}")
            ok(not errs, pre + f"no page errors {errs}")
            if os.environ.get("SHOTS"): pg.screenshot(path=f"{os.environ['SHOTS']}/v342-{w}.png", full_page=True)
            ctx.close()
        b.close()
finally:
    srv.terminate()
print("v342:", "PASS" if not fails else "FAIL (%d)" % len(fails))
sys.exit(1 if fails else 0)
