"""v416: the motion studio (/forge) — everything reacts to the rhythm, a frame is broken into its elements, generated video stands in the
motion, and a website's link becomes a marketing plan whose films are made. Engines and the text AI are stood in. Port 8416.
Run: python3 tests/v416.py   (ONLY=rhythm|units|make|market|music, SHOTS=dir)"""
import functools, http.server, io, json, os, threading
from playwright.sync_api import sync_playwright
from PIL import Image, ImageChops, ImageStat
PORT = int(os.environ.get("PORT", "8416")); R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); bad = []; ONLY = os.environ.get("ONLY", "")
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
    g.T = f"{lang}{size[0]}"; g.shot = lambda s: os.environ.get("SHOTS") and g.screenshot(path=f"{os.environ['SHOTS']}/v416-{g.T}-{s}.png"); return g
def pic(g): return Image.open(io.BytesIO(g.locator(".frame canvas").first.screenshot())).convert("RGB").resize((160, 160))
def far(a, b): return sum(ImageStat.Stat(ImageChops.difference(a, b)).mean)
def at(g, f): g.evaluate("f=>__forge.set({frame:f,playing:false})", f); g.wait_for_timeout(260); return pic(g)
def fits(g): return g.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
def project(g):   # words, a shape, a line and a ground, in an empty project
    g.evaluate("""()=>{const a=__forge.addLayer;__forge.editTimeline(t=>{const c=t.comps[0];c.durationFrames=120;c.width=1080;c.height=1080;});a({type:'solid',color:'#101418'});a({type:'text',text:'RHYTHM',size:200,color:'#ffffff',transform:{position:[.5,.3]}});a({type:'shape',shape:'star',size:[300,300],fill:'#ff3d6e',transform:{position:[.3,.68]}});a({type:'shape',shape:'ellipse',size:[240,240],stroke:'#36d1ff',strokeWidth:14,transform:{position:[.72,.68]}});__forge.set({picked:null,frame:0})}""")
with sync_playwright() as p:
    br = p.chromium.launch(args=["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    for lang, size in (("en", (1054, 761)), ("ar", (390, 844))):
        if not want("rhythm"): break
        g = page(br, lang, size); T = g.T; g.goto(f"http://127.0.0.1:{PORT}/forge/index.html?lang={lang}&edit", wait_until="load"); g.wait_for_function("window.__forge"); project(g); g.wait_for_timeout(500)
        calm = [at(g, f) for f in (30, 37, 45)]; g.get_by_test_id("add-rhythm").click(); ok(g.get_by_test_id("rh-none").is_visible(), T + ": without music it says so and offers to make one"); g.get_by_test_id("rh-music-house").click(); g.get_by_test_id("rh-heard").wait_for(timeout=40000)
        r = g.evaluate("(()=>{const r=__forge.get().timeline.rhythm;return [r.bpm,r.beats.slice(0,3),r.bass.length,r.hits.length]})()"); ok(r[0] > 60 and r[1][0] == 0 and r[2] > 100, T + ": the music is heard and kept", r)
        g.get_by_test_id("rh-strong").click(); g.evaluate("__forge.set({playing:false})"); k = g.evaluate(MAIN + ".layers.map(l=>(l.react||[]).map(r=>r.kind))"); ok(k[0] == [] and all(k[1:]), T + ": every thing got what suits it, the ground stays calm", k)
        beat = [f for f in range(0, 100)]; now = [at(g, f) for f in (30, 37, 45)]; ok(far(now[0], calm[0]) + far(now[1], calm[1]) > 6 and far(now[0], now[1]) > 3, T + ": and it is seen: the picture moves with the sound", [far(now[0], calm[0]), far(now[0], now[1])]); g.shot("strong")
        g.get_by_test_id("rh-off").click(); ok(g.evaluate(MAIN + ".layers.every(l=>!l.react)"), T + ": one touch takes all of it away"); still = at(g, 30); g.get_by_test_id("rh-close").click()   # the same room as before: on a phone the panel changes the preview's size
        for _ in range(12):   # a message may still lie over the picture
            if far(still, calm[0]) < 1.5: break
            g.wait_for_timeout(600); still = pic(g)
        ok(far(still, calm[0]) < 1.5, T + ": and the film is as it was", far(still, calm[0]))
        g.get_by_test_id("add-rhythm").click(); g.evaluate("__forge.set({picked:" + MAIN + ".layers[2].id})")
        for kind in ("twist", "texture", "shape"): g.get_by_test_id("rhythm").get_by_test_id("react-" + kind).click()
        ok([x["kind"] for x in g.evaluate(MAIN + ".layers[2].react")] == ["twist", "texture", "shape"] and g.locator(".rhythm .rline").count() == 3, T + ": a picked layer does what it is told"); ok(far(at(g, 31), calm[0]) > 0.6, T + ": and only it changes"); g.shot("layer"); ok(fits(g), T + ": nothing is wider than the screen")
        ok(g.evaluate("""()=>{const o=[...document.querySelectorAll('.rhythm button,.rhythm select,.rhythm input')].filter(e=>{const r=e.getBoundingClientRect(),q=document.querySelector('.rhythm').getBoundingClientRect();return r.width&&(r.left<q.left-1||r.right>q.right+1)});return o.length}""") == 0, T + ": everything stands inside the panel"); ok(not g.errs, T + ": no errors", g.errs); g.context.close()
    if want("units"):
        g = page(br, "en", (1054, 761)); T = g.T + " units"; g.goto(f"http://127.0.0.1:{PORT}/forge/index.html?lang=en&edit", wait_until="load"); g.wait_for_function("window.__forge"); project(g); g.wait_for_timeout(400); before = at(g, 20); g.get_by_test_id("add-rhythm").click(); g.get_by_test_id("rh-frame").click()
        g.wait_for_function("__forge.get().comp!==__forge.get().timeline.main", timeout=150000); g.wait_for_timeout(700); l = g.evaluate(COMP + ".layers.map(l=>[l.type,l.name])"); ok(len(l) >= 4, T + ": the frame is its elements now, each a layer", l); ok(far(pic(g), before) < 9, T + ": together they look like the frame", far(pic(g), before)); g.shot("inside")
        n = len(l); g.evaluate("__forge.addLayer({type:'shape',shape:'heart',size:[200,200],fill:'#c1ff72'})"); g.get_by_test_id("rh-up").click(); ok(g.evaluate("__forge.get().comp===__forge.get().timeline.main") and g.evaluate("__forge.get().timeline.comps.some(c=>c.layers.length===%d)" % (n + 1)), T + ": a new element can be added among them"); ok(not g.errs, T + ": no errors", g.errs); g.context.close()
    if want("make"):
        import subprocess, tempfile
        tmp = tempfile.mkdtemp(); film = tmp + "/c.webm"; subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "testsrc2=s=360x360:r=24:d=2", "-c:v", "libvpx-vp9", "-b:v", "400k", film], check=True); data = open(film, "rb").read()
        for lang, size in (("en", (1054, 761)), ("ar", (390, 844))):
            g = page(br, lang, size); T = g.T + " make"; sent = []; done = {"v": False}
            g.route("**/v1/config", lambda r: r.fulfill(json={"llm": {"on": True}, "registry": {"seedance": {"kind": "video", "name": "Seedance"}}})); g.route("**/v1/jobs/quote", lambda r: r.fulfill(json={"cost": 41}))
            def jobs(r): sent.append(r.request.post_data_json); r.fulfill(json={"id": "j%d" % len(sent), "status": "queued"})
            g.route("**/v1/jobs", jobs); g.route("**/v1/jobs/live**", lambda r: r.fulfill(json={"jobs": {i: ({"id": i, "status": "done", "url": "/media/c.webm"} if done["v"] else {"id": i, "status": "rendering", "progress": 30}) for i in r.request.url.split("ids=")[1].split(",")}})); g.route("**/media/c.webm", lambda r: r.fulfill(body=data, content_type="video/webm")); g.route("**/v1/uploads", lambda r: r.fulfill(json={"url": "/media/up.jpg"}))
            g.goto(f"http://127.0.0.1:{PORT}/forge/index.html?lang={lang}&edit", wait_until="load"); g.wait_for_function("window.__forge"); project(g); g.evaluate("__forge.set({picked:" + MAIN + ".layers[1].id})"); g.get_by_test_id("add-make").click(); go = g.get_by_test_id("mv-go"); g.wait_for_function("/41/.test(document.querySelector('[data-testid=mv-go]').textContent)")
            ok(go.is_disabled() and not sent, T + ": the price is there first, and nothing is sent without words"); g.get_by_test_id("mv-prompt").fill("waves on a beach" if lang == "en" else "أمواج على الشاطئ"); g.shot("make"); ok(fits(g), T + ": nothing is wider than the screen"); go.click(); g.wait_for_function("!document.querySelector('[data-testid=make-dialog]')"); ok(len(sent) == 1 and sent[0]["kind"] == "video" and sent[0]["aspect"] == "1:1" and sent[0]["dur"] == 5, T + ": one job, in the film's shape", sent)
            g.reload(wait_until="load"); g.wait_for_function("window.__forge"); g.get_by_test_id("add-make").click(); ok(g.get_by_test_id("mv-list").locator("li").count() == 1, T + ": after a reload it is still being made"); done["v"] = True
            g.wait_for_function(MAIN + ".layers.some(l=>l.type==='video')", timeout=30000); l = g.evaluate(MAIN + ".layers"); v = next(x for x in l if x["type"] == "video"); ok(v.get("mask", {}).get("layer") == l[1]["id"] and len(sent) == 1, T + ": the clip came by itself and plays inside the words", v)
            g.keyboard.press("Escape"); g.evaluate("__forge.set({picked:null})"); g.wait_for_timeout(900); im = at(g, 12); px = [im.getpixel((x, 48)) for x in range(30, 130)]; ok(len({tuple(c // 64 for c in q) for q in px}) > 4, T + ": its colours are seen in the letters", len(set(px))); g.shot("inside-words")
            g.evaluate("""()=>{const t=__forge.get().timeline,v=t.comps[0].layers.find(l=>l.type==='video');__forge.run([{op:'update_layer',layer:v.id,set:{react:[{kind:'near',to:'bass'}]}}])}"""); ok(not g.errs, T + ": and it follows the rhythm like any layer, no errors", g.errs); g.context.close()
    if want("market"):
        PLAN = {"brand": {"name": "Tin", "summary": "Clay cups made by hand in Jeddah.", "audience": "Coffee people", "tone": "warm", "promise": ""}, "goal": "More orders", "found": [{"what": "The price is clear", "fix": "", "good": True}, {"what": "No delivery time", "fix": "Write it beside the price", "good": False}], "channels": [{"name": "Instagram", "why": "Pictures sell cups"}], "products": [{"name": "Clay mug", "line": "Made by hand", "price": "129 SAR", "why": "A gift", "pic": 0}], "films": [{"kind": "product", "title": "A mug for your morning", "why": "", "brief": "A hand lifts the clay mug. 129 SAR. Order now.", "steps": [], "seconds": 15, "aspect": "9:16", "pics": [0]}, {"kind": "tutorial", "title": "How to care for it", "why": "", "brief": "It lasts for years.", "steps": ["Rinse it", "Dry it"], "seconds": 20, "aspect": "16:9", "pics": []}], "posts": [{"day": 3, "platform": "Instagram", "format": "reel", "title": "New", "caption": "Our clay mug", "cta": "Order", "tags": ["#clay"]}]}
        b = io.BytesIO(); Image.new("RGB", (300, 300), (181, 83, 42)).save(b, "PNG")
        for lang, size in (("en", (1054, 761)), ("ar", (390, 844))):
            g = page(br, lang, size); T = g.T + " market"; asked = []
            g.route("**/v1/config", lambda r: r.fulfill(json={"llm": {"on": True}, "registry": {}})); g.route("**/v1/market416/read", lambda r: (asked.append(r.request.post_data_json), r.fulfill(json={"id": "s1", "url": "https://tin.example/", "title": "Tin | clay cups", "description": "Clay cups made by hand", "colors": ["#b5532a", "#f3e6d8"], "icon": True, "pages": [{"url": "a", "title": "x"}], "pics": [{"alt": "Clay mug"}], "products": [{"name": "Clay mug", "price": "129 SAR", "pic": 0}], "price": 2, "ready": True}))); g.route("**/v1/market416/plan", lambda r: r.fulfill(json=PLAN)); g.route("**/v1/market416/picture/**", lambda r: r.fulfill(body=b.getvalue(), content_type="image/png"))
            prompts = []; g.route("**/v1/llm/json", lambda r: (prompts.append(r.request.post_data_json["prompt"]), r.fulfill(status=503, json={"error": "no"})))
            g.goto(f"http://127.0.0.1:{PORT}/forge/index.html?lang={lang}", wait_until="load"); g.get_by_test_id("home-prompt").fill("حلل موقعي tin.example" if lang == "ar" else "tin.example"); g.wait_for_timeout(200); g.get_by_test_id("home-make").click(); g.get_by_test_id("mk-site").wait_for(timeout=15000); ok(asked and asked[0]["url"] == "tin.example", T + ": a link in the box is read as a website", asked)
            plan = g.get_by_test_id("mk-plan"); ok("2" in plan.inner_text(), T + ": the plan says its price first", plan.inner_text()); plan.click(); g.get_by_test_id("mk-film-1").wait_for(); g.wait_for_timeout(400); g.shot("plan"); ok(fits(g), T + ": nothing is wider than the screen"); ok(g.get_by_test_id("mk-film-0").locator("img").count() == 1 and g.get_by_test_id("mk-film-1").locator("li").count() == 2, T + ": films with the site's pictures, lessons with their steps")
            g.reload(wait_until="load"); g.wait_for_function("window.__forge?.get().market?.plan"); ok(True, T + ": the plan is kept after a reload"); g.evaluate("sessionStorage.setItem('forge.in','1');__forge.set({tab:'market'})")
            if g.get_by_test_id("home-edit").count(): g.get_by_test_id("home-edit").click()
            g.get_by_test_id("mk-make-0").click(); g.wait_for_function("__forge.get().tab==='director'&&__forge.get().brief", timeout=20000); s0 = g.evaluate("(()=>{const s=__forge.get();return [s.brief.words,s.brief.pics.length,s.brief.seconds,s.brief.aspect,s.brands.find(x=>x.id===s.brand)?.name,s.brands[0].colors]})()"); ok("129 SAR" in s0[0] and s0[1:5] == [1, 15, "9:16", "Tin"] and "#b5532a" in s0[5], T + ": a film starts with the site's words, picture, name and colours", s0); g.wait_for_timeout(1500); ok(prompts, T + ": and the director is writing it"); ok(not g.errs, T + ": no errors", g.errs); g.context.close()
    if want("music"):
        import wave, struct, math, tempfile
        song = tempfile.mkdtemp() + "/my song.wav"; w = wave.open(song, "wb"); w.setnchannels(1); w.setsampwidth(2); w.setframerate(16000)   # a thud twice a second
        w.writeframes(b"".join(struct.pack("<h", int(22000 * math.sin(2 * math.pi * 60 * (i % 8000) / 16000) * math.exp(-(i % 8000) / 16000 * 14))) for i in range(16000 * 9))); w.close(); raw = open(song, "rb").read()
        for lang, size in (("en", (1054, 761)), ("ar", (390, 844))):
            g = page(br, lang, size); T = g.T + " music"; g.route("**/v1/config", lambda r: r.fulfill(json={"llm": {"on": True}, "registry": {}})); links = []
            def link(r):
                u = r.request.post_data_json["url"]; links.append(u)
                if "youtube" in u: r.fulfill(status=422, json={"error": "can't be taken from a link", "errorAr": "لا يمكن أخذها عبر رابط"})
                else: r.fulfill(body=raw, content_type="audio/wav", headers={"X-Track-Name": "Linked", "X-Track-Kind": "wav"})
            g.route("**/v1/music416/link", link); g.goto(f"http://127.0.0.1:{PORT}/forge/index.html?lang={lang}&edit", wait_until="load"); g.wait_for_function("window.__forge"); project(g); g.get_by_test_id("add-sound").click(); g.get_by_test_id("add-typing").wait_for(timeout=20000)
            keys = g.get_by_test_id("sounds").locator("li").count(); ok(keys >= 12 and g.get_by_test_id("add-typing").count() == 1, T + ": keyboard and clicks are the first sounds", keys); g.get_by_test_id("add-typing").click(); g.wait_for_function("__forge.get().timeline.audio.length===1"); g.locator(".chips button", has_text="Glitch" if lang == "en" else "تشويش وضوضاء").first.click(); ok(all(g.get_by_test_id("add-" + k).count() for k in ("ui-glitch", "ui-static", "ui-crackle", "m-glitch")), T + ": glitch and noise stand together")
            g.get_by_test_id("tab-music").click(); g.get_by_test_id("mp-list").wait_for(); g.shot("music"); ok(fits(g) and g.get_by_test_id("mp-list").locator("li").count() >= 5, T + ": the library is there to hear"); g.get_by_test_id("mp-find").fill("desert"); ok(g.get_by_test_id("mp-the-desert").count() == 1, T + ": and to search"); g.get_by_test_id("mp-the-desert").click(); g.wait_for_function("__forge.get().timeline.rhythm?.asset==='trk_the-desert'", timeout=40000)
            a = g.evaluate("__forge.get().timeline.audio"); ok([x["asset"] for x in a].count("trk_the-desert") == 1 and any(x["asset"] == "sfx_typing" for x in a) and a[0]["seconds"] == 4, T + ": it lies under the whole film, the sounds stay, and its rhythm is heard", a)
            g.get_by_test_id("add-rhythm").click(); g.get_by_test_id("rh-pick").click(); g.set_input_files("[data-testid=mp-input]", song); g.wait_for_function("/^trk_/.test(__forge.get().timeline.rhythm?.asset)&&__forge.get().timeline.rhythm.asset!=='trk_the-desert'", timeout=30000); r = g.evaluate("(()=>{const t=__forge.get().timeline;return [t.audio.filter(a=>/^trk_/.test(a.asset)).length,t.assets.filter(a=>/^trk_/.test(a.id)).length,t.rhythm.bpm,t.rhythm.beats.slice(0,3)]})()"); ok(r[0] == 1 and r[1] == 1 and abs(r[2] - 120) < 2, T + ": one's own file takes its place and its beats are found", r); ok(g.locator("text=my song").count() >= 1, T + ": by its own name")
            g.get_by_test_id("rh-pick").click(); g.get_by_test_id("mp-link").fill("https://youtube.com/watch?v=1"); g.get_by_test_id("mp-get").click(); g.get_by_test_id("mp-bad").wait_for(); ok(("رابط" in g.get_by_test_id("mp-bad").inner_text()) == (lang == "ar"), T + ": a link that isn't ours to take is refused in words"); g.get_by_test_id("mp-link").fill("https://x.example/a.wav"); g.get_by_test_id("mp-get").click(); g.wait_for_function("!document.querySelector('[data-testid=music-picker]')", timeout=30000); ok(len(links) == 2 and g.locator("text=Linked").count() >= 1, T + ": a link to a file is brought"); ok(not g.errs, T + ": no errors", g.errs)
            g.goto(f"http://127.0.0.1:{PORT}/forge/index.html?lang={lang}", wait_until="load"); g.get_by_test_id("music-choose").click(); g.get_by_test_id("mp-funshine").click(); g.wait_for_function("__forge.get().track?.bpm>0", timeout=30000); ok(fits(g) and g.get_by_test_id("music-choose").get_attribute("aria-pressed") == "true", T + ": music can be chosen before the film is made"); g.context.close()
    br.close()
print("v416:", "all passed" if not bad else f"{len(bad)} failed: {bad}"); raise SystemExit(1 if bad else 0)
