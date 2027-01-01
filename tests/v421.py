"""v421: the motion kit: found by words, laid in as layers, its words, drawings, pictures, colours, movement and numbers changed.
Port 8421. Run: python3 tests/v421.py   (SHOTS=dir)"""
import functools, http.server, io, json, os, threading
from playwright.sync_api import sync_playwright
from PIL import Image, ImageChops, ImageStat
PORT = int(os.environ.get("PORT", "8421")); R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); bad = []; ONLY = os.environ.get("ONLY", "")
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
    g.T = f"{lang}{size[0]}"; g.shot = lambda s: os.environ.get("SHOTS") and g.screenshot(path=f"{os.environ['SHOTS']}/v421-{g.T}-{s}.png"); return g
def pic(g): return Image.open(io.BytesIO(g.locator(".frame canvas").first.screenshot())).convert("RGB").resize((160, 160))
def far(a, b): return sum(ImageStat.Stat(ImageChops.difference(a, b)).mean)
def at(g, f): g.evaluate("f=>__forge.set({frame:f,playing:false})", f); g.wait_for_timeout(260); return pic(g)
def fits(g): return g.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
import struct, zlib
def png(w, h):   # a screenshot of its own: red above, blue below
    raw = b"".join(b"\0" + (bytes((230, 30, 40)) if y < h // 2 else bytes((30, 60, 220))) * w for y in range(h)); c = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d)); return b"\x89PNG\r\n\x1a\n" + c(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + c(b"IDAT", zlib.compress(raw)) + c(b"IEND", b"")
TXT = "__forge.get().timeline.comps.flatMap(c=>c.layers).filter(l=>l.type==='text').map(l=>l.text)"
with sync_playwright() as p:
    br = p.chromium.launch(args=["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    for lang, w, h, touch in (("ar", 1054, 761, 0), ("en", 1440, 940, 0), ("ar", 390, 844, 1)):
        g = br.new_context(viewport={"width": w, "height": h}, has_touch=bool(touch)).new_page(); g.errs = []; g.on("pageerror", lambda e: g.errs.append(str(e))); g.T = T = f"{lang}{w}"; g.shot = lambda s: os.environ.get("SHOTS") and g.screenshot(path=f"{os.environ['SHOTS']}/v421-{g.T}-{s}.png"); tid = g.get_by_test_id; ar = lang == "ar"
        def sheet():
            if touch and tid("sheet-set").count() and tid("sheet-set").get_attribute("aria-pressed") != "true": tid("sheet-set").click()
        say = lambda s: (g.evaluate("__forge.set({picked:null})"), tid("say-words").fill(s), tid("say-go").click())
        g.goto(f"http://127.0.0.1:{PORT}/forge/index.html?lang={lang}&edit&shell=2", wait_until="load"); g.wait_for_function("window.__forge"); g.evaluate("__forge.editTimeline(t=>{const c=t.comps[0];c.width=1920;c.height=1080;c.durationFrames=150;c.layers=[]});__forge.addLayer({type:'solid',color:'#35506e'})")
        say("أضف قالب قهوة" if ar else "add a template for coffee"); tid("kit-list").wait_for(); ok(tid("kit-find").input_value() in ("قهوة", "coffee") and g.locator("[data-testid^=kit-add-]").first.get_attribute("data-testid") == "kit-add-T050", T + ": asked for in words, the library opens on what fits")
        tid("kit-find").fill(""); ok(g.locator("[data-testid^=kit-add-]").count() == 72, T + ": 72 templates"); ok(fits(g), T + ": it fits"); g.wait_for_timeout(150); g.shot("library"); tid("kit-symbol").click(); ok(g.locator("[data-testid^=kit-add-]").count() == 216, T + ": 216 drawings"); tid("kit-find").fill("شاحنة" if ar else "truck"); ok(g.locator("[data-testid^=kit-add-]").first.get_attribute("data-testid") == "kit-add-truck", T + ": a drawing found in " + lang); tid("kit-find").fill("zzqx"); ok(tid("kit-none").is_visible(), T + ": nothing found says so")
        # a mark and a name: words, another drawing, colours, movement; back and after a reload
        tid("kit-template").click(); tid("kit-find").fill("T004"); g.evaluate("__forge.set({frame:10})"); tid("kit-add-T004").click(); g.wait_for_function(MAIN + ".layers.some(l=>l.block?.scene==='kit')"); K = MAIN + ".layers.find(l=>l.block?.scene==='kit')"; ok(g.evaluate(MAIN + ".layers.length") == 2 and g.evaluate(K + ".inFrame") == 10, T + ": laid in at the playhead, over what was there"); ok(not g.evaluate("__forge.get().timeline.comps.some(c=>c.layers.some(l=>['image','video','sequence','painting'].includes(l.type)))"), T + ": all of it drawn by code")
        sheet(); tid("kit-things").wait_for(); was = at(g, 60); t = tid("kit-text-L2"); t.fill("متجر الورد" if ar else "Rose shop"); t.press("Enter"); g.wait_for_timeout(250); ok(("متجر الورد" if ar else "Rose shop") in g.evaluate(TXT), T + ": its words are rewritten"); tid("kit-swap-L1").click(); tid("kit-draw-find").fill("قلب" if ar else "heart"); tid("kit-draw-heart").click(); g.wait_for_timeout(250); ok(g.evaluate(K + ".block.ask.edits.L1.symbol") == "heart", T + ": another drawing in its place"); tid("kit-pal-6").click(); tid("kit-pro-2").click(); g.wait_for_timeout(300); ok(far(was, at(g, 60)) > 2, T + ": and it is seen", far(was, at(g, 60))); ok(fits(g), T + ": the panel fits"); g.shot("settings")
        g.evaluate("__forge.undo()"); ok(g.evaluate(K + ".block.ask.profile") == 0 and g.evaluate(K + ".block.ask.palette") == 6, T + ": one change, one step back"); g.evaluate("__forge.redo()"); g.wait_for_timeout(700); g.reload(wait_until="load"); g.wait_for_function("window.__forge"); ok(g.evaluate(K + ".block.ask.edits.L1.symbol") == "heart" and ("متجر الورد" if ar else "Rose shop") in g.evaluate(TXT), T + ": all there after a reload")
        # the middle phone's own screen; the other two stay
        g.evaluate("__forge.undo&&__forge.editTimeline(t=>{t.comps[0].layers.length=1});__forge.set({picked:null,frame:0})"); say("أضف قالب هواتف" if ar else "add a template with phones"); tid("kit-find").fill("T015"); tid("kit-add-T015").click(); g.wait_for_function(K); sheet(); tid("kit-things").wait_for(); others = "JSON.stringify(__forge.get().timeline.comps.filter(c=>/-L[12]-s$/.test(c.id)))"; o = g.evaluate(others); tid("kit-pic-L3").click(); tid("kit-file").set_input_files({"name": "screen.png", "mimeType": "image/png", "buffer": png(300, 640)}); g.wait_for_function(K + ".block.ask.edits?.L3?.picture", timeout=15000); g.wait_for_timeout(400); im = at(g, 60); mid = im.getpixel((im.width // 2, im.height * 30 // 100)); low = im.getpixel((im.width // 2, im.height * 65 // 100)); ok(mid[0] > 180 and mid[2] < 90 and low[2] > 180 and low[0] < 90, T + ": the picture is on the middle phone", (mid, low)); ok(g.evaluate(others) == o, T + ": the other two phones are as they were"); g.shot("phone")
        # numbers of the client's own
        g.evaluate("__forge.editTimeline(t=>{t.comps[0].layers.length=1});__forge.set({picked:null,frame:0})"); say("أضف قالب أعمدة" if ar else "add a template with columns"); tid("kit-find").fill("T025"); tid("kit-add-T025").click(); g.wait_for_function(K); sheet(); d = tid("kit-data"); d.fill("يناير، 120\nفبراير، 250000\nمارس،\nأبريل، -40" if ar else "Jan, 120\nFeb, 250000\nMar,\nApr, -40"); d.blur(); g.wait_for_timeout(400); ok(g.evaluate(K + ".block.ask.edits.L3.data.values") == [120, 250000, None, -40], T + ": a table with a gap and a number under zero", g.evaluate(K + ".block.ask.edits")); nums = g.evaluate("__forge.get().timeline.comps.find(c=>c.id.endsWith('-c')).layers.filter(l=>l.number).map(l=>l.number.value.keys.at(-1).v)"); ok(nums == [120, 250000, -40], T + ": the chart says those numbers", nums); d = tid("kit-data"); d.fill("hello"); d.blur(); ok(tid("kit-data-bad").is_visible() and g.evaluate(K + ".block.ask.edits.L3.data.values[1]") == 250000, T + ": what isn't numbers is said, and changes nothing"); g.shot("chart"); ok(not g.errs, T + ": no errors", g.errs); g.context.close()
    br.close()
print(f"v421: {'ALL OK' if not bad else str(len(bad)) + ' failed: ' + str(bad)}"); raise SystemExit(bool(bad))
