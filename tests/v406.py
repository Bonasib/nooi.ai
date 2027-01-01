"""v406: what the live motion studio got wrong, replayed: a row of choices on the first page, a sharp name, a change by words that is really seen
(the text AI is stood in with the answers it gave), the panel beside the picture, not on it. Port 8406. Run: python3 tests/v406.py"""
import functools, http.server, json, os, sys, threading
from playwright.sync_api import sync_playwright
PORT = int(os.environ.get("PORT", "8406")); R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); bad = []
def ok(c, w, d=""):
    print(("  ok   " if c else "  FAIL ") + w + ("" if c else f"  -> {d}"), flush=True)
    if not c: bad.append(w)
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(H, directory=R + "/public")); threading.Thread(target=srv.serve_forever, daemon=True).start()
WORDS = {"headline": "نوي", "subline": "", "cta": "", "beats": [{"shot": "نقطة ضوء", "title": "كل فكرة تبدأ بنقطة", "note": "", "seconds": 2}, {"shot": "ضوء", "title": "ونحن نكملها معك", "note": "", "seconds": 2}]}
LOOK = {"preset": "clean", "layout": "center", "camera": "static", "palette": None, "objects": [], "scenes": [{"scene": "ring", "lines": [0], "title": "نوي", "words": [], "numbers": []}]}
SLAM = lambda y: {"say": "ok", "do": [{"op": "create_layer", "layer": {"id": "go", "name": "انطلق", "type": "text", "text": "انطلق", "size": 260, "color": "#e01b24", "inFrame": 210, "outFrame": 300, "transform": {"position": [0.5, y]}}}, {"op": "set_keyframe", "layer": "go", "property": "scale", "frame": 0, "value": [4, 4]}, {"op": "set_keyframe", "layer": "go", "property": "scale", "frame": 20, "value": [1, 1]}]}
RINGS = {"say": "ok", "do": [{"op": "draw", "name": "حلقات", "colors": ["#000000", "#ffcc33", "#ffffff", "#aa7700"], "under": True, "lines": ["vec4 draw(vec2 p, float t) {", "  float d = abs(fract(length(p) * 5. - t * 1.5) - .5);", "  return vec4(mix(c2, c3, d), smoothstep(.16, .02, d));", "}"]}]}
C = "__forge.get().timeline.comps[0]"
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    for lang, size in (("ar", (1054, 780)), ("en", (1440, 900)), ("ar", (390, 844))):
        T = f"{lang}{size[0]}"; g = b.new_context(viewport={"width": size[0], "height": size[1]}, device_scale_factor=2 if size[0] < 1440 else 1).new_page(); errs = []; asked = []; g.on("pageerror", lambda e: errs.append(str(e)))
        shot = lambda n: os.environ.get("SHOTS") and g.screenshot(path=f"{os.environ['SHOTS']}/{T}-{n}.png")
        def ai(r):
            if r.request.post_data_json.get("task") == "was it done": return r.fulfill(json={"done": True, "why": ""})
            q = r.request.post_data_json["prompt"]; asked.append(q)
            r.fulfill(json=LOOK if "Choose how it looks" in q else WORDS if "Write the words on screen" in q else RINGS if "حلقات" in q.split("\n\n")[-1] or "حلقات" in q[-1500:] else SLAM(0.5 if "lies on the words" not in q else 0.22))
        g.route("**/v1/llm/json", ai); g.goto(f"http://127.0.0.1:{PORT}/forge/index.html?lang={lang}"); g.wait_for_selector(".picks"); g.wait_for_timeout(1500); shot("home")
        for i in range(g.locator(".picks").count()):
            tops = g.locator(".picks").nth(i).evaluate("e=>[...e.querySelectorAll('button')].map(b=>Math.round(b.getBoundingClientRect().top))"); ok(len(set(tops)) == 1, f"{T}: choices {i + 1} stand in a row", tops)
        k = g.evaluate("(()=>{const c=document.querySelector('[data-testid=stage]');return c?c.width/c.getBoundingClientRect().width:9})()"); ok(k >= 0.95, T + ": the stage is drawn sharp", k); ok(g.evaluate("document.documentElement.scrollWidth-innerWidth") <= 0, T + ": it fits")
        g.goto(f"http://127.0.0.1:{PORT}/forge/index.html?edit&lang={lang}"); g.wait_for_function("window.__forge"); g.evaluate("__forge.set({siteText:true})")
        g.evaluate("""()=>{const F=__forge;F.editTimeline(t=>{const c=t.comps[0];c.width=1080;c.height=1920;c.durationFrames=300;c.layers=[]});F.addLayer({type:'gradient',style:'mesh',colors:['#ffffff','#e8f6d8','#ffffff','#f2ffe0'],inFrame:0,outFrame:200});F.addLayer({type:'text',text:'جاهز للبداية',size:150,color:'#0a0d08',inFrame:200,outFrame:300,start:200})}""")
        g.get_by_test_id("add-vibe").click(); g.get_by_test_id("vibe").wait_for(); say = lambda w: (g.get_by_test_id("vibe-words").fill(w), g.get_by_test_id("vibe-words").press("Enter"))
        a, v = g.get_by_test_id("vibe").bounding_box(), g.locator(".motion canvas").first.bounding_box(); over = max(0, min(a["x"] + a["width"], v["x"] + v["width"]) - max(a["x"], v["x"])) * max(0, min(a["y"] + a["height"], v["y"] + v["height"]) - max(a["y"], v["y"])); ok(over < 40, T + ": the panel leaves the picture free", over)
        n = len(asked); say("أضف كلمة انطلق ضخمة تهبط كالمطرقة"); g.wait_for_function(C + ".layers.some(l=>l.id==='go')", timeout=60000); go = g.evaluate(C + ".layers.find(l=>l.id==='go')")
        ok(go["start"] == 210 and go["transform"]["position"] == [0.5, 0.22], T + ": it lands while it is there, on no other words", go); ok(len(asked) - n == 2 and "lies on the words of" in asked[-1], T + ": the AI was told once", len(asked) - n)
        g.evaluate("__forge.set({frame:211})"); g.wait_for_timeout(900); shot("slam-start"); g.evaluate("__forge.set({frame:250})"); g.wait_for_timeout(900); shot("slam-end")
        n = len(asked); say("نفق من حلقات ذهبية خلف الكلام"); g.wait_for_function(C + ".layers.some(l=>l.type==='code')", timeout=60000); q = g.evaluate(f"(()=>{{const l={C}.layers;return {{code:l.findIndex(x=>x.type==='code'),scene:l.findIndex(x=>x.type==='gradient'),words:l.findIndex(x=>x.type==='text'),mode:l.find(x=>x.type==='code').blendMode}}}})()")
        ok(q["scene"] < q["code"] < q["words"], T + ": the drawing is over the scene and under the words", q); ok(len(asked) - n == 1, T + ": and it is really seen, looked at once", asked[-1][-300:]); g.evaluate("__forge.set({frame:100})"); g.wait_for_timeout(900); shot("rings"); g.evaluate("__forge.set({frame:250})"); g.wait_for_timeout(900); shot("rings-words")
        ok(not errs, T + ": no page errors", errs[:3])
    b.close()
    b = p.chromium.launch(args=["--no-sandbox", "--disable-gpu", "--disable-3d-apis"])   # no graphics at all: the still stage must not push the box off the screen
    for w in (360, 390, 600, 1054):
        g = b.new_page(viewport={"width": w, "height": 800}); g.goto(f"http://127.0.0.1:{PORT}/forge/index.html?lang=ar"); g.locator(".stage picture img").wait_for(); g.wait_for_timeout(600)
        q = g.evaluate("['.stage','.ask'].map(s=>{const r=document.querySelector(s).getBoundingClientRect();return [Math.round(r.left),Math.round(r.right)]})"); ok(all(x[0] >= 0 and x[1] <= w for x in q), f"no graphics, {w}px: the stage and the box fit the screen", q)
        if os.environ.get("SHOTS"): g.screenshot(path=f"{os.environ['SHOTS']}/flat-{w}.png")
        g.close()
    b.close()
print("FAILED: " + ", ".join(bad) if bad else "all ok"); sys.exit(bool(bad))
