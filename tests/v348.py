#!/usr/bin/env python3
"""v348: AI avatars — the influencer studio. Real · Bold · Extreme, three steps (make → trend → video), a face photo,
the portrait then the full body made FROM it, a ready avatar or one of The Gatos to start from, a trend video from
the full body, a video's moves copied with Motion Control 3.0, keep as a character, The Gatos title in its display font.
Port 8849. The engine is stood in by routes on the page; uploads go to the real server."""
import os, sys, json, subprocess, tempfile, time, urllib.request
from PIL import Image
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8849; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v348-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
fails = []
def ok(c, m):
    print(("  ok  " if c else "  FAIL ") + m)
    if not c: fails.append(m)
FACE = D + "/face.png"; Image.new("RGB", (400, 400), (200, 150, 120)).save(FACE)
MOVE = D + "/move.webm"
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", "testsrc2=s=320x568:d=6:r=24", "-c:v", "libvpx-vp9", "-b:v", "200k", MOVE], check=True)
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
            pg.evaluate("l=>{S.langAsked=true;S.user={name:'T',method:'google'};AU.showAuth=false;setUILang(l);document.getElementById('modalRoot').innerHTML='';S.in348=null;S.credits=9000;go('avatars348')}", lang)
            pg.wait_for_function("()=>document.querySelectorAll('.gb348').length>=40", timeout=20000); pg.wait_for_timeout(500)
            pre = f"{w}/{lang}: "
            r = pg.evaluate("()=>({types:document.querySelectorAll('.tyb348').length,steps:document.querySelectorAll('.st348 [role=tab]').length,gatos:document.querySelectorAll('.gatos348 .gb348').length,people:document.querySelectorAll('.gal348:not(.gatos348) .gb348').length,faq:document.querySelectorAll('.faq348 details').length,hero:document.querySelectorAll('.hp348 img').length,wide:document.documentElement.scrollWidth<=innerWidth+1})")
            ok(r == {"types": 3, "steps": 3, "gatos": 10, "people": 30, "faq": 5, "hero": 5, "wide": True}, pre + f"the page: Real/Bold/Extreme, three steps, The Gatos 10, ready avatars 30, questions, hero pictures {r}")
            r = pg.evaluate("()=>{const g=document.querySelector('.gatos348 .gt348');const s=g&&getComputedStyle(g);return {font:s&&s.fontFamily,clip:s&&(s.backgroundClip||s.webkitBackgroundClip),text:g&&g.textContent,link:!!document.querySelector('link[href*=\"Luckiest+Guy\"]')}}")
            ok(r["text"] == "The Gatos" and "Luckiest Guy" in (r["font"] or "") and r["clip"] == "text" and r["link"], pre + f"The Gatos title in the display font with the gradient {r}")
            r = pg.evaluate("()=>[!!TOOLS82.find(t=>t[1]==='avatars348'&&t[0]==='chars'),HUBS.find(h=>h[0]==='chars')[4][0][0],!!STUDIOS336.find(x=>x[0]==='avatars348'),DROPS336[0][0]]")
            ok(r == [True, "avatars348", True, "avatars348"], pre + f"first in Characters, in Studios, first in New drops {r}")
            # Real hides the character kinds; Extreme shows them
            ok(pg.evaluate("!document.querySelector('[data-act=inf348-o][data-k=kind]')"), pre + "Real: no fantasy kinds")
            pg.click("[data-act=inf348-type][data-v=extreme]"); pg.wait_for_timeout(200)
            pg.click("[data-act=inf348-o][data-k=kind][data-v=elf]"); pg.click("[data-act=inf348-o][data-k=gender][data-v=male]")
            pg.click("[data-act=inf348-d][data-v=freckles]"); pg.click("[data-act=inf348-d][data-v=beard]")
            ok(pg.evaluate("S.in348.o.kind==='elf'&&S.in348.det.join()==='freckles,beard'"), pre + "options and details chosen")
            pg.evaluate("()=>{const s=S.in348;s.det=['freckles','dimples','tattoos','glasses'];renderView()}"); pg.click("[data-act=inf348-d][data-v=scar]")
            ok(pg.evaluate("S.in348.det.length===4"), pre + "at most 4 details")
            pg.click("[data-act=inf348-rand]"); ok(pg.evaluate("Object.keys(S.in348.o).length===7&&S.in348.det.length>=1"), pre + "Randomise fills every option")
            pg.evaluate("()=>{const s=S.in348;s.type='extreme';s.o={gender:'male',kind:'elf',eth:'gulf',age:'25',body:'athletic',hair:'long',head:'none'};s.det=['freckles'];renderView()}")
            pg.fill("[data-inf348name]", "Zayd"); pg.fill("[data-inf348words]", "loves desert sunsets")
            pg.set_input_files("input[data-inf348face]", FACE); pg.wait_for_function("()=>document.querySelector('.face348.has')", timeout=5000)
            pg.click("[data-act=inf348-make]"); pg.wait_for_function("()=>S.jobs.some(j=>j.meta&&j.meta.inf348&&j.remote)", timeout=20000)
            pj = posts[-1]; pr = pj.get("prompt", "")
            ok(pj.get("kind") == "image" and pj.get("aspect") == "1:1" and (pj.get("inputs") or {}).get("iRef", "").startswith("/media/") and "elf" in pr and "Gulf Arab" in pr and "freckles" in pr and "loves desert sunsets" in pr and "white background" in pr and "keep it exactly" in pr, pre + f"the portrait: square, the face as reference, the choices in the words {pj.get('inputs')} {pr[:160]}")
            ok(pg.evaluate("S.in348.list[0].name==='Zayd'&&S.in348.cur===S.in348.list[0].id"), pre + "the avatar is in the list and chosen")
            n0 = len(posts); jobs["r%d" % n0].update(status="done", progress=1, url="/media/face1.png")
            pg.wait_for_function(f"()=>S.jobs.filter(j=>j.meta&&j.meta.inf348&&j.remote).length===2", timeout=20000)
            bj = posts[-1]
            ok(bj.get("aspect") == "9:16" and (bj.get("inputs") or {}).get("iRef") == "/media/face1.png" and "full-body" in bj.get("prompt", "") and "same person" in bj.get("prompt", "") and "elf" in bj.get("prompt", ""), pre + f"the full body is made FROM the portrait {bj.get('inputs')}")
            pg.wait_for_timeout(2000); ok(len(posts) == n0 + 1, pre + "the full body is asked for once")
            jobs["r%d" % (n0 + 1)].update(status="done", progress=1, url="/media/body1.png"); pg.wait_for_timeout(2500)
            # step 2 + 3: a trend video from the full body
            pg.click("[data-act=inf348-tab][data-v=trend]"); pg.click("[data-act=inf348-t][data-v=dance]")
            pg.click("[data-act=inf348-tab][data-v=go]"); pg.click("[data-act=inf348-dur][data-v='10']")
            ok(pg.evaluate("document.querySelector('.pv348 img')&&document.querySelector('.pv348 img').getAttribute('src')==='/media/body1.png'"), pre + "step 3 shows the full body")
            pg.click("[data-act=inf348-go]"); pg.wait_for_function("()=>S.jobs.some(j=>j.meta&&j.meta.inf348v&&j.remote)", timeout=20000)
            v = posts[-1]
            ok(v.get("kind") == "video" and (v.get("inputs") or {}).get("vStart") == "/media/body1.png" and v.get("dur") == 10 and v.get("aspect") == "9:16" and "viral dance" in v.get("prompt", ""), pre + f"the trend video starts from the full body, 10 s, 9:16 {v.get('inputs')} {v.get('prompt','')[:90]}")
            # copy a video's moves (Motion Control 3.0)
            pg.click("[data-act=inf348-tab][data-v=trend]"); pg.click("[data-act=inf348-own]")
            pg.set_input_files("input[data-inf348move]", MOVE); pg.wait_for_function("()=>M.inf348v", timeout=8000)
            pg.click("[data-act=inf348-tab][data-v=go]"); n1 = len(posts); pg.click("[data-act=inf348-go]"); pg.wait_for_timeout(500)
            ok(len(posts) == n1, pre + "no copy without the consent tick")
            pg.click("[data-act=inf348-tab][data-v=trend]"); pg.check("[data-inf348consent]"); pg.click("[data-act=inf348-tab][data-v=go]")
            pg.click("[data-act=inf348-go]"); pg.wait_for_function(f"()=>S.jobs.filter(j=>j.meta&&j.meta.inf348v&&j.remote).length===2", timeout=20000)
            m = posts[-1]; inp = m.get("inputs") or {}
            ok(m.get("model") == "mc30" and inp.get("mcChar") == "/media/body1.png" and str(inp.get("mcMove", "")).startswith("/media/") and (m.get("meta") or {}).get("consent"), pre + f"Motion Control 3.0 copies the video's moves onto the avatar {m.get('model')} {inp}")
            # keep as a character → @Zayd
            pg.click("[data-act=inf348-keep]"); pg.wait_for_timeout(300)
            ok(pg.evaluate("S.chars.some(c=>c.name==='Zayd'&&c.face==='/media/face1.png')"), pre + "kept as one of the characters (with its face)")
            # a Gatos as the avatar
            pg.evaluate("()=>{const e=document.querySelector('.gatos348 .gb348'),m=document.querySelector('#main');m.scrollTop+=e.getBoundingClientRect().top-200}"); pg.wait_for_timeout(300)
            pg.locator(".gatos348 .gb348").first.click(); pg.wait_for_timeout(400)
            r = pg.evaluate("()=>{const a=S.in348.list.find(x=>x.id===S.in348.cur);return {cast:a&&a.cast,tab:S.in348.tab,face:!!(a&&a.face)}}")
            ok(r["cast"] and r["tab"] == "trend" and r["face"], pre + f"a Gatos becomes the avatar, straight to step 2 {r}")
            ok(pg.evaluate("document.documentElement.scrollWidth<=innerWidth+1"), pre + "nothing sideways")
            pg.evaluate("document.querySelector('#main').scrollTop=0"); pg.wait_for_timeout(300); pg.screenshot(path=f"/tmp/v348-{w}.png")
            ok(not errs, pre + f"no page errors {errs}")
            ctx.close()
        b.close()
finally:
    srv.terminate()
print("\nv348:", "ALL PASSED" if not fails else f"{len(fails)} FAILED"); sys.exit(1 if fails else 0)
