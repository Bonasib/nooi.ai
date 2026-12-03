#!/usr/bin/env python3
"""v346: Short drama — one idea → a season written by the text AI (or a plain outline here), every line editable, then
one episode or the whole season made one episode after another. Port 8847. The engine and the text AI are stood in by
routes on the page."""
import os, sys, json, subprocess, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8847; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v346-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
fails = []
def ok(c, m):
    print(("  ok  " if c else "  FAIL ") + m)
    if not c: fails.append(m)
r = subprocess.run(["node", "--input-type=module", "-e", "import {intentLines} from '" + ROOT + "/lib/intent.js';console.log(JSON.stringify(intentLines('video',{drama346:{sid:'x',ep:1}})));process.exit(0)"], capture_output=True, text=True, cwd=ROOT)
w0 = json.loads(r.stdout.strip().splitlines()[-1])
ok(any("short drama" in x and "cliffhanger" in x for x in w0), f"an episode gets short-drama words {w0}")
SEASON = {"title": "The Heir", "logline": "A maid learns she is the family's heir.", "bible": "A modern Riyadh villa, warm night light, realistic.",
          "episodes": [{"title": "The letter", "summary": "Noura finds an old letter in the study.", "hook": "A trembling hand opens a drawer.", "cliff": "Her name is on the will."},
                       {"title": "The lie", "summary": "The mother denies everything.", "hook": "A slammed door.", "cliff": "A photo falls from a book."},
                       {"title": "The truth", "summary": "The family gathers at dinner.", "hook": "Candles flicker.", "cliff": "Noura takes her seat at the head."}]}
env = dict(os.environ, PORT=str(PORT), SECRET_KEY="v" * 40, FIREBASE_PROJECT_ID="", AGENTS_AUTO_LEARN="false", MIRROR_MEDIA="false", NV_AUTOCHECK="false", FREE_PERIOD="false")
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    for _ in range(80):
        try: urllib.request.urlopen(B + "/v1/health", timeout=1); break
        except Exception: time.sleep(0.25)
    with sync_playwright() as p:
        b = p.chromium.launch()
        for w, lang in [(1440, "en"), (390, "ar")]:
            ctx = b.new_context(viewport={"width": w, "height": 900 if w > 800 else 844}); pg = ctx.new_page(); errs = []
            pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
            posts, jobs, llm = [], {}, {"mode": "ok", "q": []}
            def jobs_route(route):
                req = route.request
                if req.method == "POST" and req.url.split("?")[0].endswith("/v1/jobs"):
                    body = json.loads(req.post_data or "{}"); posts.append(body); jid = "r%d" % len(posts); jobs[jid] = {"id": jid, "status": "rendering", "progress": .3, "kind": body.get("kind")}
                    if body.get("kind") == "image": jobs[jid].update(status="done", progress=1, url="/media/frame%d.png" % len(posts))   # the cast's first frame is made at once
                    return route.fulfill(status=200, content_type="application/json", body=json.dumps(jobs[jid]))
                if "/v1/jobs/live" in req.url:
                    ids = req.url.split("ids=")[1].split("&")[0].split(",") if "ids=" in req.url else []
                    return route.fulfill(status=200, content_type="application/json", body=json.dumps({"jobs": {i: jobs.get(i) for i in ids}}))
                jid = req.url.split("?")[0].rsplit("/", 1)[-1]
                if req.method == "GET" and jid in jobs: return route.fulfill(status=200, content_type="application/json", body=json.dumps(jobs[jid]))
                return route.continue_()
            pg.route("**/v1/jobs**", jobs_route)
            def llm_route(route):
                llm["q"].append(json.loads(route.request.post_data or "{}"))
                if llm["mode"] == "off": return route.fulfill(status=501, content_type="application/json", body=json.dumps({"error": "Add LLM_API_KEY"}))
                return route.fulfill(status=200, content_type="application/json", body=json.dumps(SEASON))
            pg.route("**/v1/llm/json", llm_route)
            pg.goto(B + "/"); pg.wait_for_function("typeof API!=='undefined'&&API.mode==='server'", timeout=30000)
            pg.evaluate("l=>{S.langAsked=true;S.user={name:'T',method:'google'};AU.showAuth=false;setUILang(l);document.getElementById('modalRoot').innerHTML='';S.dr346=null;S.credits=9000;S.chars=[{id:'cN',name:'Noura',look:'young woman, black hair',face:'/media/noura.png'}];go('drama346')}", lang); pg.wait_for_timeout(1200)
            pre = f"{w}/{lang}: "
            r = pg.evaluate("()=>({h1:document.querySelector('#main .view h1').textContent,gen:document.querySelectorAll('.dgen346 button').length,cast:document.querySelectorAll('.dch346[data-act=dr346-cast]').length,empty:!!document.querySelector('.dempty346'),wide:document.documentElement.scrollWidth<=innerWidth+1})")
            ok(r["h1"] in ("Short drama", "دراما قصيرة") and r["gen"] == 10 and r["cast"] == 1 and r["empty"] and r["wide"], pre + f"the page: title, 10 genres, your characters, empty season, nothing sideways {r}")
            r = pg.evaluate("()=>[!!TOOLS82.find(t=>t[1]==='drama346'&&t[0]==='video'),!!HUBS.find(h=>h[0]==='video')[4].find(t=>t[0]==='drama346'),!!STUDIOS336.find(x=>x[0]==='drama346'),DROPS336.some(x=>x[0]==='drama346')?'drama346':'-']")
            ok(r == [True, True, True, "drama346"], pre + f"in the Video section, Studios and first in New drops {r}")
            # no idea → nothing asked
            pg.click("[data-act=dr346-write]"); pg.wait_for_timeout(400)
            ok(len(llm["q"]) == 0, pre + "no idea → the AI isn't asked")
            pg.fill("#dr346i", "A maid finds out she is the heir" if lang == "en" else "خادمة تكتشف أنها الوريثة")
            pg.click(".dgen346 button[data-val='mystery']"); pg.click("[data-set='dr346.eps'][data-val='3']"); pg.click(".dch346[data-id='cN']"); pg.wait_for_timeout(300)
            ok(pg.evaluate("S.dr346.gen==='mystery'&&S.dr346.eps===3&&S.dr346.cast[0]==='cN'"), pre + "genre, episodes and cast are picked")
            pg.click("[data-act=dr346-write]"); pg.wait_for_function("()=>document.querySelectorAll('.dep346').length===3", timeout=10000)
            q = (llm["q"][0] if llm["q"] else {}).get("prompt", "")
            ok("exactly 3 episodes" in q and "Noura" in q and "Mystery" in q and ("Arabic" if lang == "ar" else "English") in q and llm["q"][0].get("tier") == "default", pre + f"the writers' prompt carries the count, cast, genre and language {q[:160]}")
            ok(pg.evaluate("document.querySelector('.dst346t').value") == "The Heir" and pg.evaluate("document.querySelector('[data-dr346f=\"2:summary\"]').value") == "The mother denies everything.", pre + "the season shows: title and each episode")
            # change a line → it is what the episode says
            pg.fill("[data-dr346f='1:summary']", "Noura finds a hidden letter behind the clock.")
            pg.click(".dep346[data-ep='1'] [data-act=dr346-ep]"); pg.wait_for_function("()=>S.jobs.some(j=>j.meta&&j.meta.drama346&&j.remote)", timeout=20000); pg.wait_for_timeout(800)
            vids = lambda: [x for x in posts if x.get("kind") == "video"]
            ok([x.get("kind") for x in posts] == ["image", "video"] and "noura" in json.dumps(posts[0].get("inputs") or {}), pre + f"with the cast: their first frame with Noura's face, then the episode {[x.get('kind') for x in posts]}")
            p1 = vids()[0] if vids() else {}; m = p1.get("meta") or {}
            ok((p1.get("inputs") or {}).get("vStart") == "/media/frame1.png", pre + f"the episode starts on that frame {p1.get('inputs')}")
            ok("behind the clock" in p1.get("prompt", "") and "Cast: Noura" in p1.get("prompt", "") and ".." not in p1.get("prompt", "") and "Her name is on the will" in p1.get("prompt", "") and "A modern Riyadh villa" in p1.get("prompt", ""), pre + f"the edited line, the cast's @name, the cliffhanger and the bible go in {p1.get('prompt','')[:200]}")
            ok((m.get("drama346") or {}).get("ep") == 1 and (m.get("drama346") or {}).get("of") == 3 and p1.get("aspect") == "9:16", pre + f"meta and the vertical format {m.get('drama346')}")
            # the whole season → one at a time
            pg.click("[data-act=dr346-all]"); pg.wait_for_timeout(2600)
            ok(len(vids()) == 1 and pg.evaluate("S.dr346.q.join(',')") == "2,3", pre + f"the rest wait while episode 1 is being made {len(posts)} {pg.evaluate('S.dr346.q')}")
            ok(pg.evaluate("!!document.querySelector('[data-act=dr346-stop]')") and pg.evaluate("document.querySelectorAll('.dst346.wait').length") == 2, pre + "the season says the others wait")
            jobs["r2"].update(status="done", progress=1, url="/media/ep1.mp4")
            pg.wait_for_function("()=>S.jobs.some(j=>j.meta&&j.meta.drama346&&j.meta.drama346.ep===2)", timeout=20000); pg.wait_for_timeout(2500)
            ok(len(vids()) == 2 and (vids()[1].get("meta") or {}).get("drama346", {}).get("ep") == 2, pre + f"episode 2 starts when episode 1 is ready, alone {len(vids())}")
            ok(pg.evaluate("!!document.querySelector('.dep346[data-ep=\"1\"] video')"), pre + "episode 1 plays in its card")
            jobs["r4"].update(status="failed", error="no")
            pg.wait_for_function("()=>S.jobs.some(j=>j.meta&&j.meta.drama346&&j.meta.drama346.ep===3)", timeout=20000)
            pg.wait_for_timeout(2500); ok(len(vids()) == 3, pre + f"a failed episode doesn't stop the season {len(vids())}")
            pg.click("[data-act=dr346-stop]") if pg.query_selector("[data-act=dr346-stop]") else None
            # without a text AI: a plain outline, still editable
            llm["mode"] = "off"; pg.evaluate("()=>{S.dr346.season=null;S.dr346.eps=5;persist();renderView()}"); pg.wait_for_timeout(300)
            pg.click("[data-act=dr346-write]"); pg.wait_for_function("()=>document.querySelectorAll('.dep346').length===5", timeout=10000)
            ok(pg.evaluate("S.dr346.season.by") == "here" and pg.evaluate("new Set(S.dr346.season.eps.map(e=>e.title)).size") == 5, pre + "no text AI → a five-episode outline written here, each its own title")
            ok(pg.evaluate("document.documentElement.scrollWidth<=innerWidth+1"), pre + "nothing sideways with a season")
            if os.environ.get("SHOTS"): pg.screenshot(path=f"{os.environ['SHOTS']}/v346-{w}-{lang}.png", full_page=True)
            ok(not errs, pre + f"no page errors {errs}")
            ctx.close()
        b.close()
finally:
    srv.terminate()
print("\nv346:", "ALL PASSED" if not fails else f"{len(fails)} FAILED"); sys.exit(1 if fails else 0)
