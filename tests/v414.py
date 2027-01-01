"""v414: what the QA report of v413 found, in the motion studio (/forge): another logo is really seen, colours come back when an identity is
taken off, the film stops where its words are, the price of a server export is known first, what can be drawn is said while writing.
The text AI is stood in. Port 8414. Run: python3 tests/v414.py   (ONLY=ar|en, SHOTS=dir)"""
import base64, functools, http.server, io, json, os, threading
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw
PORT = int(os.environ.get("PORT", "8414")); R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); bad = []; ONLY = os.environ.get("ONLY", "")
def ok(c, w, d=""):
    print(("  ok   " if c else "  FAIL ") + w + ("" if c else f"  -> {d}"), flush=True)
    if not c: bad.append(w)
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(H, directory=R + "/public")); threading.Thread(target=srv.serve_forever, daemon=True).start()
WORDS = {"ar": {"shot": "فنجان قهوة على طاولة", "headline": "صباحك يبدأ هنا", "subline": "تصل خلال دقائق", "cta": "زرنا اليوم", "beats": [{"shot": "سيارة حمراء تسير في المدينة ليلاً", "title": "نوصلها إليك", "note": "", "seconds": 2.4}, {"shot": "أصدقاء يحتفلون", "title": "وتجمع الأصدقاء", "note": "", "seconds": 2.4}]},
         "en": {"shot": "a cup of coffee on a table", "headline": "Your morning starts here", "subline": "At your door in minutes", "cta": "Visit us today", "beats": [{"shot": "a red car drives through the city at night", "title": "We bring it to you", "note": "", "seconds": 2.4}, {"shot": "friends celebrate", "title": "Made for friends", "note": "", "seconds": 2.4}]}}
LOOK = {"preset": "luxury", "layout": "center", "camera": "push", "palette": None, "objects": [], "scenes": []}
def logo(c):
    im = Image.new("RGB", (600, 260), "#ffffff"); d = ImageDraw.Draw(im); d.rectangle((30, 40, 570, 220), fill=c); b = io.BytesIO(); im.save(b, "PNG"); return b.getvalue()
MAIN = "(()=>{const s=__forge.get();return s.timeline.comps.find(c=>c.id===s.timeline.main)})()"
def pic(url): return Image.open(io.BytesIO(base64.b64decode(url.split(",")[1]))).convert("RGB")
def share(im, want):
    px = list(im.getdata()); return sum(1 for q in px if all(abs(q[i] - want[i]) < 45 for i in range(3))) / len(px)
RED, BLUE = (216, 40, 40), (30, 70, 216)
with sync_playwright() as p:
    br = p.chromium.launch(args=["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    for lang, size in (("ar", (1054, 761)), ("en", (390, 844))):
        T = f"{lang}{size[0]}"
        if ONLY and ONLY != lang: continue
        ar = lang == "ar"; touch = size[0] < 500; g = br.new_context(viewport={"width": size[0], "height": size[1]}, has_touch=touch, is_mobile=touch).new_page(); errs = []; quotes = []; g.on("pageerror", lambda e: errs.append(str(e)))
        shot = lambda n: os.environ.get("SHOTS") and g.screenshot(path=f"{os.environ['SHOTS']}/v414-{T}-{n}.png")
        g.route("**/v1/llm/json", lambda r: r.fulfill(json=LOOK if "Choose how it looks" in r.request.post_data_json["prompt"] else WORDS[lang]))
        def quote(r): quotes.append(r.request.post_data_json); r.fulfill(json={"credits": 7.2, "balance": 1000 if r.request.post_data_json["output"]["scale"] < 2 else 3})
        g.route("**/v1/jobs/quote", quote); g.route("**/v1/config", lambda r: r.fulfill(json={"llm": {"on": True}}))  # (a site with a text AI and no sign-in)
        g.goto(f"http://127.0.0.1:{PORT}/forge/index.html?lang={lang}"); g.get_by_test_id("home-prompt").wait_for()
        # ---- another mark in place of the first: seen at once
        g.get_by_test_id("brand").click(); g.get_by_test_id("brand-dialog").wait_for(); put = lambda c: (g.get_by_test_id("brand-file").set_input_files({"name": "a.png", "mimeType": "image/png", "buffer": logo(c)}))
        put("#d82828"); g.wait_for_function("document.querySelectorAll('.bpics img').length===2", timeout=40000); first = g.evaluate("document.querySelectorAll('.bpics img')[1].src"); ok(share(pic(first), RED) > 0.03, T + ": the first mark is on its card", share(pic(first), RED))
        put("#1e46d8"); g.wait_for_function("(was)=>{const i=document.querySelectorAll('.bpics img');return i.length===2&&i[1].src!==was}", arg=first, timeout=40000); g.wait_for_timeout(700); two = pic(g.evaluate("document.querySelectorAll('.bpics img')[1].src")); ok(share(two, BLUE) > 0.03 and share(two, RED) < 0.005, T + ": another mark takes its place, nothing of the first is left", [share(two, BLUE), share(two, RED)]); shot("brand"); g.keyboard.press("Escape")
        # ---- the film: no promise of its own, and it stops where the words are
        g.get_by_test_id("home-prompt").fill("إعلان لمقهى جديد" if ar else "An ad for a new café"); g.get_by_test_id("home-make").click(); g.wait_for_function("__forge.get().made&&__forge.get().tab==='motion'&&__forge.get().brief===null", timeout=100000); c = g.evaluate(MAIN)
        texts = " ".join(l.get("text", "") for l in c["layers"]); ok("دقائق" not in texts and "minutes" not in texts, T + ": it doesn't promise what the brief doesn't", texts); f = g.evaluate("__forge.get().frame"); l0 = next((l for l in c["layers"] if l["type"] == "text"), None); ok(f > 15 and (f >= l0["inFrame"] or f < 100), T + ": it stops where something is seen", f); g.wait_for_timeout(1500); shot("film")
        # ---- the panel has a place of its own beside the picture
        g.evaluate("__forge.set({panel:false})") if not touch else None; g.get_by_test_id("add-remake").click(); g.get_by_test_id("remake").wait_for(); a, z = g.get_by_test_id("remake").bounding_box(), g.locator(".frame").bounding_box(); over = min(a["x"] + a["width"], z["x"] + z["width"]) - max(a["x"], z["x"]) > 2 and min(a["y"] + a["height"], z["y"] + z["height"]) - max(a["y"], z["y"]) > 2; ok(not over, T + ": redoing a scene doesn't hide the picture", [a, z])
        # ---- what will be drawn is said while it is written
        g.get_by_test_id("part-1").click(); g.get_by_test_id("remake-shot").fill("شاحنة حمراء أمام زرافة" if ar else "a red truck and a giraffe"); t = g.get_by_test_id("told").inner_text(); ok(("شاحنة" in t and "زرافة" in t) if ar else ("van" in t and "giraffe" in t), T + ": what can be drawn, and what can't", t); shot("told"); g.get_by_test_id("remake-close").click()
        # ---- the identity goes on, and comes off: the colours are the project's own again
        g.wait_for_timeout(400); g.get_by_test_id("add-brand").click(); g.get_by_test_id("brand-off").click(); g.wait_for_function(f"!{MAIN}.layers.some(l=>l.id.startsWith('brand_'))", timeout=30000); own = g.evaluate(MAIN); ok(own["background"] != "#ffffff", T + ": a film made in an identity gets the look's own colours without it", own["background"])
        if not g.get_by_test_id("brand-dialog").is_visible(): g.get_by_test_id("add-brand").click()
        g.get_by_test_id("brand-put").click(); g.wait_for_function(f"{MAIN}.layers.some(l=>l.id==='brand_mark')", timeout=30000); ok(g.evaluate(MAIN)["background"] == "#ffffff", T + ": put on again, its colours are there")
        if not g.get_by_test_id("brand-dialog").is_visible(): g.get_by_test_id("add-brand").click()
        g.get_by_test_id("brand-off").click(); g.wait_for_function(f"!{MAIN}.layers.some(l=>l.id.startsWith('brand_'))", timeout=30000); back = g.evaluate(MAIN); strip = lambda q: [{k: v for k, v in l.items()} for l in q["layers"]]; ok(json.dumps(strip(back), sort_keys=True) == json.dumps(strip(own), sort_keys=True) and back["background"] == own["background"], T + ": and off once more, everything is as it was")
        if g.get_by_test_id("brand-dialog").is_visible(): g.keyboard.press("Escape")
        # ---- a server export: its price first
        g.evaluate("__forge.set({server:{ok:true,chromium:true,ffmpeg:true,ai:{}}})"); g.get_by_test_id("export").click(); g.locator(".modal select").first.select_option("server"); g.wait_for_function("document.querySelector('[data-testid=cost]')?.innerText.includes('7.2')", timeout=15000); said = g.get_by_test_id("cost").inner_text(); ok("1000" in said and not g.get_by_test_id("go").is_disabled(), T + ": what a server export takes is known before it starts", said); shot("cost")
        g.locator(".modal select").nth(1).select_option("2"); g.wait_for_function("document.querySelector('[data-testid=cost]')?.classList.contains('warn')", timeout=15000); ok(g.get_by_test_id("go").is_disabled(), T + ": not enough: it can't be started"); g.keyboard.press("Escape")
        # ---- a phone: the first row holds its buttons, and they are large enough
        if touch: q = g.evaluate("(()=>{const r=e=>document.querySelector(e).getBoundingClientRect();return [r('[data-testid=export]').top,r('[data-testid=home]').top,r('[data-testid=export]').height]})()"); ok(abs(q[0] - q[1]) < 14 and q[2] >= 38, T + ": Export stands in the first row", q)
        ok(g.evaluate("document.documentElement.scrollWidth-innerWidth") <= 0, T + ": fits the screen"); ok(not errs, T + ": no page errors", errs[:3])
    br.close()
print(("ALL OK" if not bad else f"FAILED {len(bad)}: " + "; ".join(bad))); raise SystemExit(1 if bad else 0)
