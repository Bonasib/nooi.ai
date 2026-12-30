"""v403: a film rebuilt out of strokes, living moves, materials and glass, the warp cage, the reference's frames beside. Both languages, a computer and a phone. Port 8403. Run: python3 tests/v403.py"""
import functools, http.server, os, subprocess, sys, tempfile, threading
from playwright.sync_api import sync_playwright
PORT = int(os.environ.get("PORT", "8403")); R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); bad = []
def ok(c, w, d=""):
    print(("  ok   " if c else "  FAIL ") + w + ("" if c else f"  -> {d}"), flush=True)
    if not c: bad.append(w)
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
V = tempfile.mkdtemp() + "/ref.webm"; subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=270x480:r=24:d=1", "-f", "lavfi", "-i", "sine=440:d=1", "-c:v", "libvpx-vp9", "-b:v", "600k", "-c:a", "libopus", V], check=True)
srv = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(H, directory=R + "/public")); threading.Thread(target=srv.serve_forever, daemon=True).start()
T = "__forge.get().timeline"; LS = T + ".comps[0].layers"
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    for lang, size in (("en", (1360, 860)), ("ar", (390, 844))):
        if os.environ.get("ONLY") and os.environ["ONLY"] != lang: continue
        g = b.new_context(viewport={"width": size[0], "height": size[1]}).new_page(); errs = []; g.on("pageerror", lambda e: errs.append(str(e))); out = []; g.on("request", lambda r: out.append(r.url) if "127.0.0.1" not in r.url and not r.url.startswith(("blob:", "data:")) else None); g.goto(f"http://127.0.0.1:{PORT}/forge/index.html?edit&lang={lang}"); g.wait_for_function("window.__forge"); shot = lambda n: os.environ.get("SHOTS") and g.screenshot(path=f"{os.environ['SHOTS']}/v403-{lang}-{n}.png")
        # rebuild a film
        g.get_by_test_id("add-rebuild").click(); g.get_by_test_id("rb-input").set_input_files(V); g.wait_for_function(f"{T}.assets.length===1", timeout=20000); g.get_by_test_id("rb-sketch").click(); shot("rb0"); w = g.evaluate("document.documentElement.scrollWidth-innerWidth"); ok(w <= 0, lang + ": the dialog fits", w); g.get_by_test_id("rb-go").click(); g.get_by_test_id("rb-state").wait_for(); g.wait_for_timeout(1500); shot("rb1"); g.get_by_test_id("rb-score").wait_for(timeout=90000); shot("rb2")
        s = float(g.get_by_test_id("rb-score").locator("b").inner_text().strip("%")); ok(s > 80, lang + ": it says how close it came", s); ok(g.locator("[data-testid=rb-shots] li").count() >= 1, lang + ": the shots are listed"); a = g.evaluate(T + ".assets.find(x=>x.kind==='painting')"); ok(a and a["frames"] == 12 and a["src"].endswith(".npt"), lang + ": twelve pictures of strokes in the project", a); ok(g.evaluate(T + ".audio.length") == 1, lang + ": with the film's own sound"); g.get_by_test_id("rb-close").click()
        P = LS + ".find(l=>l.type==='painting')"; g.wait_for_timeout(1500); px = lambda: g.evaluate("()=>{const c=document.querySelector('[data-testid=canvas]'),o=new OffscreenCanvas(60,100),x=o.getContext('2d');x.drawImage(c,0,0,60,100);const d=x.getImageData(0,0,60,100).data;let s=0;const k=new Set();for(let i=0;i<d.length;i+=4){s+=d[i]+d[i+1]+d[i+2];k.add((d[i]>>5)+'-'+(d[i+1]>>5)+'-'+(d[i+2]>>5))}return [s,k.size]}"); c0 = px(); ok(c0[1] > 15, lang + ": it is drawn in the preview", c0)
        g.evaluate(f"__forge.set({{picked:{P}.id}})"); g.evaluate(f"__forge.update({P}.id,{{drawn:0.1,relief:1}})") if g.evaluate("!!__forge.update") else None; shot("painting")
        # living moves
        g.evaluate("__forge.addLayer({type:'shape',shape:'rect',size:[300,200],fill:'#ff8800'})"); S = LS + ".at(-1)"; g.get_by_test_id("living").locator("summary").click(); k = g.locator("[data-testid=live-ball]")
        n = g.locator("[data-testid^=live-]").count(); ok(n > 25, lang + ": living moves are offered", n); k.click(); g.get_by_test_id("live-sheen").click(); t = g.evaluate(S); ok("expr" in t["transform"]["position"] and any(e["type"] == "shine" for e in t["effects"]), lang + ": it bounces and shines", t); shot("living")
        # materials and glass from the list, with their kinds
        for e, kind in (("texture", "leather"), ("glass", "drops"), ("relight", None), ("bloom", None), ("mesh", None)):
            q = g.locator("select").filter(has=g.locator("option[value=chromaticAberration]")); q.select_option(e)
            if kind: g.locator("select").filter(has=g.locator(f"option[value={kind}]")).select_option(kind)
        E = g.evaluate(S + ".effects"); ok({"texture", "glass", "relight", "bloom", "mesh"} <= {e["type"] for e in E} and any(e.get("kind") == "leather" for e in E) and any(e.get("kind") == "drops" for e in E), lang + ": leather, drops, a lamp, bloom and a mesh", E); g.wait_for_timeout(1500); ok(px()[1] > 3, lang + ": and the picture is still there")
        # the cage: a point dragged, a keyframe, a finer net
        g.evaluate("__forge.addLayer({type:'shape',shape:'ellipse',size:[400,400],fill:'#33aaff'})"); g.get_by_test_id("t-cage").click(); g.get_by_test_id("cage").wait_for(); C = S + ".effects.find(e=>e.type==='cage')"; r = g.get_by_test_id("cage-point").nth(0).bounding_box(); g.mouse.move(r["x"] + r["width"] / 2, r["y"] + r["height"] / 2); g.mouse.down(); g.mouse.move(r["x"] - 20, r["y"] - 12, steps=4); g.mouse.up(); P0 = g.evaluate(C + ".points[0]"); ok(P0[0] < -.02 and P0[1] < -.01, lang + ": a point of the cage is dragged", P0); g.evaluate("__forge.undo()"); ok(g.evaluate(C + ".points[0]") == [0, 0], lang + ": one step back"); g.evaluate("__forge.redo()"); g.get_by_test_id("cage-key").click(); ok("keys" in g.evaluate(C + ".points[0]"), lang + ": a keyframe holds the bend"); g.locator("select").filter(has=g.locator("option[value='5x5'],option[value='4x4']")).first.select_option("4x4"); ok(g.evaluate(C + ".points.length") == 16, lang + ": a finer net, the same bend", g.evaluate(C + ".points[0]")); shot("cage")
        # the reference's frames beside this one
        g.get_by_test_id("guide-open").click(); g.get_by_test_id("guide-file").set_input_files(V); g.get_by_test_id("guide").wait_for(timeout=15000); g.evaluate("__forge.set({frame:10})"); g.get_by_test_id("guide-panel").locator("select").first.select_option("onion"); g.wait_for_timeout(1500); f = [[int(q.get_attribute("data-frame")) for q in g.get_by_test_id("onion-" + x).all()] for x in ("before", "after")]; ok(f[0] and f[1] and max(f[0]) < min(f[1]), lang + ": the frames before and after are shown", f); shot("onion"); g.get_by_test_id("guide-drop").click(); g.get_by_test_id("guide-open").click()
        w = g.evaluate("document.documentElement.scrollWidth-innerWidth"); ok(w <= 0, lang + ": nothing sticks out sideways", w); ok(not errs, lang + ": no page errors", errs[:2]); ok(not out, lang + ": nothing left the device", out[:2])
    b.close()
print("FAILED: " + ", ".join(bad) if bad else "all ok"); sys.exit(bool(bad))
