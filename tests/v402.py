"""v402: 3D figures and what else three.js draws, chosen in the motion studio's panel, in both languages and on a phone. Port 8402. Run: python3 tests/v402.py"""
import functools, http.server, os, subprocess, sys, tempfile, threading
from playwright.sync_api import sync_playwright
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); bad = []
def ok(c, w, d=""):
    print(("  ok   " if c else "  FAIL ") + w + ("" if c else f"  -> {d}"), flush=True)
    if not c: bad.append(w)
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
V = tempfile.mkdtemp() + "/ref.webm"; subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=270x480:r=30:d=2", "-c:v", "libvpx-vp9", "-b:v", "400k", V], check=True)
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 8402), functools.partial(H, directory=R + "/public")); threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    for lang, size in (("en", (1360, 860)), ("ar", (390, 844))):
        g = b.new_context(viewport={"width": size[0], "height": size[1]}).new_page(); errs = []; g.on("pageerror", lambda e: errs.append(str(e))); g.goto(f"http://127.0.0.1:8402/forge/index.html?edit&lang={lang}"); g.wait_for_function("window.__forge")
        g.get_by_test_id("add-world").click(); g.get_by_test_id("add-thing").wait_for(timeout=20000); g.get_by_test_id("add-thing").select_option("letters"); g.get_by_test_id("add-thing").select_option("figure"); L = "__forge.get().timeline.comps[0].layers.find(l=>l.type==='world')"
        q = lambda k: g.evaluate(f"{L}.things.find(x=>x.kind==='{k}')")
        g.get_by_test_id("wears").wait_for(timeout=15000); g.locator("[data-testid=wears] button").nth(2).click(); g.locator("[data-testid=wears] button").nth(5).click(); ok(q("figure").get("wear") == ["crown", "cape"], lang + ": a crown and a cape are put on", q("figure"))
        s = g.locator(".insp select, aside select, select").filter(has=g.locator("option[value=uppercut]")); s.nth(0).select_option("guard"); g.get_by_test_id("act").click(); f = q("figure"); ok(f["pose"] == "guard" and f["to"] == "punch" and len(f["open"]["keys"]) == 2, lang + ": it acts from one pose to another", f)
        g.evaluate(f"__forge.set({{node:{L}.things.find(x=>x.kind==='letters').id}})"); g.get_by_test_id("thing-text").wait_for(); g.get_by_test_id("thing-text").fill("جليد" if lang == "ar" else "ICE"); ok(q("letters")["text"] in ("جليد", "ICE"), lang + ": the solid word is typed", q("letters"))
        g.evaluate(f"__forge.set({{node:{L}.things.find(x=>x.kind==='figure').id}})"); g.get_by_test_id("form").locator("summary").click(); n = g.get_by_test_id("form").locator("input[type=text]"); n.nth(0).fill("3"); n.nth(0).press("Enter"); n.nth(7).fill("12"); n.nth(7).press("Enter"); ok(q("figure")["form"].get("neck") == 3 and q("figure")["form"].get("arms") == 12, lang + ": a longer neck and twelve more arms", q("figure").get("form"))
        g.get_by_test_id("add-thing").select_option("particles"); g.locator("select").filter(has=g.locator("option[value=rubble]")).select_option("snow"); ok(q("particles")["spray"]["kind"] == "snow", lang + ": specks become snow")
        g.evaluate("__forge.undo()"); ok((q("particles").get("spray") or {}).get("kind") != "snow", lang + ": and back")
        # a reference to match: over the picture, frame by frame, never in the project
        g.get_by_test_id("guide-open").click(); g.get_by_test_id("guide-file").set_input_files(V); g.get_by_test_id("guide").wait_for(timeout=15000); g.get_by_test_id("guide-next").click(); g.get_by_test_id("guide-next").click(); g.wait_for_timeout(700); T = g.evaluate("document.querySelector('.guide').currentTime"); ok(abs(T - 2.5 / 30) < .01, lang + ": two frames on, the reference is on its third frame", T)
        g.get_by_test_id("guide-panel").locator("select").select_option("difference"); ok(g.evaluate("getComputedStyle(document.querySelector('.guide')).mixBlendMode") == "difference", lang + ": what differs is shown"); ok("ref" not in g.evaluate("JSON.stringify(__forge.get().timeline)") and g.evaluate("__forge.get().timeline.assets.length") == 0, lang + ": the reference is no part of the project")
        g.get_by_test_id("guide-drop").click(); ok(g.locator(".guide").count() == 0, lang + ": and it can be taken away"); g.get_by_test_id("guide-open").click()
        # shapes: joined, their points moved; a colour kept
        g.evaluate("""()=>{const f=__forge;f.addLayer({type:'shape',shape:'rect',size:[300,300],fill:'#ff8800',transform:{position:[.4,.5]}});const a=f.get().picked;f.addLayer({type:'shape',shape:'ellipse',size:[300,300],fill:'#00ff88',transform:{position:[.6,.5]}});f.set({many:[a]})}"""); j = g.locator("select").filter(has=g.locator("option[value=intersection]")); j.select_option("difference"); P = "__forge.get().timeline.comps[0].layers.at(-1)"; ok(g.evaluate(P + ".shape") == "path" and g.evaluate(P + ".size[0]") < 301 and g.evaluate("__forge.get().timeline.comps[0].layers.length") == 2, lang + ": the circle is cut out of the square", g.evaluate(P))
        g.evaluate("__forge.set({nodes:true})"); d0 = g.evaluate(P + ".path"); r = g.get_by_test_id("node").nth(0).bounding_box(); g.mouse.move(r["x"] + 5, r["y"] + 5); g.mouse.down(); g.mouse.move(r["x"] + 25, r["y"] + 15, steps=4); g.mouse.up(); ok(g.evaluate(P + ".path") != d0, lang + ": a point of the shape is dragged"); g.evaluate("__forge.undo()"); ok(g.evaluate(P + ".path") == d0, lang + ": one step back"); g.evaluate("__forge.set({nodes:false})")
        c = g.locator(".swb").first; c.click(); g.get_by_test_id("swatch-add").first.click(); ok(len(g.evaluate("JSON.parse(localStorage.getItem('forge.swatches'))")) == 1, lang + ": a colour is kept")
        # a pen that presses
        g.evaluate("__forge.set({pen:'draw',picked:null})"); g.evaluate("""()=>{const c=document.querySelector('[data-testid=canvas]'),r=c.getBoundingClientRect(),o=(t,i,p)=>(t==='pointerdown'?c:window).dispatchEvent(new PointerEvent(t,{bubbles:true,cancelable:true,pointerId:7,pointerType:'pen',pressure:p,clientX:r.left+20+i*6,clientY:r.top+60+i*2}));o('pointerdown',0,.1);for(let i=1;i<12;i++)o('pointermove',i,.1+i*.07);o('pointerup',12,0)}"""); W = g.evaluate(P + ".widths") or []; ok(len(W) > 5 and W[-1] > W[0] + .5, lang + ": the line is as thick as the pen pressed", W)
        w = g.evaluate("document.documentElement.scrollWidth-innerWidth"); ok(w <= 0, lang + ": nothing sticks out sideways", w); g.wait_for_timeout(2500); ok(not errs, lang + ": no page errors", errs[:2])
        if os.environ.get("SHOTS"): g.screenshot(path=f"{os.environ['SHOTS']}/v402-{lang}.png")
    b.close()
print("FAILED: " + ", ".join(bad) if bad else "all ok"); sys.exit(bool(bad))
