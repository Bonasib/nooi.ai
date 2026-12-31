"""v405: motion by talking — energy levels (calm, dynamic, hyperdynamic) and changes said in words: the plain ones at once, the rest by the
site's text AI (stood in here), each one step back, with its code to read. Port 8405. Run: python3 tests/v405.py"""
import functools, http.server, json, os, sys, threading
from playwright.sync_api import sync_playwright
PORT = int(os.environ.get("PORT", "8405")); R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); bad = []
def ok(c, w, d=""):
    print(("  ok   " if c else "  FAIL ") + w + ("" if c else f"  -> {d}"), flush=True)
    if not c: bad.append(w)
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(H, directory=R + "/public")); threading.Thread(target=srv.serve_forever, daemon=True).start()
C = "__forge.get().timeline.comps[0]"; RINGS = ["vec4 draw(vec2 p, float t) {", "  float d = abs(fract(length(p) * 5. - t * 1.5) - .5);", "  return vec4(mix(c2, c3, d), smoothstep(.16, .02, d));", "}"]
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    for lang, size in (("en", (1360, 860)), ("ar", (390, 844))):
        if os.environ.get("ONLY") and os.environ["ONLY"] != lang: continue
        ar = lang == "ar"; asked = []; g = b.new_context(viewport={"width": size[0], "height": size[1]}).new_page(); errs = []; g.on("pageerror", lambda e: errs.append(str(e)))
        def ai(r):
            if r.request.post_data_json.get("task") == "was it done": return r.fulfill(json={"done": True, "why": ""})
            asked.append(r.request.post_data_json); r.fulfill(json={"say": "x", "do": [{"op": "living", "layer": "nobody", "move": "ball"}]} if len(asked) == 1 else {"say": "حلقات ذهبية خلف الكلام." if ar else "Golden rings behind the words.", "do": [{"op": "draw", "name": "Rings", "colors": ["#000000", "#ffcc33", "#ffffff", "#aa7700"], "under": True, "lines": RINGS}]})
        g.route("**/v1/llm/json", ai); g.goto(f"http://127.0.0.1:{PORT}/forge/index.html?edit&lang={lang}"); g.wait_for_function("window.__forge"); shot = lambda n: os.environ.get("SHOTS") and g.screenshot(path=f"{os.environ['SHOTS']}/v405-{lang}-{n}.png")
        g.evaluate("""()=>{const F=__forge;F.addLayer({type:'gradient',style:'mesh',colors:['#0b1020','#1f3bff','#0b3b2c','#060706']});F.addLayer({type:'shape',shape:'star',size:[420,420],fill:'#c1ff72',transform:{position:[.5,.34]}});F.addLayer({type:'text',text:'NOOI',size:260,weight:900,transform:{position:[.5,.62]}});F.set({picked:null})}""")
        say = lambda w: (g.get_by_test_id("vibe-words").fill(w), g.get_by_test_id("vibe-words").press("Enter")); layer = lambda q: g.evaluate(f"{C}.layers.find(l=>{q})")
        g.get_by_test_id("add-vibe").click(); g.get_by_test_id("vibe").wait_for(); shot("open"); w = g.evaluate("document.documentElement.scrollWidth-innerWidth"); ok(w <= 0, lang + ": it fits", w)
        before = g.evaluate(f"JSON.stringify({C})"); g.get_by_test_id("energy-hyper").click(); L = g.evaluate(C + ".layers.map(l=>l.id)"); ok(L[-1] == "energy" and "energy-lines" in L and g.evaluate("__forge.get().playing"), lang + ": hyperdynamic, and it plays", L); ok(g.get_by_test_id("energy-hyper").get_attribute("aria-checked") == "true", lang + ": the level is shown"); g.evaluate("__forge.set({playing:false,frame:31})"); g.wait_for_timeout(1500); shot("hyper")
        g.get_by_test_id("energy-calm").click(); ok(g.evaluate(f"JSON.stringify({C})") == before, lang + ": calm takes it all away"); g.evaluate("__forge.set({playing:false})")
        say("خلي الحركة ديناميكية" if ar else "make it dynamic"); g.wait_for_function(C + ".layers.at(-1).id==='energy'"); ok(not asked, lang + ": plain words need no AI"); say("اجعل النص يلمع" if ar else "make the text shine"); g.wait_for_function(C + ".layers.some(l=>l.type==='text'&&l.effects.some(e=>e.type==='shine'))"); ok(True, lang + ": the words shine")
        g.get_by_test_id("vibe-undo").last.click(); ok(not any(e["type"] == "shine" for e in layer("l.type==='text'")["effects"]), lang + ": undone from the talk"); say("نفق من الحلقات الذهبية خلف الكلام" if ar else "a tunnel of golden rings behind the words"); g.locator(".vibe .it.bad").wait_for(); ok(not asked, lang + ": without the site's AI it says so")
        g.evaluate("__forge.set({siteText:true})"); say("نفق من الحلقات الذهبية خلف الكلام" if ar else "a tunnel of golden rings behind the words"); g.wait_for_function(C + ".layers.some(l=>l.name==='Rings')", timeout=20000); ok(len(asked) == 2 and "no layer called nobody" in asked[1]["prompt"] and asked[0]["tier"] == "quick", lang + ": the AI's mistake went back and was put right", len(asked)); ok(g.evaluate(C + ".layers[1].name") == "Rings", lang + ": the drawing lies behind, over the background"); g.locator(".vibe summary").last.click(); ok("vec4 draw" in g.locator(".vibe pre").last.inner_text(), lang + ": its code can be read"); g.evaluate("__forge.set({playing:false,frame:40})"); g.wait_for_timeout(1500); shot("rings")
        w = g.evaluate("document.documentElement.scrollWidth-innerWidth"); ok(w <= 0, lang + ": still fits", w); r = g.get_by_test_id("vibe-words").bounding_box(); ok(r and r["y"] + r["height"] <= size[1] and r["width"] > 120, lang + ": the box is in view", r); g.get_by_test_id("vibe-close").click(); ok(not errs, lang + ": no page errors", errs[:2])
    b.close()
print("FAILED: " + ", ".join(bad) if bad else "all ok"); sys.exit(bool(bad))
