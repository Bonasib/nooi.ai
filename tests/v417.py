"""v417: the motion studio (/forge) — a film told on paper from the box, its scenes in the ready-scenes dialog, and the film looked over
before it goes out. The text AI is stood in. Port 8417. Run: python3 tests/v417.py   (ONLY=ar1054|en1440|ar390, SHOTS=dir)"""
import functools, http.server, os, threading
from playwright.sync_api import sync_playwright
PORT = int(os.environ.get("PORT", "8417")); R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); bad = []; ONLY = os.environ.get("ONLY", "")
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
AR = {"shot": "فنجان قهوة", "headline": "لماذا ارتفع سعر القهوة؟", "subline": "", "cta": "", "beats": [{"shot": "سفينة في البحر", "title": "من إثيوبيا إلى السعودية", "note": "", "seconds": 2.6}, {"shot": "كوب قهوة", "title": "سعر الكوب", "note": "", "seconds": 2.6}]}
EN = {"shot": "a cup of coffee", "headline": "Why does coffee cost more?", "subline": "", "cta": "", "beats": [{"shot": "a ship at sea", "title": "From Ethiopia to Saudi Arabia", "note": "", "seconds": 2.6}, {"shot": "a cup of coffee", "title": "The price of a cup", "note": "", "seconds": 2.6}]}
with sync_playwright() as p:
    br = p.chromium.launch(args=["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    for lang, size in (("ar", (1054, 780)), ("en", (1440, 900)), ("ar", (390, 844))):
        T = f"{lang}{size[0]}"
        if ONLY and ONLY != T: continue
        touch = size[0] < 500; g = br.new_context(viewport={"width": size[0], "height": size[1]}, has_touch=touch, is_mobile=touch).new_page(); errs = []; asked = []; g.on("pageerror", lambda e: errs.append(str(e)))
        shot = lambda n: os.environ.get("SHOTS") and g.screenshot(path=f"{os.environ['SHOTS']}/v417-{T}-{n}.png"); fits = lambda w: ok(g.evaluate("document.documentElement.scrollWidth<=innerWidth+1"), f"{T}: {w} fits the screen")
        words = AR if lang == "ar" else EN; line = {"scene": "xline", "lines": [2], "title": words["beats"][1]["title"], "words": [], "numbers": [{"value": v, "label": "", "prefix": "", "suffix": ""} for v in (2, 2.6, 3.1, 5.4)]}
        def ai(r):
            q = r.request.post_data_json["prompt"]; asked.append(q); r.fulfill(json={"preset": "clean", "layout": "center", "camera": "push", "palette": None, "objects": [], "scenes": [line]} if "Choose how it looks" in q else words)
        g.route("**/v1/llm/json", ai); g.add_init_script("setInterval(()=>{const f=window.__forge;if(f&&!f.get().siteText)f.set({siteText:true})},150)")
        # ---- a tap on the kind fills the box; the whole film is paper
        g.goto(f"http://127.0.0.1:{PORT}/forge/index.html?lang={lang}"); g.get_by_test_id("kind-explain").click(); ok(("شرح" if lang == "ar" else "explainer") in g.get_by_test_id("home-prompt").input_value(), T + ": the kind fills the box"); g.get_by_test_id("home-make").click(); g.wait_for_function("__forge.get().made&&__forge.get().timeline.audio.length>1", timeout=90000)
        ids = [l["id"] for l in g.evaluate(MAIN)["layers"]]; S = g.evaluate("__forge.get().made.plan.look.scenes.map(s=>[s.scene,s.lines[0]])"); ok(S == [["xwhy", 0], ["xmap", 1], ["xline", 2]], T + ": a question, a real map and a chart, each on its line", S); ok(not any(i.startswith(("beat_", "headline", "shot_")) for i in ids), T + ": no line falls back to another look", ids)
        ok("The whole film is made of these" in asked[-1] and "xmap" in asked[-1] and "phone3d" not in asked[-1], T + ": the text AI is offered paper and nothing else")
        for f, n in ((60, "why"), (150, "map"), (300, "chart")): g.evaluate("f=>__forge.set({frame:f,playing:false})", f); g.wait_for_timeout(1300); shot(n)
        # ---- looked over
        g.get_by_test_id("add-check").click(); g.get_by_test_id("checkup").wait_for(); st = lambda: {k: v for k, v in g.evaluate("[...document.querySelectorAll('[data-testid^=ck-][data-ok]')].map(x=>[x.dataset.testid.slice(3),x.dataset.ok==='true'])")}; a = st(); ok(len(a) == 8 and a["hook"] and a["sound"] and a["still"] and a["end"], T + ": the film is looked over", a); fits("the check"); shot("check")
        g.evaluate("__forge.editTimeline(t=>{t.audio=[];const c=t.comps.find(c=>c.id===t.main);c.layers=[{id:'late',type:'text',text:'One two three four five six seven eight nine ten',inFrame:120,outFrame:140}]})"); g.wait_for_timeout(300); a = st(); ok(not (a["hook"] or a["read"] or a["sound"] or a["end"]), T + ": a late, hurried, silent one is told so", a); g.get_by_test_id("ck-go-read").click(); ok(g.evaluate("__forge.get().frame") == 120, T + ": one tap goes to the place"); g.get_by_test_id("ck-go-sound").click(); ok(g.get_by_test_id("auto-sounds").is_visible(), T + ": and another to the sounds"); g.keyboard.press("Escape")
        # ---- the scenes by hand
        g.get_by_test_id("add-block").click(); g.get_by_test_id("blocks-paper").click(); n = g.locator("[data-testid=blocks]>button").count(); ok(n == 25 and g.locator("[data-testid=blocks] img").count() == 25, T + ": the paper scenes stand together, each with its picture", n); g.wait_for_timeout(400); fits("the dialog"); shot("blocks"); g.get_by_test_id("blocks-snap").click(); n = g.locator("[data-testid=blocks] img").count(); ok(n == 13, T + ": and the snap ads", n); shot("snap"); g.get_by_test_id("blocks-paper").click(); g.get_by_test_id("block-xthread").click(); g.wait_for_function("__forge.get().timeline.comps.some(c=>c.layers.some(l=>l.name==='Thread'))", timeout=40000); ok(True, T + ": one goes in"); ok(not errs, T + ": no errors", errs); g.close()
    br.close()
print(f"v417: {'ALL OK' if not bad else str(len(bad)) + ' failed: ' + str(bad)}"); raise SystemExit(bool(bad))
