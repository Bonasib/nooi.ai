"""v422: the font list shows every sample in its own font from ONE picture; a font downloads only when it is picked. Port 8423 (SHOTS=dir)."""
import functools, http.server, os, sys, threading
from playwright.sync_api import sync_playwright
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); bad = []; SH = os.environ.get("SHOTS")
def ok(c, w, d=""):
    print(("  ok   " if c else "  FAIL ") + w + ("" if c else f"  -> {d}"), flush=True)
    if not c: bad.append(w)
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        try: super().do_GET()
        except (BrokenPipeError, ConnectionResetError): pass
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 8423), functools.partial(H, directory=R + "/public")); threading.Thread(target=srv.serve_forever, daemon=True).start()
CARDS = "[...document.querySelectorAll('.fontsheet .fontcard[data-v]')].filter(c=>c.dataset.v)"
with sync_playwright() as p:
    b = p.chromium.launch()
    for lang, w, h, gone in (("en", 1440, 900, False), ("ar", 390, 844, False), ("en", 1440, 900, True)):
        T = f"{lang} {w}" + (" without the picture" if gone else ""); pg = b.new_page(viewport={"width": w, "height": h}); req = []; errs = []
        pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("request", lambda r: req.append(r.url))
        pg.route(lambda u: u.startswith("http") and "127.0.0.1" not in u, lambda r: r.fulfill(status=200, body="", content_type="text/css") if "googleapis" in r.request.url else r.abort())
        if gone: pg.route("**/atlas422/**", lambda r: r.abort())
        pg.goto("http://127.0.0.1:8423/index.html"); pg.wait_for_function("typeof FNT422==='object'&&typeof renderAll==='function'"); pg.wait_for_timeout(1500)
        pg.evaluate("l=>{S.langAsked=true;S.lang=l;S.user={name:'T',method:'google'};AU.showAuth=false;renderAll()}", lang); pg.wait_for_timeout(600); req.clear()
        pg.evaluate("()=>{S.fcat='all';S.fq='';openFontSheet({get:()=>'',set:v=>{window.__f=v}})}"); pg.wait_for_timeout(900)
        fonts = lambda: [u for u in req if "fonts.g" in u]; n = pg.evaluate(CARDS + ".length"); cut = pg.evaluate(CARDS + ".filter(c=>c.querySelector('i.f422')).length")
        if gone:
            ok(cut < n and pg.evaluate(CARDS + ".slice(0,40).every(c=>c.querySelector('.fs').textContent.trim())"), T + ": the names are written as before", (cut, n)); ok(len(fonts()) >= 38, T + ": the fonts are asked for as before", len(fonts())); ok(not errs, T + ": no errors", errs); pg.close(); continue
        ok(n > 120 and cut >= n - 2, T + ": every sample is cut from the picture", (cut, n)); ok(not fonts(), T + ": no font downloaded to show the list", fonts()[:3]); ok(len([u for u in req if "atlas422" in u]) == 1, T + ": one picture, once")
        ok(pg.evaluate("Object.keys(FNT422.m).every(k=>FONTS.some(f=>f[0]===k))"), T + ": the picture has no font the list doesn't")
        ok(pg.evaluate(CARDS + ".every(c=>{const i=c.querySelector('i.f422');if(!i)return true;const a=i.getBoundingClientRect(),b=c.getBoundingClientRect();return a.width>20&&a.left>=b.left-1&&a.right<=b.right+1})"), T + ": no sample leaves its card")
        ok(pg.evaluate("(()=>{const i=document.querySelector('i.f422');return getComputedStyle(i).backgroundColor===getComputedStyle(i.closest('.fontcard')).color})()"), T + ": in the theme's colour")
        if SH: pg.screenshot(path=f"{SH}/v422-{lang}{w}.png")
        pg.fill("#fq", "lob"); pg.wait_for_timeout(700); ok(pg.evaluate(CARDS + ".length") == 1 and pg.evaluate("!!document.querySelector('.fontsheet i.f422')"), T + ": a search is drawn from it too")
        pg.click(".fontsheet .fontcard[data-v=Lobster]"); pg.wait_for_timeout(400); ok(pg.evaluate("window.__f") == "Lobster" and any("Lobster" in u for u in fonts()), T + ": the picked font downloads", fonts())
        req.clear(); pg.evaluate("()=>{S.fq='';openFontSheet({get:()=>'',set:()=>{},sample:'My own words'})}"); pg.wait_for_timeout(600)
        ok(not pg.evaluate("document.querySelector('.fontsheet i.f422')") and "My own words" in pg.inner_text(".fontsheet") and len(fonts()) > 20, T + ": your own words are still shown live", len(fonts()))
        ok(not errs, T + ": no errors", errs); pg.close()
    b.close()
print("v422: " + (f"{len(bad)} FAILED" if bad else "ALL OK")); sys.exit(1 if bad else 0)
