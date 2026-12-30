#!/usr/bin/env python3
"""v395: the film plan — a ready script or an idea → pictures approved before any video → a shot list with every field → takes with what
the engine really gets (the first line is how it is filmed, times, the camera's path from above), checked from the bottom up with ONE
change per retake, two engines compared blind → better quality for the picks → the editor with all of them in order; auditions and
the new character sheet; a painted fix that leaves the rest of the picture untouched; the editor never takes its own save for another
device's. Stand-in engine and text AI: no credits. Ports 8395/8396. Run: python3 tests/v395.py (SHOTS=dir, ONLY=server|en|ar)"""
import asyncio, io, json, os, shutil, signal, subprocess, sys, tempfile, threading, time, urllib.request, urllib.error
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from PIL import Image, ImageChops, ImageDraw, ImageStat
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = int(os.environ.get("P395", 8395)); EP = PORT + 1; B = f"http://localhost:{PORT}"; SH = os.environ.get("SHOTS"); D = tempfile.mkdtemp(prefix="nooi-v395-"); fails = []
def ok(c, w, d=""): print(("✓ " if c else "✗ ") + w + ("" if c else f"  -> {str(d)[:700]}"), flush=True); c or fails.append(w)
os.makedirs(D + "/data"); os.makedirs(D + "/media")
for x in ("public", "node_modules"): os.symlink(f"{ROOT}/{x}", f"{D}/{x}")
json.dump({"users": {"dev_cust": {"plan": "studio", "planUntil": 4102444800000, "credits": 20000, "jobs": {}}, "dev_free": {"credits": 5, "jobs": {}}}}, open(D + "/data/db.json", "w"))
subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=640x360:r=12:d=4", "-c:v", "libvpx-vp9", "-b:v", "300k", D + "/r.webm"], check=True); subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", D + "/r.webm", "-c:v", "libx264", "-pix_fmt", "yuv420p", D + "/r.mp4"], check=True)
Image.new("RGB", (1024, 576), (40, 160, 90)).save(D + "/r.png")
REQ, LLM, FAIL = [], [], {"take": 0}
FILM = {"title": "The Door", "logline": "Mona wants to leave, the door won't open.", "look": "cold blue", "beats": ["quiet", "panic", "calm"], "assets": [{"k": "char", "name": "Mona", "d": "a woman of 30 in a red coat"}, {"k": "loc", "name": "Hall", "d": "a long hall, one window on the left"}],
        "shots": [{"size": "ws", "angle": "threeq", "lens": 35, "action": "Mona walks to the door", "line": "", "secs": 5, "light": "window from the left", "els": ["Mona", "Hall"]}, {"size": "zz", "angle": "low", "lens": 50, "action": "She pulls the handle, it doesn't move", "line": "Open.", "who": "Mona", "how": "quietly", "secs": 5, "els": ["Mona", "Hall"]}, {"size": "cu", "angle": "eye", "lens": 85, "action": "She laughs", "secs": 5, "els": ["Mona"]}]}
class Eng(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def out(self, o, ct="application/json"): b = o if isinstance(o, bytes) else json.dumps(o).encode(); self.send_response(200); self.send_header("content-type", ct); self.send_header("content-length", str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_GET(self):
        f = self.path.split("?")[0].strip("/")
        if f in ("r.mp4", "r.png"): return self.out(open(D + "/" + f, "rb").read(), "video/mp4" if f.endswith("4") else "image/png")
        t = self.path.split("taskId=")[-1]; vid = t.isdigit() and int(t) < len(REQ) and "video" in REQ[int(t)]["kind"]; self.out({"code": 200, "data": {"state": "success", "resultJson": json.dumps({"resultUrls": [f"http://localhost:{EP}/r.{'mp4' if vid else 'png'}"]})}})
    def do_POST(self):
        j = json.loads(self.rfile.read(int(self.headers.get("content-length") or 0)) or b"{}")
        if self.path.endswith("/messages"):
            m = json.dumps(j, ensure_ascii=False); LLM.append(m)
            if "writer and the director of a short film" in m: a = FILM
            elif "is a film location" in m: a = {"light": {"ok": True, "note": "window"}, "anchor": {"ok": False, "note": "nothing large"}, "angle": {"ok": True}, "clean": {"ok": True}, "fix_en": "Add one large sofa on the right."}
            elif "You check one take" in m:
                if FAIL["take"]: self.send_response(500); self.end_headers(); return
                a = {"issues": [{"level": "cinema", "what": "flat pose", "at": 1, "why": "x"}, {"level": "integrity", "what": "the hand melts", "at": 2.04, "why": "too many actions"}], "fix": "one action", "fix_en": "Only one action: the hand rests on the handle."}
            elif "into natural English" in m:   # a stand-in translator: every Arabic word becomes one English word, the rest stays
                import re; t = " ".join(x.get("text", "") if isinstance(x, dict) else str(x) for x in (j["messages"][-1]["content"] if isinstance(j["messages"][-1]["content"], list) else [j["messages"][-1]["content"]])); q = t.split('"""'); src = q[1] if len(q) > 2 else t.split("\n", 1)[-1]
                return self.out({"id": "m", "type": "message", "role": "assistant", "model": "m", "stop_reason": "end_turn", "content": [{"type": "text", "text": re.sub(r"[\u0600-\u06ff]+", "word", src)}], "usage": {}})
            else: a = {}
            return self.out({"id": "m", "type": "message", "role": "assistant", "model": "m", "stop_reason": "end_turn", "content": [{"type": "text", "text": json.dumps(a)}], "usage": {"input_tokens": 1, "output_tokens": 1}})
        if "createTask" in self.path: k = str(j.get("model")); REQ.append({"kind": "video" if any(x in k for x in ("video", "seedance", "kling", "topaz/video")) else "image", "model": k, "input": j.get("input") or {}}); return self.out({"code": 200, "data": {"taskId": str(len(REQ) - 1)}})
        self.out({"code": 200, "data": 9999})
threading.Thread(target=ThreadingHTTPServer(("0.0.0.0", EP), Eng).serve_forever, daemon=True).start()
env = {k: v for k, v in os.environ.items() if not k.startswith(("LLM_", "ANTHROPIC_", "NVIDIA_", "OPENAI_", "KIE_", "FAL_", "GOOGLE_", "GEMMA_", "FIREBASE_", "NOOI_", "MINIMAX", "RENDER_", "SITE_DB", "WHISPER", "LOCAL_LLM", "ELEVENLABS", "DASHSCOPE"))}
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env={**env, "PORT": str(PORT), "SECRET_KEY": "k" * 40, "PUBLIC_BASE_URL": B, "FREE_PERIOD": "false", "KIE_API_KEY": "stand-in", "KIE_BASE_URL": f"http://localhost:{EP}", "LLM_BASE_URL": f"http://localhost:{EP}", "LLM_API_KEY": "x", "LLM_MODEL": "m", "NV_AUTOCHECK": "false", "C2PA": "false"}, stdout=open(D + "/log", "w"), stderr=subprocess.STDOUT, start_new_session=True)
for _ in range(120):
    try: urllib.request.urlopen(B + "/v1/health", timeout=1); break
    except Exception: time.sleep(.25)
def api(path, body=None, who="cust"):
    r = urllib.request.Request(B + path, data=None if body is None else json.dumps(body).encode(), headers={"content-type": "application/json", "X-Dev-User": who})
    try:
        with urllib.request.urlopen(r, timeout=60) as a: return a.status, json.loads(a.read() or b"{}")
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b"{}")
def done(i, who="cust", n=160):
    for _ in range(n):
        s, j = api("/v1/jobs/" + i, None, who)
        if j.get("status") in ("done", "failed", "complete"): return j
        time.sleep(.25)
    return j
bal = lambda who="cust": api("/v1/billing", None, who)[1]["credits"]

def server():
    b0 = bal(); s, r = api("/v1/film395/plan", {"idea": "Mona is locked in", "secs": 30, "names": ["Mona"], "lang": "en"}); f = r.get("film", {})
    ok(s == 200 and [x["size"] for x in f["shots"]] == ["ws", "ms", "cu"] and sum(x["secs"] for x in f["shots"]) == 30 and all(3 <= x["secs"] <= 15 for x in f["shots"]) and b0 - bal() == 1, "the plan: every field is filled, the seconds add up to what was asked, 1 credit", r)
    s, r = api("/v1/film395/plan", {"idea": "x"}); ok(s == 400 and r.get("errorAr"), "no idea: nothing is asked or charged", r)
    im = Image.new("RGB", (1200, 900), (200, 60, 60)); d = ImageDraw.Draw(im); [d.line([(x, 0), (x, 900)], fill=(20, 20, 200), width=3) for x in range(0, 1200, 24)]; im.save(D + "/media/orig.jpg", quality=95)
    b1 = bal(); s, r = api("/v1/film395/place", {"url": "/media/orig.jpg", "lang": "en"}); ok(s == 200 and not r["check"]["ok"] and r["check"]["light"]["ok"] and not r["check"]["anchor"]["ok"] and "sofa" in r["check"]["fixEn"] and b1 - bal() == 1, "a place is judged on its light, landmark, angle and cleanness", r)
    ok(api("/v1/film395/place", {"url": "/media/../data/db.json"})[0] == 400, "only a picture of this site is looked at")
    body = {"kind": "image", "model": "nanopro", "prompt": "Edit reference picture 1: in exactly that marked area, a window.", "aspect": "4:3", "inputs": {"iRef": "/media/orig.jpg", "iRef2": "/media/orig.jpg"}, "meta": {"keepWords": True, "rl344": {"gid": "g", "i": 0, "mode": "fix", "aspect": "4:3", "mask": [{"r": .05, "p": [[.5, .5], [.6, .5]]}]}}}
    Image.new("RGB", (1024, 768), (40, 160, 90)).save(D + "/r.png"); j = done(api("/v1/jobs", body)[1]["id"]); out = Image.open(D + j["url"].replace(B, "")).convert("RGB") if j.get("url") else None
    a = Image.open(D + "/media/orig.jpg").crop((0, 0, 300, 300)); o = out and out.crop((0, 0, 300, 300)); diff = o and ImageStat.Stat(ImageChops.difference(a, o)).mean; diff = diff and max(diff)
    ok(out and out.size == (1200, 900) and abs(out.getpixel((660, 450))[1] - 160) < 12 and diff < 6, "a painted fix: only the painted part changes, the rest is the client's own picture at its own size", [j.get("url"), out and out.size, out and out.getpixel((660, 450)), diff])
    Image.new("RGB", (1024, 576), (40, 160, 90)).save(D + "/r.png")
    # the clips that show how a thing works: only for Seedance with pictures, their seconds are paid
    shutil.copy(D + "/r.mp4", D + "/media/how.mp4"); vb = {"kind": "video", "model": "seedance20", "prompt": "A hand opens the #box", "dur": 5, "aspect": "16:9", "cid": "v1", "inputs": {"vRef1": "/media/orig.jpg"}, "meta": {"refs130": [{"slot": "vRef1", "tag": "box"}], "vref395": [{"url": "/media/how.mp4", "name": "box", "k": "prop", "dur": 4}, {"url": "/etc/passwd"}, {"url": "https://evil.example/x.mp4"}]}}
    p0 = api("/v1/jobs/quote", {**vb, "meta": {"refs130": vb["meta"]["refs130"]}})[1]["price"]; p1 = api("/v1/jobs/quote", vb)[1]["price"]; j = done(api("/v1/jobs", vb)[1]["id"]); q = [x for x in REQ if x["model"].startswith("bytedance")][-1]["input"]
    ok(q.get("reference_video_urls") == [B + "/media/how.mp4"] and "@Video1 shows how box works" in q["prompt"] and "@Image1" in q["prompt"] and p1 > p0 and j.get("cost", p1) == p1, "a “how it works” clip goes to Seedance as a reference video, only this site's files, and its seconds are in the price", [q, p0, p1, j.get("cost")])
    # a take: from the bottom up, one change
    b2 = bal(); s, r = api("/v1/film395/take", {"job": j["id"], "words": "x", "lang": "en"}); c = r.get("check", {}); ok(s == 200 and [i["level"] for i in c["issues"]] == ["integrity", "cinema"] and c["issues"][0]["at"] == 2 and c["fixEn"].startswith("Only one action") and b2 - bal() == 1, "a take is checked from the bottom up and gets ONE change", r)
    FAIL["take"] = 1; b3 = bal(); s, r = api("/v1/film395/take", {"job": j["id"]}); FAIL["take"] = 0; ok(s == 502 and r.get("errorAr") and bal() == b3, "the AI didn't answer: the credit is given back", [s, r, b3, bal()])
    ok(api("/v1/film395/take", {"job": j["id"]}, "free")[0] == 400, "somebody else's take can't be checked")
    # the blind test
    g = [done(api("/v1/jobs", {"kind": "video", "model": m, "prompt": "a cat " + m, "dur": 5, "aspect": "16:9", "cid": "b" + m, "meta": {"blind395": "G1"}})[1]["id"])["id"] for m in ("kling30", "wan30")]
    v = {"a": g[0], "b": g[1], "win": "b"}; r1, r2, r3 = api("/v1/arena395", v), api("/v1/arena395", v), api("/v1/arena395", {**v, "a": g[1]}); t = api("/v1/arena395")[1]
    ok(r1[0] == 200 and r1[1]["b"] == "wan30" and r2[0] == 409 and r3[0] == 400 and [x["id"] for x in t["items"]] == ["wan30", "kling30"] and t["items"][0]["score"] > 1000 > t["items"][1]["score"] and t["n"] == 1, "a blind vote counts once and ranks the two engines", [r1, r2, r3, t])

FACE = "/media/face.png"
async def page(b, lang, w, h):
    t = f"{lang} {w}"; c = await b.new_context(viewport={"width": w, "height": h}, extra_http_headers={"X-Dev-User": "cust"}, has_touch=w < 500); p = await c.new_page(); errs = []; p.on("pageerror", lambda e: errs.append(str(e)[:200])); p.on("dialog", lambda d: asyncio.ensure_future(d.accept("the lid opens")))
    E = p.evaluate; await p.goto(f"{B}/?lang={lang}"); await p.wait_for_function("window.GO385")
    await E("l=>{S.user=S.user||{name:'T',method:'email'};S.langAsked=1;S.myPlan='studio';S.credits=20000;setUILang(l);document.querySelector('#modalRoot').innerHTML='';document.querySelector('#langsug')?.remove();go('film395')}", lang); await p.wait_for_function("window.FILM395&&document.querySelector('[data-f395=kit]')")
    blank = await E("()=>[...document.querySelectorAll('.film395 .btn svg,.film395 .chip svg')].filter(s=>!s.innerHTML.trim()).length")
    ok(await p.locator("[data-f395=kit]").count() == 12 and not blank, f"{t}: twelve ready scripts, every icon drawn", blank)
    await p.click('[data-f395=kit][data-v=safe]'); await p.wait_for_selector(".ac395")
    X = "S.film395.list.find(f=>f.id===S.film395.cur)"; st = await E(f"()=>[{X}.shots.length,{X}.assets.map(a=>a.name),document.querySelectorAll('[data-f395o]:disabled').length]"); ok(st == [3, ["Salma", "Office", "Safe"], 3], f"{t}: a script fills the plan; nothing can be approved without a picture", st)
    n0 = len(REQ); await E("()=>{S.film395.tab='takes';renderView()}"); await p.click('[data-f395=take]'); await p.wait_for_timeout(500); ok(len(REQ) == n0 and await E("()=>S.film395.tab") == "world", f"{t}: no approved pictures — no video is made")
    # auditions → a face → clothes → the sheet
    await p.click('[data-f395=cast]'); await p.fill("#c395d", "a tired night guard"); await p.click('[data-f395="c-go"]'); await p.wait_for_function("document.querySelectorAll('.faces395 img').length===4", timeout=40000)
    q = [x["input"].get("prompt", "") for x in REQ[n0:]]; ok(len(q) == 4 and len(set(q)) == 4 and all("neutral grey background" in x and "night guard" in x for x in q), f"{t}: four different auditions on grey", q[:2])
    await p.locator('[data-f395="c-pick"]').first.click(); await p.click('[data-f395="c-keep"]'); await p.wait_for_selector("#c395f"); await p.fill("#c395f", "navy uniform"); await p.click('[data-f395="c-fit"]'); await p.wait_for_function("document.querySelectorAll('.faces395.tall img').length===4", timeout=40000); await p.locator('[data-f395="c-wear"]').first.click()
    n1 = len(REQ); await p.click('[data-f395="c-sheet"]'); await p.wait_for_function("n=>S.jobs.some(j=>j.kind==='sheet'&&j.status==='complete')", arg=0, timeout=40000); s = REQ[n1]["input"]; pics = s.get("image_input") or s.get("input_urls") or s.get("image_urls") or []
    ok("cut off at the neck" in s["prompt"] and "Only one face" in s["prompt"] and "reference picture 2" in s["prompt"] and len(pics) == 2, f"{t}: the sheet: one large face, the body without the head, the chosen clothes", s); SH and await p.screenshot(path=f"{SH}/{lang}-cast.png")
    await p.click('.cast395 [data-act=close-sheet]')
    a = await E(f"()=>{{const a={X}.assets[0];return[a.ok,!!charById(a.ch),{X}.shots[0].els]}}"); ok(a[0] and a[1] and a[2][0] == "Salma", f"{t}: the picked face is approved and joins the characters", a)
    # places and things
    for i in (1, 2): await p.locator('[data-f395=pic]').nth(i - 1).click()
    await p.wait_for_function(f"{X}.assets.slice(1).every(a=>{{const e=els339().find(e=>e.id===a.el);return e&&e.url}})", timeout=40000)
    await p.click('[data-f395=chk]'); await p.wait_for_selector(".ck395 li.n", timeout=20000); ok(await p.locator(".ck395 li").count() == 4 and await p.locator("[data-f395=picfix]").count() == 1, f"{t}: the place is checked and can be made again with the fixes")
    await p.click('[data-f395=rev]'); await p.wait_for_function(f"{X}.assets.length===4", timeout=40000); r = await E(f"()=>{X}.assets.map(a=>a.name)"); ok(r[2].startswith("Office_"), f"{t}: the other side of the place becomes a place of its own", r)
    for _ in range(4):
        x = p.locator("[data-f395o]:not(:checked):not(:disabled)")
        if await x.count(): await x.first.click(); await p.wait_for_timeout(150)
    ok(await p.locator(".gate395.ok").count() == 1, f"{t}: everything approved — the gate opens"); SH and await p.screenshot(path=f"{SH}/{lang}-world.png", full_page=True)
    # the shots: the map, a missing field
    await p.click('.tabs395 [data-v=shots]'); await p.locator("[data-f395=map]").first.click(); await p.locator("svg[data-map395]").scroll_into_view_if_needed(); await p.wait_for_timeout(300); bx = await p.locator('[data-m395$="|c1"]').bounding_box(); sv = await p.locator("svg[data-map395]").bounding_box()
    await p.mouse.move(bx["x"] + bx["width"] / 2, bx["y"] + bx["height"] - 12); await p.mouse.down(); await p.mouse.move(sv["x"] + sv["width"] * .9, sv["y"] + sv["height"] * .5, steps=4); await p.mouse.up()
    w = await E(f"()=>FILM395.words({X},[{X}.shots[0]],{{}})"); ok(w.split("\n")[0] == "Wide shot, three-quarter angle, 35mm lens." and "starts at 3 o'clock" in w and "@Salma" in w and "From 0:00 to 0:08" in w, f"{t}: the first line is how it is filmed; then who, times and the camera's path", w)
    await p.locator('[data-f395f$="|action"]').nth(1).fill(""); ok(await p.locator(".st395.n").count() == 1, f"{t}: a shot with an empty field says it isn't ready"); await p.locator('[data-f395f$="|action"]').nth(1).fill("She kneels by the safe"); await p.locator('[data-f395f$="|action"]').nth(1).blur()
    # takes
    await p.click('.tabs395 [data-v=takes]'); await p.wait_for_function("[...document.querySelectorAll('.p395')].every(e=>!/…/.test(e.textContent))", timeout=15000); n2 = len(REQ); b0 = bal(); price = int((await p.locator('[data-f395=take] .p395').first.inner_text()).replace("cr", "").replace(",", "").strip().split()[0])
    await p.locator("[data-f395=take]").first.click(); await p.wait_for_selector(".tk395 video", timeout=60000); v = [x for x in REQ[n2:] if x["kind"] == "video"][0]; j = json.dumps(v["input"], ensure_ascii=False)
    ok("three-quarter angle, 35mm lens" in j and "/media/" in j and b0 - bal() == price, f"{t}: the take gets the shot's words and the approved pictures, at the price on the button", [v["model"], j[:500], b0 - bal(), price])
    await p.locator("[data-f395=tchk]").first.click(); await p.wait_for_selector("[data-f395=retake]", timeout=30000); n3 = len(REQ); await p.click("[data-f395=retake]"); await p.wait_for_function("document.querySelectorAll('.tk395 video').length===2", timeout=60000); v = [x for x in REQ[n3:] if x["kind"] == "video"][0]
    ok("The one change from the last take: Only one action" in json.dumps(v["input"]), f"{t}: the retake is the same shot with that one change", v["input"]); SH and await p.screenshot(path=f"{SH}/{lang}-takes.png", full_page=True)
    await p.locator("[data-f395=blind]").nth(1).click(); await p.wait_for_selector(".vote395", timeout=90000); hid = await p.locator(".tg395").nth(1).inner_text(); await p.click('.vote395 [data-v=a]'); await p.wait_for_function("!document.querySelector('.vote395')"); sd = [x["input"] for x in REQ if "seedance" in x["model"]][-1]; ok(len(sd.get("reference_image_urls", [])) == 3 and "@Image1 is the person Salma" in sd["prompt"] and "first_frame_url" not in sd, f"{t}: Seedance gets every approved picture straight as a reference", sd); ok(("Engine A" in hid or "المحرك A" in hid) and await E(f"()=>!!{X}.shots[1].pick"), f"{t}: two engines without names; the vote picks the winner", hid)
    await p.locator("[data-f395=pick]").first.click(); await p.click('.tabs395 [data-v=finish]'); n4 = len(REQ); await p.locator("[data-f395=upq]").first.click(); await p.wait_for_selector(".fin395 .st395.y", timeout=60000); ok(any("topaz" in x["model"] for x in REQ[n4:]), f"{t}: only the chosen take is raised in quality", [x["model"] for x in REQ[n4:]])
    side = await E("()=>{const m=document.querySelector('#main');return m.scrollWidth-m.clientWidth}"); await p.click('[data-f395=tab][data-v=learn]'); await p.wait_for_selector(".rk395 li"); ok(side <= 1 and await p.locator("[data-f395d]").count() == 30 and await p.locator(".lib395 img").count() >= 6, f"{t}: lessons, the shot library, the ranking and the thirty days", side); SH and await p.screenshot(path=f"{SH}/{lang}-learn.png", full_page=True)
    ok(not errs, f"{t}: no page errors", errs)
    if w > 1000 if isinstance(w, int) else lang == "en":
        await E("()=>{S.film395.tab='finish';renderView()}"); await p.click("[data-f395=studio]"); await p.wait_for_function("window.__studio&&window.__studio.editor.project.tracks.flatMap(t=>t.clips).length>=2", timeout=60000); cl = await E("()=>window.__studio.editor.project.tracks.flatMap(t=>t.clips).map(c=>[c.start,c.dur])"); ok(len(cl) == 2 and abs(cl[1][0] - cl[0][1]) < .1, f"{t}: the editor opens with the chosen takes one after the other", cl)
        # the editor's own save is never "a newer copy from another device"
        await p.wait_for_function("window.__studio.ui.get().saved==='saved'", timeout=30000); hold = {"on": 1}
        async def slowly(r): a = await r.fetch() if False else None; await asyncio.sleep(6 if hold["on"] else 0); await r.continue_()
        await p.route(lambda u: u.endswith("/v1/projects"), slowly); await E("()=>{document.dispatchEvent(new Event('visibilitychange'));const e=window.__studio.editor;e.run('x',p=>{p.name='Mine'});e.select([p0=e.project.tracks.flatMap(t=>t.clips)[0].id])}"); await p.wait_for_timeout(9000); r = await E("()=>[window.__studio.editor.selection.length,window.__studio.editor.project.name]"); ok(r == [1, "Mine"], f"{t}: a save that ends while the editor asks for newer copies doesn't reopen the project", r)
    await c.close()
async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch(args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]); ONLY = os.environ.get("ONLY", "en,ar")
        for l, w, h in (("en", 1280, 860), ("ar", 390, 844)):   # (one after the other: they share the stand-in engine's log and the account)
            if l not in ONLY and ONLY != "page": continue
            try: await page(b, l, w, h)
            except Exception as e: import traceback; ok(False, l + " stopped", [x.line for x in traceback.extract_tb(e.__traceback__) if x.filename == __file__][-1:] + [repr(e), await b.contexts[0].pages[0].evaluate("()=>[document.querySelector('#toast')?.textContent,document.querySelector('.film395')?.innerText.slice(-700)]") if b.contexts else ""])
        await b.close()
try:
    if os.environ.get("ONLY", "server") == "server": server()
    if os.environ.get("ONLY") != "server": asyncio.run(main())
finally: os.killpg(srv.pid, signal.SIGTERM)
print("v395:", "ALL OK" if not fails else f"{len(fails)} FAILED"); sys.exit(1 if fails else 0)
