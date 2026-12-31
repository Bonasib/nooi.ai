"""v413: a shot drawn from its description, the client's own identity, and one scene made again, in the motion studio (/forge).
The text AI is stood in. Port 8413. Run: python3 tests/v413.py   (ONLY=ar1054|en1440|ar390, SHOTS=dir)"""
import functools, http.server, io, json, os, threading
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw
PORT = int(os.environ.get("PORT", "8413")); R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); bad = []; ONLY = os.environ.get("ONLY", "")
def ok(c, w, d=""):
    print(("  ok   " if c else "  FAIL ") + w + ("" if c else f"  -> {d}"), flush=True)
    if not c: bad.append(w)
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(H, directory=R + "/public")); threading.Thread(target=srv.serve_forever, daemon=True).start()
AR = {"shot": "فنجان قهوة يتصاعد منه البخار على طاولة", "headline": "صباحك يبدأ هنا", "subline": "قهوة مختصة", "cta": "زرنا اليوم", "beats": [{"shot": "سيارة حمراء تسير في المدينة ليلاً", "title": "نوصلها إليك", "note": "", "seconds": 2.4}, {"shot": "أصدقاء يحتفلون", "title": "وتجمع الأصدقاء", "note": "", "seconds": 2.4}]}
EN = {"shot": "a steaming cup of coffee on a table", "headline": "Your morning starts here", "subline": "Speciality coffee", "cta": "Visit us today", "beats": [{"shot": "a red car drives through the city at night", "title": "We bring it to you", "note": "", "seconds": 2.4}, {"shot": "friends celebrate", "title": "Made for friends", "note": "", "seconds": 2.4}]}
LOOK = {"preset": "luxury", "layout": "center", "camera": "push", "palette": None, "objects": [], "scenes": []}
PART = {"ar": {"shot": "صاروخ ينطلق إلى الفضاء", "title": "أسرع مما تظن", "note": "", "scene": None}, "en": {"shot": "a rocket launches into space", "title": "Faster than you think", "note": "", "scene": None}}
im = Image.new("RGB", (600, 260), "#ffffff"); d = ImageDraw.Draw(im); d.ellipse((40, 40, 220, 220), fill="#d8432e"); d.rectangle((260, 90, 560, 170), fill="#3a1c12"); b = io.BytesIO(); im.save(b, "PNG"); LOGO = b.getvalue()
MAIN = "(()=>{const s=__forge.get();return s.timeline.comps.find(c=>c.id===s.timeline.main)})()"
with sync_playwright() as p:
    br = p.chromium.launch(args=["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    for lang, size in (("ar", (1054, 780)), ("en", (1440, 900)), ("ar", (390, 844))):
        T = f"{lang}{size[0]}"
        if ONLY and ONLY != T: continue
        touch = size[0] < 500; g = br.new_context(viewport={"width": size[0], "height": size[1]}, device_scale_factor=2 if size[0] < 1440 else 1, has_touch=touch, is_mobile=touch).new_page(); errs = []; asked = []; g.on("pageerror", lambda e: errs.append(str(e)))
        shot = lambda n: os.environ.get("SHOTS") and g.screenshot(path=f"{os.environ['SHOTS']}/{T}-{n}.png")
        fits = lambda w: ok(g.evaluate("document.documentElement.scrollWidth-innerWidth") <= 0, f"{T}: {w} fits the screen", g.evaluate("document.documentElement.scrollWidth-innerWidth"))
        words = AR if lang == "ar" else EN
        def ai(r):
            q = r.request.post_data_json["prompt"]; asked.append(q)
            r.fulfill(json=PART[lang] if "is made again" in q else LOOK if "Choose how it looks" in q else words)
        g.route("**/v1/llm/json", ai); g.add_init_script("setInterval(()=>{const f=window.__forge;if(f&&!f.get().siteText)f.set({siteText:true})},150)")  # (signed in, as far as the page knows)
        g.goto(f"http://127.0.0.1:{PORT}/forge/index.html?lang={lang}"); g.get_by_test_id("home-prompt").wait_for()
        # ---- the client's identity, from the mark alone
        g.get_by_test_id("brand").click(); g.get_by_test_id("brand-dialog").wait_for(); g.get_by_test_id("brand-file").set_input_files({"name": "Lira.png", "mimeType": "image/png", "buffer": LOGO}); g.wait_for_function("__forge.get().brands.length===1&&__forge.get().brands[0].logo", timeout=20000)
        B = g.evaluate("__forge.get().brands[0]"); ok(B["colors"][2] == "#d8432e" and B["colors"][0] == "#ffffff", T + ": the colours are read from the mark", B["colors"]); ok(B["logo"]["w"] < 960 * 0.95 and B["name"] == "Lira", T + ": its white ground and empty edge are gone", B["logo"])
        g.get_by_test_id("brand-line").fill("lira.example"); g.wait_for_function("document.querySelectorAll('.bpics img').length===2", timeout=40000); fits("the brand"); shot("brand"); g.keyboard.press("Escape")
        ok("Lira" in g.get_by_test_id("brand").inner_text(), T + ": the box says whose film it will be")
        # ---- a film from words: every line's shot is drawn, in their colours, their card at the end
        g.get_by_test_id("home-prompt").fill("إعلان لمقهى جديد" if lang == "ar" else "An ad for a new café"); g.get_by_test_id("home-make").click()
        g.wait_for_function("__forge.get().made&&__forge.get().timeline.audio.length>1", timeout=90000); c = g.evaluate(MAIN); ids = [l["id"] for l in c["layers"]]
        ok(all((f"shot_{i}" in ids and ids.index(f"shot_{i}") < ids.index("beat_%d" % i if i else "headline")) or f"scene_{i}" in ids for i in range(3)) and "shot_1" in ids, T + ": every line has its drawing under its words", ids)
        ok(c["background"] == "#ffffff" and "brand_mark" in ids and "brand_end" in ids and c["durationFrames"] == 360, T + ": their colours, mark and card, in the length that was asked", [c["background"], c["durationFrames"], ids]); ok("DRAWN from what it names" in asked[0], T + ": the text AI is told what can be drawn")
        g.evaluate("__forge.set({frame:60})"); g.wait_for_timeout(1500); shot("film"); g.evaluate("__forge.set({frame:350})"); g.wait_for_timeout(1200); shot("card")
        # ---- one scene made again; what was changed elsewhere stays
        g.evaluate("(()=>{const m=__forge.get().timeline.main;__forge.editTimeline(t=>{t.comps.find(c=>c.id===m).layers.find(l=>l.id==='beat_2').text='MINE'})})()"); before = g.evaluate(MAIN); snd = g.evaluate("__forge.get().timeline.audio.length"); n = len(asked)
        g.get_by_test_id("tab-motion").click(); g.get_by_test_id("add-remake").click(); g.get_by_test_id("part-1").click(); g.wait_for_function("document.querySelectorAll('.strip img').length===3", timeout=60000); shot("scenes"); fits("the scenes")
        g.get_by_test_id("remake-wish").fill("اجعلها صاروخاً" if lang == "ar" else "make it a rocket"); g.get_by_test_id("remake-go").click(); g.wait_for_function("__forge.get().made.takes[1]&&__forge.get().made.takes[1].list.length===2", timeout=60000); after = g.evaluate(MAIN)
        L = lambda c: {l["id"]: l for l in c["layers"]}; A, Z = L(before), L(after); same = [k for k in A if k not in ("beat_1", "beat_1_note", "shot_1") and json.dumps(A[k], sort_keys=True) != json.dumps(Z.get(k), sort_keys=True)]
        ok(Z["beat_1"]["text"] == PART[lang]["title"] and not same and Z["beat_2"]["text"] == "MINE", T + ": only that scene is new", same); ok(len(asked) - n == 1 and ("rocket" in asked[-1] or "صاروخ" in asked[-1]), T + ": the AI is asked for it alone", len(asked) - n); ok(g.evaluate("JSON.stringify(__forge.get().timeline.comps.find(c=>/_shot_1$/.test(c.id)))").find("صاروخ" if lang == "ar" else "Rocket") >= 0, T + ": a rocket is drawn")
        g.wait_for_timeout(1500); shot("again"); g.get_by_test_id("take-0").click(); g.wait_for_function("__forge.get().made.takes[1].at===0", timeout=30000); ok(L(g.evaluate(MAIN))["beat_1"]["text"] == words["beats"][0]["title"], T + ": the first try comes back"); ok(abs(g.evaluate("__forge.get().timeline.audio.length") - snd) <= 1, T + ": and its sounds, once", [snd, g.evaluate("__forge.get().timeline.audio.length")])
        g.evaluate("__forge.undo()"); ok(L(g.evaluate(MAIN))["beat_1"]["text"] == PART[lang]["title"] and g.evaluate("__forge.get().made.takes[1].at") == 1, T + ": one step back undoes it whole")
        # by hand, and words alone
        g.get_by_test_id("remake-shot").fill("ثلاث هدايا تسقط على المسرح" if lang == "ar" else "three gifts fall onto the stage"); g.get_by_test_id("remake-put").click(); g.wait_for_function("__forge.get().made.takes[1].list.length===3", timeout=30000); ok(g.evaluate("__forge.get().timeline.comps.find(c=>/_shot_1$/.test(c.id)).layers.filter(l=>l.type==='world')[0].things.filter(t=>/^thing\\d+$/.test(t.id)).length") == 3, T + ": three gifts, as written")
        g.get_by_test_id("remake-off").click(); g.wait_for_function("__forge.get().made.takes[1].list.length===4", timeout=30000); ok("shot_1" not in L(g.evaluate(MAIN)), T + ": words alone"); g.get_by_test_id("remake-off").click(); g.wait_for_function("__forge.get().made.takes[1].list.length===5", timeout=30000); ok("shot_1" in L(g.evaluate(MAIN)), T + ": and drawn again")
        # the AI away: still another try, and it says so
        g.unroute("**/v1/llm/json"); g.route("**/v1/llm/json", lambda r: r.fulfill(status=503, json={"error": "away"})); g.get_by_test_id("remake-go").click(); g.get_by_test_id("remake-bad").wait_for(timeout=60000); g.wait_for_function("__forge.get().made.takes[1].list.length===6", timeout=60000); ok(True, T + ": without the AI it is still made, and said"); g.unroute("**/v1/llm/json"); g.route("**/v1/llm/json", ai); g.get_by_test_id("remake-close").click()
        # ---- it is all there after a reload, and the identity comes off and goes on again
        g.wait_for_timeout(1500); g.reload(); g.wait_for_function("window.__forge&&__forge.get().made&&__forge.get().brands.length===1", timeout=30000); g.get_by_test_id("add-brand").click(); g.get_by_test_id("brand-off").click(); g.wait_for_function(f"!{MAIN}.layers.some(l=>l.id.startsWith('brand_'))", timeout=30000); ok(g.evaluate(MAIN)["durationFrames"] == 300, T + ": taken off, with the card's time", g.evaluate(MAIN)["durationFrames"]); g.get_by_test_id("add-brand").click(); g.get_by_test_id("brand-put").click(); g.wait_for_function(f"{MAIN}.layers.some(l=>l.id==='brand_end')", timeout=30000); ok(g.evaluate(MAIN)["durationFrames"] == 360, T + ": and put on again")
        # ---- a script: its scenes are drawn, one is made again and goes alone into the film
        g.evaluate("sessionStorage.removeItem('forge.in')"); g.goto(f"http://127.0.0.1:{PORT}/forge/index.html?lang={lang}"); g.get_by_test_id("home-prompt").wait_for(); script = "مشهد 1: «مرحباً»\nبيت بجانبه شجرة\nمشهد 2: «نصل إليك»\nدراجة في الشارع\nمشهد 3: «اطلب الآن»\nحقيبة تسوق" if lang == "ar" else "Scene 1: “Hello”\nA house beside a tree\nScene 2: “We come to you”\nA bicycle in the street\nScene 3: “Order now”\nA shopping bag"
        g.wait_for_timeout(1500); g.get_by_test_id("home-prompt").fill(script); g.get_by_test_id("home-make").click(); g.get_by_test_id("scene-3").wait_for(timeout=60000); g.wait_for_timeout(2500); shot("story"); fits("the story"); g.get_by_test_id("story-build").click(); g.wait_for_function("__forge.get().story.film&&__forge.get().timeline.comps.some(c=>/_shot_s2$/.test(c.id))", timeout=60000); ok(g.evaluate("__forge.get().timeline.comps.filter(c=>/_shot_s\\d$/.test(c.id)).length") == 3, T + ": the script's scenes are drawn")
        was = L(g.evaluate(MAIN)); g.wait_for_timeout(1500); g.get_by_test_id("tab-story").click(); g.get_by_test_id("again-2").click(); g.get_by_test_id("wish-2").fill("rocket" if lang == "en" else "صاروخ"); g.get_by_test_id("again-go-2").click(); g.get_by_test_id("lay-2").wait_for(timeout=60000); shot("story-again"); g.get_by_test_id("lay-2").click(); g.wait_for_function("__forge.get().tab==='motion'", timeout=60000); now = L(g.evaluate(MAIN)); diff = [k for k in was if not k.endswith("_s2") and json.dumps(was[k], sort_keys=True) != json.dumps(now.get(k), sort_keys=True)]; ok(now["title_s2"]["text"] == PART[lang]["title"] and not diff, T + ": one scene of it goes in alone", diff)
        ok(not errs, T + ": no page errors", errs[:3])
    br.close()
print(("ALL OK" if not bad else f"FAILED {len(bad)}: " + "; ".join(bad))); raise SystemExit(1 if bad else 0)
