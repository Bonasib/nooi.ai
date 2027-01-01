"""v415: what the QA report of v414 found in the motion studio (/forge): another quality keeps the preview alive, the quality left to the studio
settles, the first page is seen and written in before the studio has arrived, a refused key costs the writer no try, a drag on the ruler marks
nothing, an export counts its blur by what moves. The text AI is stood in. Port 8415. Run: python3 tests/v415.py   (ONLY=ar|en, SHOTS=dir)"""
import base64, functools, http.server, io, json, os, threading, time
from playwright.sync_api import sync_playwright
from PIL import Image
PORT = int(os.environ.get("PORT", "8415")); R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); bad = []; ONLY = os.environ.get("ONLY", ""); HOLD = {"js": 0}
def ok(c, w, d=""):
    print(("  ok   " if c else "  FAIL ") + w + ("" if c else f"  -> {d}"), flush=True)
    if not c: bad.append(w)
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        if ".js" in self.path and HOLD["js"]: time.sleep(HOLD["js"])
        try: super().do_GET()
        except (BrokenPipeError, ConnectionResetError): pass
srv = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(H, directory=R + "/public")); threading.Thread(target=srv.serve_forever, daemon=True).start()
W = {"ar": {"headline": "زهور تصل إليك", "subline": "", "cta": "اطلب الآن", "beats": [{"shot": "", "title": "اختر باقتك", "note": "", "seconds": 2.4}, {"shot": "دراجة نارية في المدينة", "title": "ونوصلها إليك", "note": "", "seconds": 2.4}]}, "en": {"headline": "Flowers at your door", "subline": "", "cta": "Order now", "beats": [{"shot": "", "title": "Pick a bouquet", "note": "", "seconds": 2.4}, {"shot": "a scooter in the city", "title": "We bring it", "note": "", "seconds": 2.4}]}}
LOOK = {"preset": "soft-pastel", "layout": "center", "camera": "push", "palette": None, "objects": [], "scenes": [{"scene": "ring", "lines": [2], "title": "Bloom & Co.", "words": [], "numbers": []}]}
MAIN = "(()=>{const s=__forge.get();return s.timeline.comps.find(c=>c.id===s.timeline.main)})()"
with sync_playwright() as p:
    br = p.chromium.launch(args=["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    for lang, size in (("ar", (1054, 761)), ("en", (390, 844))):
        T = f"{lang}{size[0]}"
        if ONLY and ONLY != lang: continue
        ar = lang == "ar"; touch = size[0] < 500; g = br.new_context(viewport={"width": size[0], "height": size[1]}, has_touch=touch, is_mobile=touch).new_page(); errs = []; n = [0]; g.on("pageerror", lambda e: errs.append(str(e)))
        shot = lambda s: os.environ.get("SHOTS") and g.screenshot(path=f"{os.environ['SHOTS']}/v415-{T}-{s}.png")
        def ai(r):   # every other question meets a refused key, as it was on the live site
            n[0] += 1
            if n[0] % 2 == 0: r.fulfill(status=500, json={"error": "LLM (anthropic) 401: Invalid bearer token"}); return
            r.fulfill(json=LOOK if "Choose how it looks" in r.request.post_data_json["prompt"] else W[lang])
        g.route("**/v1/llm/json", ai); g.route("**/v1/config", lambda r: r.fulfill(json={"llm": {"on": True}}))
        # ---- the first page before the studio has arrived
        HOLD["js"] = 2.5; t0 = time.time(); g.goto(f"http://127.0.0.1:{PORT}/forge/index.html?lang={lang}", wait_until="commit"); say = g.locator("#boot-say"); say.wait_for(timeout=5000); first = time.time() - t0; ok(first < 2, T + ": the first page is there before the studio", first)
        ok(g.evaluate("document.documentElement.dir") == ("rtl" if ar else "ltr") and ("اكتب" in say.get_attribute("placeholder")) == ar, T + ": in the visitor's language"); shot("boot"); text = "إعلان لمتجر زهور صغير" if ar else "An ad for a small flower shop"; say.fill(text); say.focus()
        box = g.get_by_test_id("home-prompt"); box.wait_for(timeout=40000); HOLD["js"] = 0; ok(box.input_value() == text and g.evaluate("document.activeElement?.dataset.testid") == "home-prompt" and g.locator("#boot").count() == 0, T + ": what was written goes on in the studio", box.input_value())
        ok(not g.evaluate("performance.getEntriesByType('resource').some(r=>/three-/.test(r.name))"), T + ": the 3D library isn't fetched for the first page")
        # ---- a refused key on the way: the film is made, and what was named is seen
        g.get_by_test_id("home-make").click(); g.wait_for_function("__forge.get().made&&__forge.get().tab==='motion'&&__forge.get().brief===null", timeout=100000); c = g.evaluate(MAIN); ids = [l["id"] for l in c["layers"]]; whole = g.evaluate("JSON.stringify(__forge.get().timeline)")
        ok("shot_0" in ids and "Bloom & Co" not in whole, T + ": flowers from the first line, no made-up name", ids); ok(g.evaluate("__forge.get().timeline.motionBlur.adaptive") is True, T + ": its blur is counted by what moves")
        # ---- every quality draws
        lit = lambda: len(set(Image.open(io.BytesIO(g.locator(".frame canvas").first.screenshot())).convert("RGB").resize((40, 40)).getdata())); width = lambda: g.evaluate("document.querySelector('.frame canvas').width"); q = g.locator(".preview .bar select").first; seen = {}
        for v in ("1", "0.5", "0.25", "auto"):
            q.select_option(v); g.wait_for_timeout(900); seen[v] = [width(), lit()]
        ok(all(x[1] > 20 for x in seen.values()) and seen["1"][0] == 2 * seen["0.5"][0] == 4 * seen["0.25"][0], T + ": every quality draws, at its own size", seen); ok(g.locator(".stage").inner_text().find("16-bit") < 0, T + ": and no message of an engine that is gone"); shot("quality")
        # ---- it plays: the size settles
        g.evaluate("(()=>{window.__w=[];const c=document.querySelector('.frame canvas');__forge.set({frame:0});const o=new MutationObserver(()=>{if(__w.at(-1)!==c.width)__w.push(c.width)});o.observe(c,{attributes:true});__forge.set({playing:true})})()"); g.wait_for_timeout(9000); g.evaluate("__forge.set({playing:false})"); ok(g.evaluate("__w.length") <= 6, T + ": while it plays the size changes a few times at most", g.evaluate("__w")); g.wait_for_timeout(700); ok(width() == seen["auto"][0], T + ": at rest it is drawn finely again", [width(), seen["auto"][0]])
        # ---- a drag on the ruler
        if not touch:
            b = g.locator(".ruler .lane").bounding_box(); g.mouse.move(b["x"] + 60, b["y"] + 10); g.mouse.down(); g.mouse.move(b["x"] + 400, b["y"] + 14, steps=6); g.mouse.up(); ok(g.evaluate("String(getSelection())") == "" and g.evaluate("__forge.get().frame") > 30, T + ": the ruler moves the time and marks no numbers", g.evaluate("String(getSelection())"))
        # ---- the 3D tab brings its library when it is opened
        if not touch: g.get_by_test_id("tab-scene").click(); g.wait_for_function("performance.getEntriesByType('resource').some(r=>/three-/.test(r.name))", timeout=20000); g.wait_for_selector("canvas", timeout=20000); ok(True, T + ": the 3D tab opens"); g.get_by_test_id("tab-motion").click()
        ok(g.evaluate("document.documentElement.scrollWidth-innerWidth") <= 0, T + ": fits the screen"); ok(not errs, T + ": no page errors", errs[:3])
    br.close()
print(("ALL OK" if not bad else f"FAILED {len(bad)}: " + "; ".join(bad))); raise SystemExit(1 if bad else 0)
