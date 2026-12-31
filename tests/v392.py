"""v392: the prompt box goes to the motion studio with one tap: words, pictures, length and shape; the site's text AI (a stand-in here)
writes a project of editable layers; the project that was open stays in Projects. Ports 8921 / 8922. FORGE=http://… also makes one real MP4
on a running motion server (its secret in FORGE_PROXY_SECRET). Run: python3 tests/v392.py"""
import base64, http.server, json, os, re, signal, struct, subprocess, sys, tempfile, threading, time, urllib.request, zlib
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); D = tempfile.mkdtemp(prefix="nooi-392-"); B = "http://localhost:8921"; bad = []; asked = []; mode = {"broken": 0, "down": False}
def ok(c, w, d=""):
    print(("  ok   " if c else "  FAIL ") + w + ("" if c else f"  -> {str(d)[:300]}"), flush=True)
    if not c: bad.append(w)
def png(w, h, c):
    k = lambda t, b: struct.pack(">I", len(b)) + t + b + struct.pack(">I", zlib.crc32(t + b)); return b"\x89PNG\r\n\x1a\n" + k(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + k(b"IDAT", zlib.compress((b"\0" + bytes(c) * w) * h)) + k(b"IEND", b"")
AR = {"headline": "قهوة الصباح", "subline": "محمصة اليوم", "cta": "اطلب اليوم", "beats": [{"title": "حبوب مختارة", "note": "", "seconds": 2}]}
EN = {"headline": "Morning coffee", "subline": "Roasted today", "cta": "Order today", "beats": [{"title": "Chosen beans", "note": "", "seconds": 2}]}
LOOK = {"preset": "clean", "layout": "center", "camera": "push", "palette": None, "objects": [{"shape": "sphere", "color": "#ff8800", "finish": "metal", "place": "center", "size": 1, "move": "spin"}]}
class AI(http.server.BaseHTTPRequestHandler):   # an OpenAI-shaped text AI
    def log_message(self, *a): pass
    def do_POST(self):
        q = json.loads(self.rfile.read(int(self.headers["content-length"]))); t = json.dumps(q, ensure_ascii=False); asked.append(t)
        if mode["down"]: self.send_response(500); self.end_headers(); return
        if "Choose how it looks" in t: a = json.dumps(LOOK)
        elif mode["broken"]: mode["broken"] -= 1; a = json.dumps({**EN, "headline": "x" * 90})
        else: a = json.dumps(AR if "all of them in Arabic" in t else EN, ensure_ascii=False)
        b = json.dumps({"choices": [{"message": {"content": a}}]}).encode(); self.send_response(200); self.send_header("content-type", "application/json"); self.end_headers(); self.wfile.write(b)
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 8922), AI); threading.Thread(target=srv.serve_forever, daemon=True).start()
for x in ("public", "node_modules", "lib", "package.json"): os.symlink(f"{ROOT}/{x}", f"{D}/{x}")
env = {k: v for k, v in os.environ.items() if not re.match(r"(FORGE_|LOCAL_LLM|LLM_|FIREBASE_|NVIDIA|ANTHROPIC|GOOGLE_API|GEMMA|SITE_DB)", k)}
env.update(PORT="8921", PUBLIC_BASE_URL="", LOCAL_LLM_URL="http://127.0.0.1:8922/v1", LOCAL_LLM_MODEL="stand-in"); F = os.environ.get("FORGE")
if F: env.update(FORGE_API_URL=F, FORGE_PROXY_SECRET=os.environ["FORGE_PROXY_SECRET"])
site = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=env, stdout=open(D + "/site.log", "w"), stderr=subprocess.STDOUT, start_new_session=True)
P = [D + "/cup.png", D + "/beans.png"]; open(P[0], "wb").write(png(400, 600, (220, 40, 40))); open(P[1], "wb").write(png(400, 600, (40, 60, 220)))
GET = "()=>{const s=__forge.get(),c=s.timeline.comps.find(c=>c.id===s.comp);return{id:s.id,tab:s.tab,w:c.width,h:c.height,n:c.durationFrames,assets:s.timeline.assets,layers:c.layers.map(l=>({id:l.id,type:l.type,text:l.text||'',a:l.inFrame,b:l.outFrame}))}}"
try:
    for _ in range(200):
        try: urllib.request.urlopen(B + "/v1/health", timeout=2); break
        except Exception: time.sleep(.2)
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
        for lang, w, h, mob in (("en", 1440, 900, False), ("ar", 390, 844, True)):
            c = b.new_context(viewport={"width": w, "height": h}, has_touch=mob, is_mobile=mob, locale=lang, accept_downloads=True); g = c.new_page(); errs = []; g.on("pageerror", lambda e: errs.append(str(e)))
            say = (lambda e, a: a if lang == "ar" else e)
            def enter(v):
                g.goto(B + "/"); g.wait_for_function("typeof API!=='undefined'&&API.mode==='server'&&typeof forge392==='function'", timeout=20000); g.evaluate("([l,v])=>{S.user=S.user||{name:'T',method:'email'};S.lang=l;S.langAsked=1;persist();renderAll();go(v)}", [lang, v])
            enter("home"); g.wait_for_selector("#qk361")
            # Home: a fourth kind
            g.click("[data-act=qk361-k][data-v=motion]"); g.wait_for_timeout(300)
            r = g.evaluate("()=>{const q=document.querySelector('.qks361'),b=[...q.children].map(x=>x.getBoundingClientRect());return[b.length,Math.max(...b.map(x=>x.right)),Math.min(...b.map(x=>x.left)),document.querySelector('#main').scrollWidth-document.querySelector('#main').clientWidth,document.querySelector('#qk361').placeholder]}")
            ok(r[0] == 4 and r[1] <= w and r[2] >= 0 and r[3] <= 0, f"{lang}: Home offers Motion beside Video, Image and Character, inside the screen", r)
            if os.environ.get("SHOTS"): g.screenshot(path=f"{os.environ['SHOTS']}/home-{lang}.png")
            words = say("An 8-second launch film for a coffee brand", "فيلم إطلاق لعلامة قهوة مدته 8 ثوان"); g.fill("#qk361", words); g.click("#qkf361 [type=submit]"); g.wait_for_url("**/forge/**", timeout=15000)
            g.wait_for_function("window.__forge&&__forge.get().tab==='motion'&&__forge.get().timeline.comps[0].layers.length>4", timeout=30000); s = g.evaluate(GET); first = s["id"]
            head = (AR if lang == "ar" else EN)["headline"]; ok(any(l["text"] == head for l in s["layers"]) and any(l["text"] == (AR if lang == "ar" else EN)["cta"] for l in s["layers"]), f"{lang}: one tap on Home → a project whose words are layers", s["layers"])
            ok(s["w"] == 1080 and s["h"] == 1920 and not any(a["kind"] == "sequence" for a in s["assets"]) and any(words[:12] in a for a in asked), f"{lang}: the words reached the text AI; no 3D object that nothing here could render", s["assets"])
            g.wait_for_function("__forge.get().savedAt", timeout=5000); n = len(asked); g.reload(); g.wait_for_function("window.__forge&&__forge.get().timeline.comps[0].layers.length>4", timeout=15000); g.wait_for_timeout(800); ok(len(asked) == n and g.evaluate("__forge.get().id") == first, f"{lang}: a reload keeps the project and asks nothing again")
            # nooi Studio: with pictures, the shape and the length
            enter("video"); g.wait_for_selector("#dprompt", timeout=12000); g.evaluate("()=>{S.draft.aspect='1:1';S.draft.dur=10;persist()}"); g.wait_for_selector(".mode262 [data-act=forge392]")
            ok(g.evaluate("()=>document.querySelector('#hf361q,#dprompt').value") == "", f"{lang}: Home's words went once, they aren't left behind in nooi Studio")
            g.evaluate("(l)=>{for(const[n,d,s]of l){const a=Uint8Array.from(atob(d),c=>c.charCodeAt(0));loadSlot(s,new File([a],n,{type:'image/png'}))}}", [["cup.png", base64.b64encode(open(P[0], "rb").read()).decode(), "vRef1"], ["beans.png", base64.b64encode(open(P[1], "rb").read()).decode(), "vRef2"]])
            g.wait_for_function("M.vRef1&&M.vRef2"); g.evaluate("(t)=>{S.draft.refs130=[{s:'vRef1',tag:'cup'},{s:'vRef2',tag:'beans'}];S.draft.prompt=t;persist();renderView()}", say("Coffee in #cup made from #beans", "قهوة في #cup من #beans")); mode["broken"] = 1; g.wait_for_timeout(300)
            if os.environ.get("SHOTS"): g.screenshot(path=f"{os.environ['SHOTS']}/studio-{lang}.png")
            g.evaluate("document.querySelector('.mode262 [data-act=forge392]').click()"); g.wait_for_url("**/forge/**", timeout=15000)
            g.wait_for_function(f"window.__forge&&__forge.get().tab==='motion'&&__forge.get().id!=='{first}'&&__forge.get().timeline.assets.length>1", timeout=30000); s = g.evaluate(GET); im = [l for l in s["layers"] if l["type"] == "image"]
            ok(len(im) == 2 and im[0]["a"] == 0 and im[1]["b"] == s["n"] and s["w"] == s["h"] and s["n"] == 300, f"{lang}: two pictures behind the words, one after another; the square shape and 10 seconds came along", s)
            ok("#cup" not in asked[-1] and "cup" in asked[-1], f"{lang}: the # marks are left out of the brief"); ok(sum("can't be used" in a for a in asked) >= 1 or lang == "ar", f"{lang}: a wrong answer is sent back to be put right")
            g.evaluate("__forge.set({frame:220,playing:false})"); g.wait_for_timeout(1500); px = g.evaluate("()=>{const c=document.querySelector('[data-testid=canvas]'),d=document.createElement('canvas');d.width=d.height=40;const x=d.getContext('2d');x.drawImage(c,0,0,40,40);return[...x.getImageData(2,2,1,1).data]}"); g.evaluate("__forge.set({frame:30})"); g.wait_for_timeout(1500); p0 = g.evaluate("()=>{const c=document.querySelector('[data-testid=canvas]'),d=document.createElement('canvas');d.width=d.height=40;const x=d.getContext('2d');x.drawImage(c,0,0,40,40);return[...x.getImageData(2,2,1,1).data]}")
            ok(p0[0] - p0[2] > 40 and px[2] - px[0] > 40, f"{lang}: the first picture is really drawn", [p0, px])
            if os.environ.get("SHOTS"): g.screenshot(path=f"{os.environ['SHOTS']}/forge-{lang}.png")
            # the earlier project is still there
            g.get_by_test_id("projects").click(); g.wait_for_selector("[data-testid=doc]"); k = g.locator("[data-testid=doc]"); ok(k.count() == 2, f"{lang}: both projects are in the list", k.count()); over = g.evaluate("document.documentElement.scrollWidth-innerWidth"); ok(over <= 0, f"{lang}: nothing is wider than the screen", over); k.nth(1).click(); g.wait_for_function(f"__forge.get().id==='{first}'&&__forge.get().savedAt", timeout=8000); ok(True, f"{lang}: the earlier one opens again as it was")
            # no text AI: said, and the words stay
            mode["down"] = True; enter("home"); g.wait_for_selector("#qk361"); g.click("[data-act=qk361-k][data-v=motion]"); g.fill("#qk361", say("A film about tea", "فيلم عن الشاي")); g.click("#qkf361 [type=submit]"); g.wait_for_url("**/forge/**", timeout=15000); g.wait_for_selector("[data-testid=direct-bad]", timeout=60000)
            ok(g.get_by_test_id("prompt").input_value() == say("A film about tea", "فيلم عن الشاي") and say("your words and pictures are kept", "كلامك وصورك محفوظة") in g.get_by_test_id("direct-bad").inner_text().lower() and g.evaluate("__forge.get().id") == first, f"{lang}: when the text AI fails it is said, the words stay and the open project is untouched", g.get_by_test_id("direct-bad").inner_text()); mode["down"] = False
            if F and lang == "en":
                g.get_by_test_id("projects").click(); g.locator("[data-testid=doc]").nth(1).click(); g.wait_for_timeout(1500); g.evaluate("()=>{const t=structuredClone(__forge.get().timeline),c=t.comps[0];c.durationFrames=20;c.layers=c.layers.filter(l=>l.inFrame<20).map(l=>({...l,outFrame:Math.min(20,l.outFrame)}));__forge.set({timeline:t,frame:0})}"); g.wait_for_function("__forge.get().server&&__forge.get().server.chromium", timeout=15000)
                g.screenshot(path=(os.environ.get("SHOTS") or D) + "/exp.png"); g.get_by_test_id("export").click(); g.locator(".modal select").nth(0).select_option("server"); g.locator(".modal select").nth(1).select_option("0.5"); g.get_by_test_id("go").click(); g.wait_for_selector("[data-testid=made], .modal .err", timeout=170000); e = g.locator(".modal .err"); ok(e.count() == 0, "the motion server makes the video, the client's picture in it", e.inner_text() if e.count() else "")
            ok(not errs, f"{lang}: no page errors", errs); c.close()
        b.close()
finally:
    os.killpg(site.pid, signal.SIGTERM); srv.shutdown()
if bad: print(open(D + "/site.log").read()[-1200:])
print("v392:", "OK" if not bad else f"{len(bad)} FAILED"); sys.exit(1 if bad else 0)
