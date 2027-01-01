"""v420: what is said in a film, written on it: heard, typed or from a file; every word a layer, its look and its words changed afterwards. Hearing is
stood in. Port 8420. Run: python3 tests/v420.py   (SHOTS=dir)"""
import functools, http.server, io, json, os, threading
from playwright.sync_api import sync_playwright
from PIL import Image, ImageChops, ImageStat
PORT = int(os.environ.get("PORT", "8420")); R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); bad = []; ONLY = os.environ.get("ONLY", "")
def ok(c, w, d=""):
    print(("  ok   " if c else "  FAIL ") + w + ("" if c else f"  -> {d}"), flush=True)
    if not c: bad.append(w)
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        try: super().do_GET()
        except (BrokenPipeError, ConnectionResetError): pass
srv = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(H, directory=R + "/public")); threading.Thread(target=srv.serve_forever, daemon=True).start()
MAIN = "(()=>{const s=__forge.get();return s.timeline.comps.find(c=>c.id===s.timeline.main)})()"
COMP = "(()=>{const s=__forge.get();return s.timeline.comps.find(c=>c.id===s.comp)})()"
want = lambda k: not ONLY or ONLY == k
def page(br, lang, size):
    touch = size[0] < 500; g = br.new_context(viewport={"width": size[0], "height": size[1]}, has_touch=touch, is_mobile=touch).new_page(); g.errs = []; g.on("pageerror", lambda e: g.errs.append(str(e)))
    g.T = f"{lang}{size[0]}"; g.shot = lambda s: os.environ.get("SHOTS") and g.screenshot(path=f"{os.environ['SHOTS']}/v420-{g.T}-{s}.png"); return g
def pic(g): return Image.open(io.BytesIO(g.locator(".frame canvas").first.screenshot())).convert("RGB").resize((160, 160))
def far(a, b): return sum(ImageStat.Stat(ImageChops.difference(a, b)).mean)
def at(g, f): g.evaluate("f=>__forge.set({frame:f,playing:false})", f); g.wait_for_timeout(260); return pic(g)
def fits(g): return g.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
import math, struct, wave
def talk():   # two stretches of somebody speaking, a silence between
    b = io.BytesIO(); w = wave.open(b, "wb"); w.setnchannels(1); w.setsampwidth(2); w.setframerate(16000); w.writeframes(b"".join(struct.pack("<h", int((9000 if (0.5 < i / 16000 < 2 or 3 < i / 16000 < 5) else 0) * math.sin(i * 0.09) * (0.6 + 0.4 * math.sin(i / 900)))) for i in range(16000 * 6))); w.close(); return b.getvalue()
SAID = {"ar": "نصنع أفلاماً كل يوم. وكل كلمة يمكن تعديلها", "en": "We make films every day. And every word can change"}
with sync_playwright() as p:
    br = p.chromium.launch(args=["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    for lang, w, h, touch in (("ar", 1054, 761, 0), ("en", 1440, 940, 0), ("ar", 390, 844, 1)):
        g = br.new_context(viewport={"width": w, "height": h}, has_touch=bool(touch)).new_page(); g.errs = []; g.on("pageerror", lambda e: g.errs.append(str(e))); g.T = T = f"{lang}{w}"; g.shot = lambda s: os.environ.get("SHOTS") and g.screenshot(path=f"{os.environ['SHOTS']}/v420-{g.T}-{s}.png"); tid = g.get_by_test_id; W_ = SAID[lang].split(); got = {"up": 0, "ask": []}
        g.route("**/v1/captions169?**", lambda r: r.fulfill(json={"ready": True, "cost": 0, "perMin": 0, "maxMin": 15})); g.route("**/v1/uploads", lambda r: (got.update(up=len(r.request.post_data_buffer)), r.fulfill(json={"url": "/media/said.wav"}))); g.route("**/v1/captions169", lambda r: (got["ask"].append(r.request.post_data_json), r.fulfill(json={"words": [{"w": x, "s": round(0.5 + i * 0.4, 2), "e": round(0.85 + i * 0.4, 2)} for i, x in enumerate(W_)], "lines": [], "lang": lang})))
        g.goto(f"http://127.0.0.1:{PORT}/forge/index.html?lang={lang}&edit&shell=2", wait_until="load"); g.wait_for_function("window.__forge"); g.evaluate("__forge.editTimeline(t=>{const c=t.comps[0];c.durationFrames=240;c.layers=[];t.audio=[]});__forge.addLayer({type:'solid',color:'#35506e'})"); g.get_by_test_id("file").set_input_files({"name": "voice.wav", "mimeType": "audio/wav", "buffer": talk()}); g.wait_for_function("__forge.get().timeline.audio.length>0", timeout=20000); g.evaluate("__forge.editTimeline(t=>{t.audio[0].startFrame=30});__forge.set({picked:null,sound:null})")
        tid("say-words").fill("أضف ترجمة" if lang == "ar" else "add captions"); tid("say-go").click(); tid("cap-go").wait_for(); g.wait_for_function("!document.querySelector('[data-testid=cap-go]').disabled"); ok("free" in tid("cap-go").inner_text() or "مجان" in tid("cap-go").inner_text(), T + ": asked for in words, the window opens and says its price"); ok(fits(g), T + ": it fits"); tid("cap-box").click(); g.shot("ask"); tid("cap-go").click(); g.wait_for_function(MAIN + ".layers.some(l=>l.block?.scene==='captions')", timeout=30000)
        ok(got["up"] > 100000 and got["ask"][0]["url"] == "/media/said.wav", T + ": only the sound is sent", got); a = g.evaluate(MAIN + ".layers.find(l=>l.block).block.ask"); ok([q["w"] for q in a["words"]] == W_ and abs(a["words"][0]["s"] - 1.5) < 0.01, T + ": every word is there, moved with the sound (it starts at 1 s)", a["words"][:2]); texts = "__forge.get().timeline.comps.flatMap(c=>c.layers).filter(l=>l.type==='text').map(l=>l.text)"; ok(g.evaluate(texts) == W_, T + ": each a layer drawn by code")
        if touch: tid("sheet-set").click()
        tid("cap-words").wait_for(); before = at(g, 60); tid("cap-pop").click(); g.wait_for_timeout(300); ok(far(before, at(g, 60)) > 0.15, T + ": another look is another picture", far(before, at(g, 60))); li = tid("cap-line-0"); li.fill("كلام جديد هنا" if lang == "ar" else "Something new here"); li.press("Enter"); g.wait_for_timeout(300); ok(("جديد" if lang == "ar" else "new") in g.evaluate(texts) and W_[-1] in g.evaluate(texts), T + ": a line is rewritten, the others stay", g.evaluate(texts)); g.shot("words"); ok(fits(g), T + ": the panel fits"); n = len(g.evaluate(MAIN + ".layers")); g.evaluate("__forge.undo()"); ok(W_[0] in g.evaluate(texts), T + ": one step back")
        # typed words are laid on the stretches in which somebody speaks; a file keeps its own times
        g.evaluate("__forge.set({picked:null})"); tid("say-words").fill("captions" if lang == "en" else "أضف الترجمة"); tid("say-go").click(); tid("cap-text").fill("one two three four five six"); tid("cap-typed").click(); g.wait_for_function(MAIN + ".layers.find(l=>l.block)?.block.ask.words.length===6", timeout=20000); q = g.evaluate(MAIN + ".layers.filter(l=>l.block)"); S = [x["s"] for x in q[0]["block"]["ask"]["words"]]; ok(len(q) == 1 and S[0] > 1.2 and not any(3.3 < s < 3.8 for s in S), T + ": typed words lie where somebody speaks, in place of the old ones", S); ok(len(got["ask"]) == 1, T + ": nothing more was sent"); g.evaluate("__forge.set({picked:null})"); tid("say-words").fill("captions" if lang == "en" else "أضف الترجمة"); tid("say-go").click(); tid("cap-text").fill("1\n00:00:02,000 --> 00:00:03,000\nHello there"); tid("cap-typed").click(); g.wait_for_function(MAIN + ".layers.find(l=>l.block)?.block.ask.words.length===2"); ok(g.evaluate(MAIN + ".layers.find(l=>l.block).block.ask.words[0].s") == 2, T + ": a subtitle file keeps its times"); g.wait_for_timeout(500); g.reload(wait_until="load"); g.wait_for_function("window.__forge"); ok(g.evaluate(texts) == ["Hello", "there"], T + ": and all is there after a reload"); ok(not g.errs, T + ": no errors", g.errs); g.context.close()
    br.close()
print(f"v420: {'ALL OK' if not bad else str(len(bad)) + ' failed: ' + str(bad)}"); raise SystemExit(bool(bad))
