"""v411: a film taken apart into elements (a layer each, with keys), and what the second look at the studio found: the same clip at two moments in an export,
an honest answer when a change by words didn't come out, what is kept after a failure, typed colours, projects with pictures, a phone's preview.
Port 8411. Run: python3 tests/v411.py (ONLY=apart|hard|filmed|say|small, SHOTS=dir)"""
import functools, http.server, json, os, subprocess, sys, tempfile, threading
from playwright.sync_api import sync_playwright
PORT = int(os.environ.get("PORT", "8411")); R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); bad = []; TMP = tempfile.mkdtemp(prefix="nooi-411-"); ONLY = os.environ.get("ONLY", ""); SHOTS = os.environ.get("SHOTS")
def ok(c, w, d=""):
    print(("  ok   " if c else "  FAIL ") + w + ("" if c else f"  -> {d}"), flush=True)
    if not c: bad.append(w)
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(H, directory=R + "/public")); threading.Thread(target=srv.serve_forever, daemon=True).start()
def ff(*a): subprocess.run(["ffmpeg", "-v", "error", "-y", *a], check=True)
VP = ("-c:v", "libvpx", "-b:v", "3M", "-pix_fmt", "yuv420p")
# drawn: a red box goes right, a yellow circle comes at 1 s and a white bar goes at 1.5 s, on dark blue
DRAWN = f"{TMP}/drawn.webm"; ff("-f", "lavfi", "-i", "color=0x101840:s=640x360:r=24:d=2", "-f", "lavfi", "-i", "color=0xe03030:s=120x80:r=24:d=2", "-f", "lavfi", "-i", "color=white:s=300x24:r=24:d=2",
  "-filter_complex", "[0][1]overlay=x='60+160*t':y=140[a];[a][2]overlay=x=170:y=300:enable='lt(t,1.5)'[b];[b]format=rgba,geq=r='if(gte(T,1)*lt(hypot(X-520,Y-80),40),250,r(X,Y))':g='if(gte(T,1)*lt(hypot(X-520,Y-80),40),210,g(X,Y))':b='if(gte(T,1)*lt(hypot(X-520,Y-80),40),40,b(X,Y))'", *VP, DRAWN)
# the hard ones, drawn by code: dark cards on dark with a sentence typed letter by letter, a photo that flies in blurred, a tiny textured thing
HARD = f"{TMP}/hard.webm"; ff("-f", "lavfi", "-i", "color=0x0e0f12:s=640x360:r=30000/1001:d=1.5", "-f", "lavfi", "-i", "color=0x1f2127:s=220x120:r=30000/1001:d=1.5", "-f", "lavfi", "-i", "color=0x2a2636:s=180x90:r=30000/1001:d=1.5", "-f", "lavfi", "-i", "mandelbrot=s=140x100:r=30000/1001:start_scale=2:end_scale=2", "-f", "lavfi", "-i", "mandelbrot=s=16x16:r=30000/1001:start_scale=0.4:end_scale=0.4",
  "-filter_complex", "[0][1]overlay=x=40:y=40[a];[a][2]overlay=x='400-60*t':y=220[b];[3]trim=duration=1.5,gblur=sigma=5:enable='lt(t,0.35)'[ph];[b][ph]overlay=x='-140+300*min(t,1)':y=200:shortest=1[c];[c][4]overlay=x=600:y=20:shortest=1[d];[d]" + ",".join(f"drawtext=text='{ch}':x={60 + i * 17}:y=84:fontsize=28:fontcolor=white:enable='gte(t,{i * 0.09:.2f})'" for i, ch in enumerate("typedline")), *VP, HARD)
FILMED = f"{TMP}/filmed.webm"; ff("-f", "lavfi", "-i", "mandelbrot=s=320x180:r=8:start_scale=2:end_scale=1:end_pts=20", "-t", "1", *VP, FILMED)
C = "__forge.get().timeline.comps.find(c=>c.id===__forge.get().comp)"
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    def page(lang="ar", size=(1280, 800), cfg=None, llm=None, query="?edit"):
        ctx = b.new_context(viewport={"width": size[0], "height": size[1]}, locale=lang, accept_downloads=True); pg = ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("console", lambda m: os.environ.get("LOG") and print("   ·", m.text[:300], flush=True))
        def site(r):
            u = r.request.url.split("/v1/")[1]
            if u.startswith("config"): return r.fulfill(json=cfg or {})
            if u == "llm/json" and llm: return llm(r)
            return r.fulfill(status=404, json={"error": "off"})
        ctx.route("**/v1/**", site); ctx.route("**/forge-api/**", lambda r: r.fulfill(status=404, body=""))
        ctx.add_init_script(f"localStorage.setItem('forge.lang','{lang}')"); pg.goto(f"http://127.0.0.1:{PORT}/forge/{query}"); pg.wait_for_function("window.__forge"); return ctx, pg, errs
    def snap(pg, n):
        if SHOTS: os.makedirs(SHOTS, exist_ok=True); pg.screenshot(path=f"{SHOTS}/{n}.png")
    def apart(pg, f):
        pg.get_by_test_id("add-elements").click(); pg.get_by_test_id("el-input").set_input_files(f); pg.wait_for_function("!document.querySelector('[data-testid=el-go]').disabled"); pg.get_by_test_id("el-go").click()
    def report(pg, most=60):
        said = ""
        try:
            h = pg.wait_for_function("document.querySelector('[data-testid=el-report]')?1:(document.querySelector('.note.bad')?.textContent||0)", timeout=most * 1000).json_value(); said = h if isinstance(h, str) else ""
            if said: raise RuntimeError(said)
        except Exception as e: snap(pg, "stuck"); print("  stuck at:", said, str(e)[:200], pg.evaluate("document.querySelector('.note')?.textContent+' | '+document.querySelector('[data-testid=el-step]')?.textContent"), flush=True); raise SystemExit(1)
    if ONLY in ("", "apart"):
        ctx, pg, errs = page(); apart(pg, DRAWN); report(pg); snap(pg, "apart"); alike = float(pg.get_by_test_id("el-alike").inner_text().strip("\u2066\u2069% "))
        L = pg.evaluate(C + ".layers.map(l=>({n:l.name,t:l.type,s:l.shape,a:l.inFrame,b:l.outFrame,f:l.fill,p:l.transform.position}))"); byc = lambda w: next((l for l in L if w in l["n"]), None)
        ok(alike > 97, "a drawn film taken apart looks like itself", alike); ok(len(L) == 4, "ground, box, bar and circle: a layer each", L)
        red, yel, wh = byc("أحمر"), byc("أصفر"), byc("أبيض"); ok(bool(red and yel and wh), "called by what they are and their colour, in Arabic", [l["n"] for l in L])
        if red and yel and wh:
            ok(yel["s"] == "ellipse" and abs(yel["a"] - 24) <= 1, "the circle is a circle and comes on its frame", yel); ok(abs(wh["b"] - 36) <= 1, "the bar goes on its frame", wh); k = red["p"].get("keys") if isinstance(red["p"], dict) else None
            ok(bool(k) and len(k) <= 4 and k[-1]["v"][0] - k[0]["v"][0] > 0.4, "the box moves by a few keys", red["p"])
        ok(float(pg.get_by_test_id("el-things").inner_text().strip("\u2066\u2069% ")) > 85, "and where its elements are", pg.get_by_test_id("el-things").inner_text()); ok(pg.get_by_test_id("el-missing").inner_text().strip() == "0", "nothing left undrawn", pg.get_by_test_id("el-missing").inner_text())
        pg.get_by_test_id("el-open").click(); ok(pg.locator("[data-testid=el-report]").count() == 0, "and the timeline is there"); snap(pg, "apart-timeline"); ok(not errs, "no errors", errs); ctx.close()
    if ONLY in ("", "apart", "hard"):
        ctx, pg, errs = page(); apart(pg, HARD); report(pg, 150); snap(pg, "hard"); T = "__forge.get().timeline"; n = pg.evaluate(C + ".layers.length"); t = pg.evaluate(C + ".layers.map(l=>({n:l.name,t:l.type,s:l.shape,a:l.inFrame,b:l.outFrame,size:l.size,f:l.fill}))"); things = float(pg.get_by_test_id("el-things").inner_text().strip("\u2066\u2069% ")); ok(n < 20, "a hard film: few layers, not a heap", n); ok(things > 80, "like the film where its elements are", (things, t)); ok(pg.get_by_test_id("el-missing").inner_text().strip() in ("0", "1"), "nothing much left undrawn", pg.get_by_test_id("el-missing").inner_text())
        ok(sum(1 for l in t if l["t"] == "shape" and l["s"] == "rect" and l["b"] - l["a"] >= 34) >= 2, "the dark cards are boxes that stand to the end", t); sizes = pg.evaluate(T + ".assets.filter(a=>a.kind==='painting').map(a=>[a.width,a.height])"); ok(sizes and all(min(q) >= 16 for q in sizes), "what is painted has a size the project takes", sizes)
        # what the project can't take is said in the client's language, and nothing is lost
        before = pg.evaluate(C + ".layers.length"); said = pg.evaluate("(()=>{const f=__forge;f.editTimeline(t=>{const c=t.comps.find(x=>x.id===f.get().comp);for(let i=0;i<520;i++)c.layers.push({...structuredClone(c.layers[0]),id:'z'+i});});return f.get().note.text})()"); ok("500" in said and "Too" not in said and "array" not in said, "too many layers: said in Arabic", said); ok(pg.evaluate(C + ".layers.length") == before, "and nothing was changed"); ok(not errs, "no errors", errs); ctx.close()
    if ONLY in ("", "filmed"):
        ctx, pg, errs = page("en"); apart(pg, FILMED); report(pg, 90); alike = float(pg.get_by_test_id("el-alike").inner_text().strip("% ")); t = pg.evaluate(C + ".layers.map(l=>l.type+':'+l.name)"); ok(alike > 85 and any(x.startswith("painting") for x in t), "a filmed shot is painted, as a layer", (alike, t)); snap(pg, "filmed"); ok(not errs, "no errors", errs); ctx.close()
    if ONLY in ("", "say"):
        state = {"n": 0, "judge": False}
        def llm(r):
            q = r.request.post_data_json; state["n"] += 1
            if q.get("task") == "was it done": state["pics"] = len(q.get("images", [])); return r.fulfill(json={"done": state["judge"], "why": "" if state["judge"] else "يظهر مستطيل بني، لا فنجان"})
            return r.fulfill(json={"say": "وضعت فنجان قهوة", "do": [{"op": "create_layer", "layer": {"id": f"cup{state['n']}", "type": "shape", "shape": "rect", "size": [300, 300], "fill": "#7a4a2b", "outFrame": 180}}]})
        ctx, pg, errs = page(llm=llm, cfg={"llm": {"on": True}}); pg.wait_for_function("__forge.get().siteText===true"); pg.evaluate("__forge.addLayer({type:'text',id:'t',text:'قهوتك',size:120})"); n = pg.evaluate(C + ".layers.length"); pg.get_by_test_id("add-vibe").click()
        def say(w): pg.get_by_test_id("vibe-words").fill(w); pg.get_by_test_id("vibe-go").click(); pg.wait_for_function("(k=>k.length&&!/أكتب الحركة/.test(k[k.length-1].textContent))([...document.querySelectorAll('[data-testid=vibe-log] .it')])", timeout=40000); return pg.locator("[data-testid=vibe-log] .it").last.inner_text()
        said = say("ضع مكان الزر فنجان قهوة يتصاعد منه البخار"); ok("لم أستطع" in said and pg.evaluate(C + ".layers.length") == n, "a brown box is not a cup: said so, and nothing is changed", said); ok(state.get("pics") == 1, "the pictures before and after were looked at"); snap(pg, "say")
        pg.get_by_test_id("vibe-anyway").click(); ok(pg.evaluate(C + ".layers.length") == n + 1, "what came out can still be taken"); state["judge"] = True; said = say("أضف فنجان قهوة آخر كبيراً يدور في المنتصف"); ok("لم أستطع" not in said and pg.evaluate(C + ".layers.length") == n + 2, "a change that is right is laid in", said); ok(not errs, "no errors", errs); ctx.close()
    if ONLY in ("", "small"):
        ctx, pg, errs = page(); pg.locator("input[data-testid=file]").set_input_files(DRAWN); pg.wait_for_function(C + ".layers.length===1")
        pg.evaluate("""()=>{const f=__forge;f.editTimeline(t=>{const c=t.comps.find(x=>x.id===t.main),l=c.layers[0];c.width=320;c.height=180;c.durationFrames=20;const q=structuredClone(l);q.id='again';l.inFrame=q.inFrame=0;l.outFrame=q.outFrame=20;l.start=0;q.start=-12;q.transform={...q.transform,position:[0.75,0.5],scale:[0.4,0.4]};c.layers.push(q);});f.set({name:'مقطعان'})}""")
        pg.get_by_test_id("export").click(); w = pg.locator("[role=dialog], .modal").first; ok("320 × 180" in w.inner_text().replace("\u2066", "").replace("\u2069", ""), "the size reads width first in Arabic", w.inner_text()[:200]); ok("\u2066320" in w.inner_text() or pg.evaluate("[...document.querySelectorAll('option,button')].some(o=>o.textContent.includes('\u2066320'))"), "and is kept from left to right"); pg.get_by_test_id("go").click()
        try: pg.get_by_test_id("made").wait_for(timeout=60000); good = True
        except Exception: good = False
        ok(good, "the same clip at two moments: exported", pg.locator(".note.bad").all_inner_texts()); snap(pg, "export"); pg.keyboard.press("Escape"); pg.evaluate("__forge.set({export:false,picked:null})")
        pg.evaluate("__forge.addLayer({type:'solid',id:'s',color:'#112233'})"); pg.evaluate("__forge.set({picked:'s'})"); h = pg.get_by_test_id("hex").first; h.fill("#c60"); h.press("Enter"); ok(pg.evaluate(C + ".layers.find(l=>l.id==='s').color") == "#cc6600", "a colour's code can be typed", pg.evaluate(C + ".layers.find(l=>l.id==='s').color"))
        pg.wait_for_timeout(1800); pg.get_by_test_id("projects").click(); pg.wait_for_selector("[data-testid=doc]"); ok(pg.locator("img.doc-th").count() == 1 and pg.evaluate("document.querySelector('img.doc-th').naturalWidth") > 40, "the list of projects has pictures"); snap(pg, "projects"); ok(not errs, "no errors", errs); ctx.close()
        # after a failure everything written is still in the box
        ctx, pg, errs = page(llm=lambda r: r.fulfill(status=502, json={"error": "x"}), query="", cfg={"llm": {"on": True}}); pg.get_by_test_id("home-prompt").fill("إعلان مقهى جديد في الرياض"); pg.get_by_test_id("home-make").click(); pg.wait_for_function("__forge.get().tab==='director'"); pg.wait_for_function("__forge.get().siteText===true")
        if pg.locator("[data-testid=direct-bad]").count() == 0 and pg.get_by_test_id("direct").is_enabled(): pg.get_by_test_id("direct").click(timeout=3000) if pg.get_by_test_id("direct").is_enabled() else None
        pg.wait_for_selector("[data-testid=direct-bad]", timeout=30000); said = pg.get_by_test_id("direct-bad").inner_text(); ok("محفوظ" in said and not any("a" <= c <= "z" for c in said), "a failure stays on the page, in Arabic", said); pg.get_by_test_id("home").click(); ok(pg.get_by_test_id("home-prompt").input_value() == "إعلان مقهى جديد في الرياض", "and the words are still in the box"); ctx.close()
        ctx, pg, errs = page(size=(390, 844)); pg.evaluate("__forge.addLayer({type:'text',id:'t',text:'مرحبا',size:160})"); pg.wait_for_timeout(500); r = pg.evaluate("(()=>{const r=document.querySelector('canvas[data-testid=canvas]').getBoundingClientRect();return [r.height/innerHeight,document.documentElement.scrollWidth]})()"); ok(r[0] >= 0.38, "on a phone the film has the biggest part of the screen", r); ok(r[1] <= 390, "nothing sideways", r); snap(pg, "phone"); ctx.close()
    b.close()
print("FAILED: " + "; ".join(bad) if bad else "v411: all good"); sys.exit(1 if bad else 0)
