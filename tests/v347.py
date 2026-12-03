#!/usr/bin/env python3
"""v347: Moodboard — pin pictures and notes on a board (drag, size, remove/undo), the board's colours picked out here,
then the board → a picture (the first four pictures as references) → a video from a picture of the board.
Port 8848. The engine is stood in by routes on the page; uploads go to the real server."""
import os, sys, json, subprocess, tempfile, time, urllib.request
from PIL import Image
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8848; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v347-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
fails = []
def ok(c, m):
    print(("  ok  " if c else "  FAIL ") + m)
    if not c: fails.append(m)
PICS = []
for i, c in enumerate([(220, 30, 30), (30, 60, 210), (40, 170, 70), (240, 210, 40), (120, 40, 160)]):
    f = f"{D}/p{i}.png"; Image.new("RGB", (400 + i * 40, 300), c).save(f); PICS.append(f)
env = dict(os.environ, PORT=str(PORT), SECRET_KEY="v" * 40, FIREBASE_PROJECT_ID="", AGENTS_AUTO_LEARN="false", MIRROR_MEDIA="false", NV_AUTOCHECK="false", FREE_PERIOD="false")
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    for _ in range(80):
        try: urllib.request.urlopen(B + "/v1/health", timeout=1); break
        except Exception: time.sleep(0.25)
    with sync_playwright() as p:
        b = p.chromium.launch()
        for w, lang in [(1440, "en"), (390, "ar")]:
            ctx = b.new_context(viewport={"width": w, "height": 900 if w > 800 else 844}, has_touch=w < 800); pg = ctx.new_page(); errs = []
            pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
            posts, jobs = [], {}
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
            pg.goto(B + "/"); pg.wait_for_function("typeof API!=='undefined'&&API.mode==='server'", timeout=30000)
            pg.evaluate("l=>{S.langAsked=true;S.user={name:'T',method:'google'};AU.showAuth=false;setUILang(l);document.getElementById('modalRoot').innerHTML='';S.mb347=null;S.credits=9000;go('board347')}", lang); pg.wait_for_timeout(1200)
            pre = f"{w}/{lang}: "
            r = pg.evaluate("()=>({h1:document.querySelector('#main .view h1').textContent,empty:!!document.querySelector('.mbempty347'),nodes:document.querySelectorAll('.nd347').length,vidOff:document.querySelector('[data-act=mb347-vid]').disabled,wide:document.documentElement.scrollWidth<=innerWidth+1})")
            ok(r["h1"] in ("Moodboard", "لوحة الإلهام") and r["empty"] and r["nodes"] == 3 and r["vidOff"] and r["wide"], pre + f"the page: title, empty board, three nodes, video waits for a picture, nothing sideways {r}")
            r = pg.evaluate("()=>[!!TOOLS82.find(t=>t[1]==='board347'&&t[0]==='image'),!!HUBS.find(h=>h[0]==='image')[4].find(t=>t[0]==='board347'),!!STUDIOS336.find(x=>x[0]==='board347'),DROPS336.some(x=>x[0]==='board347')?'board347':DROPS336[0][0]]")
            ok(r == [True, True, True, "board347"], pre + f"in the Image section, Studios and first in New drops {r}")
            # nothing on the board, no words → nothing made
            pg.click("[data-act=mb347-pic]"); pg.wait_for_timeout(300); ok(len(posts) == 0, pre + "an empty board makes nothing")
            pg.set_input_files("input[data-mbup347]", PICS); pg.wait_for_function("()=>S.mb347.items.length===5", timeout=20000); pg.wait_for_timeout(1500)
            it = pg.evaluate("S.mb347.items.map(i=>[i.k,i.url])")
            ok(all(k == "pic" and u.startswith("/media/") for k, u in it), pre + f"five pictures pinned, each uploaded once to the server {[u[:20] for k,u in it]}")
            pal = pg.evaluate("S.mb347.pal")
            hx = lambda c: tuple(int(c[i:i + 2], 16) for i in (1, 3, 5))
            near = lambda t: any(sum(abs(a - b) for a, b in zip(hx(c), t)) < 60 for c in pal)
            ok(len(pal) >= 4 and near((220, 30, 30)) and near((30, 60, 210)) and near((40, 170, 70)), pre + f"the board's colours are picked out {pal}")
            ok(pg.evaluate("document.querySelectorAll('.mbref347').length") == 4, pre + "the first four pictures are numbered as references")
            # a note
            pg.click("[data-act=mb347-note]"); pg.wait_for_timeout(300)
            pg.fill(".mbi347.note textarea", "foggy, quiet, gold light" if lang == "en" else "ضباب، هدوء، ضوء ذهبي"); pg.wait_for_timeout(200)
            ok(pg.evaluate("S.mb347.items.filter(i=>i.k==='note')[0].t").startswith("foggy" if lang == "en" else "ضباب"), pre + "a note is typed on the board")
            # drag a picture and size it
            first = pg.evaluate("S.mb347.items[0].id"); x0 = pg.evaluate("S.mb347.items[0].x"); w0 = pg.evaluate("S.mb347.items[0].w")
            box = pg.locator(f".mbi347[data-mb347='{first}'] img").bounding_box()
            pg.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2); pg.mouse.down(); pg.mouse.move(box["x"] + box["width"] / 2 + 60, box["y"] + box["height"] / 2 + 30, steps=6); pg.mouse.up(); pg.wait_for_timeout(300)
            mv = pg.evaluate(f"S.mb347.items.find(i=>i.id==='{first}')")
            ok(mv["x"] > x0 + 0.02 and pg.evaluate("S.mb347.items[S.mb347.items.length-1].id") == first, pre + f"a dragged picture moves and comes to the top {x0:.3f}→{mv['x']:.3f}")
            sz = pg.locator(f".mbi347[data-mb347='{first}'] .mbsz347").bounding_box()
            pg.mouse.move(sz["x"] + 9, sz["y"] + 9); pg.mouse.down(); pg.mouse.move(sz["x"] + 9 + (-80 if lang == "ar" else 80), sz["y"] + 40, steps=6); pg.mouse.up(); pg.wait_for_timeout(300)
            ok(pg.evaluate(f"S.mb347.items.find(i=>i.id==='{first}').w") > w0 + 0.03, pre + "the corner makes a picture bigger")
            # remove + undo
            n0 = pg.evaluate("S.mb347.items.length"); pg.evaluate(f"document.querySelector(\".mbi347[data-mb347='{first}'] .mbx347\").click()"); pg.wait_for_timeout(300)
            ok(pg.evaluate("S.mb347.items.length") == n0 - 1, pre + "× removes it")
            pg.evaluate("()=>{const b=[...document.querySelectorAll('#toast button')].find(x=>/Undo|تراجع/.test(x.textContent));b&&b.click()}"); pg.wait_for_timeout(300)
            ok(pg.evaluate("S.mb347.items.length") == n0, pre + "Undo puts it back")
            # a colour of your own
            pg.evaluate("()=>{const i=document.querySelector('[data-mbcol347=\"0\"]');i.value='#112233';i.dispatchEvent(new Event('input',{bubbles:true}))}"); pg.wait_for_timeout(200)
            ok(pg.evaluate("S.mb347.pal[0]==='#112233'&&S.mb347.palOwn"), pre + "a colour can be changed by hand")
            # the board → a picture
            pg.fill("[data-mbwords347]", "a perfume bottle on wet stone"); pg.click("[data-set='mb347.ar'][data-val='4:5']"); pg.click("[data-set='mb347.n'][data-val='2']"); pg.wait_for_timeout(200)
            pg.click("[data-act=mb347-pic]"); pg.wait_for_function("()=>S.jobs.filter(j=>j.meta&&j.meta.mb347&&j.remote).length===2", timeout=20000)
            refs = pg.evaluate("S.mb347.items.filter(i=>i.k==='pic').slice(0,4).map(i=>i.url)")
            p1 = posts[0]; inp = p1.get("inputs") or {}
            ok(len(posts) == 2 and p1.get("kind") == "image" and p1.get("aspect") == "4:5", pre + f"two pictures asked, 4:5 {[x.get('kind') for x in posts]} {p1.get('aspect')}")
            ok([inp.get(k) for k in ("iRef", "iRef2", "iRef3", "iRef4")] == refs, pre + f"the first four pictures go as reference pictures 1–4 {inp}")
            pr = p1.get("prompt", "")
            ok("moodboard" in pr and "perfume bottle" in pr and ("foggy" in pr or "ضباب" in pr) and "#112233" in pr and "do not copy" in pr, pre + f"the words: the mood, the subject, the notes, the colours {pr[:220]}")
            # one is ready → pick it → the video
            jobs["r1"].update(status="done", progress=1, url="/media/out1.png"); pg.wait_for_function("()=>document.querySelector('[data-act=mb347-sel]')", timeout=20000)
            pg.click("[data-act=mb347-sel]"); pg.wait_for_timeout(300)
            ok(not pg.evaluate("document.querySelector('[data-act=mb347-vid]').disabled") and pg.evaluate("!!document.querySelector('.mbfrom347 img')"), pre + "tapping a picture of the board readies the video node")
            pg.fill("[data-mbvwords347]", "slow push-in, mist drifting"); pg.click("[data-set='mb347.vdur'][data-val='10']"); pg.wait_for_timeout(200)
            pg.click("[data-act=mb347-vid]"); pg.wait_for_function("()=>S.jobs.some(j=>j.meta&&j.meta.mb347v&&j.remote)", timeout=20000)
            v = [x for x in posts if x.get("kind") == "video"][0]
            ok((v.get("inputs") or {}).get("vStart") == "/media/out1.png" and v.get("dur") == 10 and "slow push-in" in v.get("prompt", "") and "first-frame picture" in v.get("prompt", ""), pre + f"the video starts on that picture, 10 s, with its words {v.get('inputs')} {v.get('prompt','')[:120]}")
            ok((v.get("meta") or {}).get("mb347v", {}).get("from"), pre + "the video remembers its picture")
            # kept after a reload
            pg.wait_for_timeout(900); pg.reload(); pg.wait_for_function("typeof API!=='undefined'&&API.mode==='server'", timeout=30000); pg.evaluate("go('board347')"); pg.wait_for_timeout(1000)
            ok(pg.evaluate("document.querySelectorAll('.mbi347').length") == 6, pre + "the board is kept after a reload")
            r = pg.evaluate("()=>({wide:document.documentElement.scrollWidth<=innerWidth+1,board:document.getElementById('mbb347').getBoundingClientRect().width})")
            ok(r["wide"] and r["board"] > min(w * 0.75, 600), pre + f"fits the screen {r}")
            pg.screenshot(path=f"/tmp/v347-{w}.png", full_page=False)
            ok(not errs, pre + f"no page errors {errs}")
            ctx.close()
        b.close()
finally:
    srv.terminate()
print("\nv347:", "ALL PASSED" if not fails else f"{len(fails)} FAILED"); sys.exit(1 if fails else 0)
