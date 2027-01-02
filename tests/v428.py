"""v428: drawing on the picture (fire, ice, chains, drawing by drawing), a drawn character that gets bones, and 3D characters that act. No server
needed. Port 8429. Run: python3 tests/v428.py   (ONLY=draw|hero, SIZE=ar1054|en1440|ar390, SHOTS=dir)"""
import functools, http.server, os, threading
from playwright.sync_api import sync_playwright
PORT = int(os.environ.get("PORT", "8429")); R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); bad = []; ONLY = os.environ.get("ONLY", ""); want = lambda k: not ONLY or k in ONLY.split(",")
def ok(c, w, d=""):
    print(("  ok   " if c else "  FAIL ") + w + ("" if c else f"  -> {d}"), flush=True)
    if not c: bad.append(w)
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        try: super().do_GET()
        except (BrokenPipeError, ConnectionResetError): pass
srv = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(H, directory=R + "/public")); threading.Thread(target=srv.serve_forever, daemon=True).start()
MAIN = "(()=>{const s=__forge.get();return s.timeline.comps.find(c=>c.id===s.timeline.main)})()"; D = MAIN + ".layers.find(l=>l.type==='drawing')"; HERO = MAIN + ".layers.find(l=>l.type==='world').things.find(t=>t.kind==='character')"
# the picture itself: how much of a spot is lit, and by what
SEEN = "([u,v,r])=>{const c=document.querySelector('.frame canvas'),o=new OffscreenCanvas(c.width,c.height),x=o.getContext('2d');x.drawImage(c,0,0);const n=Math.max(2,Math.round(r*c.width)),d=x.getImageData(Math.round(u*c.width-n/2),Math.round(v*c.height-n/2),n,n).data;let a=[0,0,0];for(let i=0;i<d.length;i+=4)for(let k=0;k<3;k++)a[k]+=d[i+k]/(d.length/4);return a.map(Math.round)}"
with sync_playwright() as p:
    br = p.chromium.launch(args=["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    for lang, w, h in (("ar", 1054, 761), ("en", 1440, 900), ("ar", 390, 844)):
        T = f"{lang}{w}"
        if os.environ.get("SIZE", T) != T: continue
        g = br.new_context(viewport={"width": w, "height": h}, has_touch=w < 500).new_page(); g.set_default_timeout(60000); errs = []; g.on("pageerror", lambda e, errs=errs: errs.append(str(e))); tid = g.get_by_test_id
        shot = lambda s: os.environ.get("SHOTS") and g.screenshot(path=f"{os.environ['SHOTS']}/v428-{T}-{s}.png"); fits = lambda: g.evaluate("document.documentElement.scrollWidth<=innerWidth+1&&[...document.querySelectorAll('.modal,.drawbar')].every(m=>m.scrollWidth<=m.clientWidth+1)")
        g.route("**/v1/config", lambda r: r.fulfill(json={})); g.goto(f"http://127.0.0.1:{PORT}/forge/index.html?lang={lang}&edit&shell=2", wait_until="load"); g.wait_for_function("window.__forge"); tid("say-words").wait_for()
        def film(): g.evaluate("()=>{__forge.editTimeline(t=>{const c=t.comps[0];c.width=1080;c.height=1080;c.fps=30;c.durationFrames=120;c.layers=[];t.audio=[];t.assets=[]});__forge.addLayer({type:'solid',color:'#101820'});__forge.set({picked:null,many:[],frame:0,playing:false})}")
        def tool(words):
            if w < 1200: g.locator("[data-testid=lib-open]").first.click()
            g.get_by_test_id("lib-search").fill(words); g.get_by_test_id("lib-search").press("Enter")
        def line(pts):  # shares of the picture
            b = tid("draw-on").bounding_box(); P = [(b["x"] + u * b["width"], b["y"] + v * b["height"]) for u, v in pts]; g.mouse.move(*P[0]); g.mouse.down()
            for q in P[1:]: g.mouse.move(*q, steps=8)
            g.mouse.up(); g.wait_for_timeout(60)
        sheet = lambda: w < 500 and tid("sheet-set").click()
        if want("draw"):
            film(); tool("ارسم" if lang == "ar" else "Draw"); tid("draw-bar").wait_for(); ok(fits(), T + ": the brushes fit"); sm = g.evaluate("[...document.querySelectorAll('.drawbar button')].filter(b=>b.offsetParent&&b.getBoundingClientRect().height<(innerWidth<500?36:28)).map(b=>b.outerHTML.slice(0,90))"); ok(not sm, T + ": they can be tapped", sm)
            tid("brush-fire").click(); line([(.2, .7), (.5, .72), (.8, .7)]); g.wait_for_function(D + "?.strokes.length===1"); s = g.evaluate(D + ".strokes[0]"); ok(s["brush"] == "fire" and abs(s["pts"][0] - 216) < 12 and len(s["pts"]) < 90, T + ": a line of fire where the hand went, in few points", (s["pts"][:3], len(s["pts"])))
            g.wait_for_timeout(900); a = g.evaluate(SEEN, [.5, .68, .2]); ok(a[0] > a[2] + 40, T + ": it burns on the picture", a); g.evaluate("__forge.set({frame:9})"); g.wait_for_timeout(700); b2 = g.evaluate(SEEN, [.5, .62, .04]); g.evaluate("__forge.set({frame:16})"); g.wait_for_timeout(700); ok(b2 != g.evaluate(SEEN, [.5, .62, .04]), T + ": and it moves"); g.evaluate("__forge.set({frame:0})")
            tid("brush-ice").click(); line([(.2, .3), (.5, .2), (.8, .3)]); tid("brush-chain").click(); line([(.2, .45), (.8, .5)]); g.wait_for_function(D + ".strokes.length===3"); g.wait_for_timeout(900); shot("brushes"); i = g.evaluate(SEEN, [.5, .2, .03]); ok(i[2] > i[0], T + ": ice is cold", i)
            tid("brush-rub").click(); line([(.5, .44), (.5, .52)]); g.wait_for_timeout(200); ok(g.evaluate(D + ".strokes.map(s=>s.brush)") == ["fire", "ice"], T + ": the rubber takes the one line it touched", g.evaluate(D + ".strokes.map(s=>s.brush)")); g.evaluate("__forge.undo()"); ok(g.evaluate(D + ".strokes.length") == 3, T + ": undo brings it back")
            tid("draw-done").click(); ok(tid("draw-bar").count() == 0 and g.evaluate("__forge.get().picked") == g.evaluate(D + ".id"), T + ": done: the drawing is picked")
            film(); tool("ارسم" if lang == "ar" else "Draw"); tid("draw-cells").click(); tid("draw-strip").wait_for(); line([(.2, .5), (.4, .5)]); tid("draw-next").click(); line([(.4, .5), (.6, .5)]); tid("draw-next").click(); tid("draw-again").click(); g.wait_for_timeout(200); c = g.evaluate(D + ".strokes.map(s=>[s.at,s.until])"); n = c[0][1]; ok(c == [[0, n], [n, 2 * n], [2 * n, 3 * n]], T + ": drawing by drawing, and the one before copied", c); ok(fits(), T + ": its strip fits"); shot("cells")
            g.evaluate("__forge.set({draw:null,frame:1})"); g.wait_for_timeout(700); l, r = g.evaluate(SEEN, [.3, .5, .012]), g.evaluate(SEEN, [.5, .5, .012]); ok(max(l) > 90 > max(r), T + ": only its own drawing is seen in its time", (l, r))
            film(); tool("ارسم" if lang == "ar" else "Draw"); tid("draw-char").click(); tid("draw-body").wait_for(); tid("brush-marker").click(); g.wait_for_timeout(200); J = g.evaluate("[...document.querySelectorAll('.drawon .body line')].map(l=>{const m=l.getScreenCTM(),q=(x,y)=>{const p=new DOMPoint(x,y).matrixTransform(m),b=document.querySelector('[data-testid=draw-on]').getBoundingClientRect();return[(p.x-b.x)/b.width,(p.y-b.y)/b.height]};return[q(l.x1.baseVal.value,l.y1.baseVal.value),q(l.x2.baseVal.value,l.y2.baseVal.value)]})")
            for a_, b_ in J: line([a_, b_])
            g.wait_for_function(f"{D}.strokes.length>={len(J) - 2}"); shot("body"); tid("draw-done").click(); ok(g.evaluate("!!__forge.get().note"), T + ": it says what comes next")
            sheet()
            tid("do-stand").click(); g.evaluate("__forge.set({frame:20})"); tid("do-win").click(); A = g.evaluate(D + ".rig.acts"); ok([(x["at"], x["pose"]) for x in A] == [(0, "stand"), (20, "win")], T + ": acts stand where the playhead stood", A); g.wait_for_timeout(1500); one = g.evaluate("(()=>{const c=document.querySelector('.frame canvas');return c.toDataURL().length})()"); g.evaluate("__forge.set({frame:60})"); g.wait_for_timeout(1500); ok(one != g.evaluate("document.querySelector('.frame canvas').toDataURL().length"), T + ": the drawn character moves"); shot("acts"); ok(fits(), T + ": the acts fit")
        if want("hero"):
            film(); tool("شخصيات" if lang == "ar" else "Characters"); tid("hero-fireking").wait_for(); g.wait_for_function("[...document.querySelectorAll('.heroes img')].every(i=>i.complete&&i.naturalWidth>100)"); ok(g.locator(".heroes .style").count() == 13 and fits(), T + ": the characters to choose from"); shot("heroes"); tid("hero-fireking").click(); g.wait_for_function(HERO); g.wait_for_timeout(4000); q = g.evaluate(SEEN, [.5, .45, .2]); ok(max(q) > 60, T + ": he stands in the picture", q)
            sheet(); g.evaluate("__forge.set({frame:15})"); tid("do-punch").click(); tid("feel-roar").click(); H_ = g.evaluate(HERO); ok([x["pose"] for x in H_["acts"]] == ["stand", "punch"] and H_["acts"][1].get("how") == "snap" and H_["moods"][-1]["mood"] == "roar", T + ": acts and feelings at the playhead", H_["acts"]); g.evaluate("document.querySelector('[data-testid=hands]').open=true"); tid("hands").locator("select").first.select_option("+chain"); th = g.evaluate(MAIN + ".layers.find(l=>l.type==='world').things.map(t=>[t.kind,t.held?.hand,t.on??null])"); ok(["chain", "right", None] in th and any(x[0] == "flames" and x[2] for x in th), T + ": a burning chain in his hand", th)
            g.evaluate("__forge.set({frame:19})"); g.wait_for_timeout(5000); shot("king"); ok(fits(), T + ": his settings fit"); n = g.evaluate(MAIN + ".layers.find(l=>l.type==='world').things.length"); tool("شخصيات" if lang == "ar" else "Characters"); tid("hero-icesmith").click(); g.wait_for_timeout(300); ok(g.evaluate(MAIN + ".layers.filter(l=>l.type==='world').length") == 1 and g.evaluate(MAIN + ".layers.find(l=>l.type==='world').things.length") == n + 1, T + ": the second one joins the same world")
            film(); tool("شخصيات" if lang == "ar" else "Characters"); tid("drawn-fire").click(); g.wait_for_function(D + "?.rig"); g.evaluate("__forge.set({frame:38})"); g.wait_for_timeout(2500); shot("drawn"); q = g.evaluate(SEEN, [.72, .6, .2]); ok(q[0] > q[2] + 15, T + ": the king of fire, drawn", q)
        ok(not errs, T + ": no errors on the page", errs[:3]); g.close()
    br.close()
print("FAILED " + str(len(bad)) if bad else "ALL PASS"); raise SystemExit(1 if bad else 0)
