"""v421: the first page of the motion studio: a live stage, nine examples that open as layers, the lab, nothing of the old poster.
Port 8422. Run: python3 tests/v421_home.py   (ONLY=ar1440|en1054|ar390|en768, SHOTS=dir)"""
import functools, http.server, os, threading
from playwright.sync_api import sync_playwright
PORT = int(os.environ.get("PORT", "8422")); R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); bad = []; ONLY = os.environ.get("ONLY", "")
def ok(c, w, d=""):
    print(("  ok   " if c else "  FAIL ") + w + ("" if c else f"  -> {d}"), flush=True)
    if not c: bad.append(w)
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        try: super().do_GET()
        except (BrokenPipeError, ConnectionResetError): pass
srv = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(H, directory=R + "/public")); threading.Thread(target=srv.serve_forever, daemon=True).start()
ST = "document.querySelector('[data-testid=stage]')"; LAYERS = "__forge.get().timeline.comps.reduce((n,c)=>n+c.layers.length,0)"
NINE = ["playground", "sound", "paper", "sprint", "kalima", "figures", "brand", "launch", "orbit"]
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    for lang, w, h in (("ar", 1440, 900), ("en", 1054, 761), ("ar", 390, 844), ("en", 768, 1024)):
        T = f"{lang}{w}"
        if ONLY and T not in ONLY.split(","): continue
        touch = w < 800; c = b.new_context(viewport={"width": w, "height": h}, has_touch=touch, is_mobile=w < 500); g = c.new_page(); errs = []; asked = []; paid = []
        g.on("pageerror", lambda e: errs.append(str(e))); g.on("request", lambda r: asked.append(r.url)); g.route("**/v1/**", lambda r: (r.request.method == "POST" and paid.append(r.request.url), r.fulfill(status=404, json={}))[1])
        shot = lambda n: os.environ.get("SHOTS") and g.screenshot(path=f"{os.environ['SHOTS']}/v421-{T}-{n}.png")
        g.goto(f"http://127.0.0.1:{PORT}/forge/index.html?lang={lang}"); g.get_by_test_id("home-prompt").wait_for(); wide = lambda: g.evaluate("(()=>{const h=document.querySelector('.home');return h.scrollWidth-h.clientWidth})()")
        g.wait_for_function(ST + ".dataset.live==='1'"); f0 = int(g.evaluate(ST + ".dataset.frame")); ok(20 <= f0 <= 140, T + ": the first frame of the stage is a whole one", f0); shot("top")
        ok("odzilla" not in g.evaluate("document.body.innerText + document.title") and not [u for u in asked if "word-" in u], T + ": nothing of the old poster, seen or asked for"); ok(wide() <= 0, T + ": nothing sticks out", wide())
        top = g.evaluate("[document.querySelector('.nh2').getBoundingClientRect().bottom, document.querySelector('.stage').getBoundingClientRect().top]"); ok(top[0] <= top[1] + 1, T + ": the header covers nothing", top)
        small = g.evaluate("[...document.querySelectorAll('.home button,.home a')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&(r.height<37.5||r.width<37.5)}).map(e=>e.className+'|'+(e.getAttribute('aria-label')||e.textContent).slice(0,20)+Math.round(e.getBoundingClientRect().width)+'x'+Math.round(e.getBoundingClientRect().height))"); ok(not small, T + ": everything can be tapped", small[:6])
        # the stage: title, colours, movement, speed, pause, reset
        g.get_by_test_id("home-prompt").fill("a film about the sea"); g.get_by_test_id("stage-title").fill("مرحباً"); g.get_by_test_id("move-1").click(); g.get_by_test_id("stage-colors").click(); g.get_by_test_id("stage-rate").click(); g.wait_for_timeout(300)
        ok(g.evaluate("getComputedStyle(document.querySelector('.stage')).backgroundColor") != "rgb(214, 199, 255)" and g.get_by_test_id("stage-rate").inner_text() == "1.5×", T + ": colours and speed change"); ok(g.get_by_test_id("home-prompt").input_value() == "a film about the sea", T + ": what is written in the box stays")
        g.get_by_test_id("stage-pause").click(); g.wait_for_timeout(250); a = g.evaluate(ST + ".dataset.frame"); g.wait_for_timeout(300); ok(a == g.evaluate(ST + ".dataset.frame"), T + ": paused is paused"); g.get_by_test_id("stage-pause").click()
        # an example is worn; the visitor's title stays; undo
        g.get_by_test_id("wear-orbit").scroll_into_view_if_needed(); g.get_by_test_id("wear-orbit").click(); g.wait_for_timeout(500); ok(g.get_by_test_id("stage-title").input_value() == "مرحباً" and ("مدار" if lang == "ar" else "Orbit") in g.get_by_test_id("target").inner_text(), T + ": an example is worn, the title stays"); shot("worn"); g.get_by_test_id("unwear").click(); ok(("ملعب" if lang == "ar" else "Playground") in g.get_by_test_id("target").inner_text(), T + ": and taken off")
        g.reload(); g.get_by_test_id("home-prompt").wait_for(); ok(g.get_by_test_id("stage-title").input_value() == "مرحباً" and g.get_by_test_id("home-prompt").input_value() == "a film about the sea", T + ": a reload keeps both"); g.get_by_test_id("stage-reset").click(); ok(g.get_by_test_id("stage-title").input_value() == "NOOI", T + ": reset"); g.get_by_test_id("home-prompt").fill("")
        # the nine: stills of real frames, one preview at a time, filters, favourites
        n = g.evaluate("document.querySelectorAll('.pcard').length"); ok(n == 9, T + ": nine examples", n); g.get_by_test_id("see-paper").scroll_into_view_if_needed()
        for k in ("paper", "sound"): g.get_by_test_id("see-" + k).tap() if touch else g.get_by_test_id("play-" + k).hover()
        g.wait_for_timeout(900); ok(g.evaluate("[...document.querySelectorAll('.pcard canvas')].map(c=>c.closest('.pcard').dataset.testid).join()") == "play-sound", T + ": one preview at a time"); ok(g.evaluate("document.querySelector('.pcard canvas').dataset.live") == "1", T + ": and it moves")
        g.locator("[data-testid=play-paper] .fav").click(); g.get_by_test_id("filter-fav").click(); ok(g.locator(".pcard").count() == 1, T + ": favourites"); g.get_by_test_id("filter-type").click(); ok(g.locator(".pcard").count() == 2, T + ": filters"); g.get_by_test_id("filter-all").click(); shot("examples")
        # the lab
        g.get_by_test_id("lab-find").scroll_into_view_if_needed(); g.get_by_test_id("lab-find").fill("مطر"); ok(g.get_by_test_id("alive-rain").count() == 1, T + ": an effect is found"); g.get_by_test_id("alive-rain").click(); g.wait_for_timeout(700); r = g.locator(".cmp").bounding_box(); g.mouse.click(r["x"] + r["width"] * 0.25, r["y"] + 20); ok(20 <= int(g.get_by_test_id("lab-split").input_value()) <= 30, T + ": the line is moved", g.get_by_test_id("lab-split").input_value()); shot("lab")
        g.get_by_test_id("lab-use").click(); g.wait_for_function("window.__forge&&document.querySelector('.tab-motion')"); ok(g.evaluate("__forge.get().timeline.comps[0].layers.map(l=>l.type).join()") == "image,code", T + ": the effect opens in the editor with its background")
        # every example opens as layers of its own
        for k in (NINE if w in (1440, 390) else NINE[2:6:3]):
            g.get_by_test_id("home").click(); q = g.get_by_test_id("open-" + k); q.scroll_into_view_if_needed(); q.click(); g.wait_for_function("k=>document.querySelector('.tab-motion')&&__forge.get().timeline.comps[0].layers[0]?.block?.ask.play===k", arg=k); m = g.evaluate(LAYERS); assets = g.evaluate("__forge.get().timeline.assets.length"); ok(m > 8 and assets == 0, f"{T}: {k} opens as {m} layers, no picture of it", assets)
        g.evaluate("(()=>{const s=__forge.get();__forge.set({playing:false,picked:s.timeline.comps[0].layers[0].id})})()")
        if w > 800:
            g.get_by_test_id("play-title").fill("بداية" if lang == "ar" else "Begin"); g.get_by_test_id("play-title").press("Enter"); g.wait_for_timeout(250); word = "بداية" if lang == "ar" else "Begin"; has = lambda: g.evaluate("w=>__forge.get().timeline.comps.some(c=>c.layers.some(l=>l.text===w))", word); ok(has(), T + ": the title is changed in the editor"); g.evaluate("__forge.undo()"); ok(not has(), T + ": undo brings the old one"); shot("editor")
        ok(not paid, T + ": nothing was sent to an engine", paid[:3]); ok(not errs, T + ": no page errors", errs[:3]); c.close()
    b.close()
srv.shutdown(); print("FAILED " + str(len(bad)) + ": " + " | ".join(bad) if bad else "ALL OK"); raise SystemExit(1 if bad else 0)
