"""v418: what the QA report of v417 found in the motion studio: a ready scene takes other words, the film check puts things right, the
rhythm moves only what was chosen, and a website's plan keeps to the link it was read from. Port 8418.
Run: python3 tests/v418.py   (ONLY=film|market, SHOTS=dir)"""
import functools, http.server, io, json, os, threading
from playwright.sync_api import sync_playwright
from PIL import Image, ImageChops, ImageStat
PORT = int(os.environ.get("PORT", "8418")); R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); bad = []; ONLY = os.environ.get("ONLY", "")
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
    g.T = f"{lang}{size[0]}"; g.shot = lambda s: os.environ.get("SHOTS") and g.screenshot(path=f"{os.environ['SHOTS']}/v418-{g.T}-{s}.png"); return g
def pic(g): return Image.open(io.BytesIO(g.locator(".frame canvas").first.screenshot())).convert("RGB").resize((160, 160))
def far(a, b): return sum(ImageStat.Stat(ImageChops.difference(a, b)).mean)
def at(g, f): g.evaluate("f=>__forge.set({frame:f,playing:false})", f); g.wait_for_timeout(260); return pic(g)
def fits(g): return g.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
def project(g):   # words, a shape, a line and a ground, in an empty project
    g.evaluate("""()=>{const a=__forge.addLayer;__forge.editTimeline(t=>{const c=t.comps[0];c.durationFrames=120;c.width=1080;c.height=1080;});a({type:'solid',color:'#101418'});a({type:'text',text:'RHYTHM',size:200,color:'#ffffff',transform:{position:[.5,.3]}});a({type:'shape',shape:'star',size:[300,300],fill:'#ff3d6e',transform:{position:[.3,.68]}});a({type:'shape',shape:'ellipse',size:[240,240],stroke:'#36d1ff',strokeWidth:14,transform:{position:[.72,.68]}});__forge.set({picked:null,frame:0})}""")
with sync_playwright() as p:
    br = p.chromium.launch(args=["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    for lang, size in (("en", (1054, 761)), ("ar", (390, 844))):
        if want("film"):
            g = page(br, lang, size); T = g.T; g.goto(f"http://127.0.0.1:{PORT}/forge/index.html?lang={lang}&edit", wait_until="load"); g.wait_for_function("window.__forge")
            # ---- a ready scene takes other words and is measured again
            g.evaluate("__forge.editTimeline(t=>{const c=t.comps[0];c.width=1080;c.height=1920;c.durationFrames=30})"); g.get_by_test_id("add-block").click(); g.get_by_test_id("blocks-paper").click(); g.get_by_test_id("block-xend").click(); g.wait_for_function(MAIN + ".layers.some(l=>l.block)", timeout=40000)
            if g.get_by_test_id("blocks").count(): g.keyboard.press("Escape")
            big = "__forge.get().timeline.comps.filter(c=>c.id!==__forge.get().timeline.main).flatMap(c=>c.layers.filter(l=>l.type==='text').map(l=>[l.text,l.size]))"
            g.evaluate("__forge.set({picked:" + MAIN + ".layers.find(l=>l.block).id,panel:true})"); q = g.get_by_test_id("block-title"); q.wait_for(); z = g.evaluate(big); q.fill("Now you know how dates reach every city" if lang == "en" else "الآن تعرف كيف تصل التمور إلى كل مدينة في العالم"); q.press("Enter"); g.wait_for_timeout(500); z2 = g.evaluate(big); ok(len(z2) > len(z) and max(len(t) * q for t, q in z2) < 1080 * 2.1, T + ": a longer title is laid out anew, in lines that fit", z2); ok(fits(g), T + ": nothing is wider than the screen"); g.shot("words")
            g.evaluate("__forge.undo&&__forge.undo()"); g.evaluate("__forge.set({picked:null})")
            # ---- looked over, and put right with one tap
            g.evaluate("""__forge.editTimeline(t=>{t.audio=[];t.comps=t.comps.filter(c=>c.id===t.main);const c=t.comps[0];c.durationFrames=130;c.layers=[{id:'late',type:'text',text:'One two three four five six seven eight nine ten',inFrame:90,outFrame:110}]})"""); g.get_by_test_id("add-check").click(); g.get_by_test_id("checkup").wait_for(); st = lambda k: g.evaluate("k=>document.querySelector('[data-testid=ck-'+k+']')?.dataset.ok", k)
            ok(st("read") == "false" and st("hook") == "false", T + ": a hurried, late line is told so"); g.get_by_test_id("ck-fix-read").click(); g.wait_for_timeout(300); ok(st("read") == "true" and g.evaluate(MAIN + ".durationFrames") > 130, T + ": one tap gives it time"); g.get_by_test_id("ck-fix-hook").click(); g.wait_for_timeout(300); ok(st("hook") == "true", T + ": another brings it forward")
            g.evaluate("""__forge.editTimeline(t=>{const c=t.comps[0];c.durationFrames+=60})"""); g.wait_for_timeout(300)
            if st("end") == "false": g.get_by_test_id("ck-fix-end").click(); g.wait_for_timeout(600)
            ok(st("end") == "true", T + ": and another ends the film with words"); g.evaluate("""__forge.editTimeline(t=>{t.comps[0].layers.find(l=>l.id==='late').text='%s'})""" % ("It began in 1450Кофе" if lang == "en" else "بدأت قصة القهوة من بلاد اليمن السعيد قبل مئات السنين عام 1450Blank ثم وصلت إلى كل مدينة")); g.wait_for_timeout(300); ok(st("odd") == "false", T + ": a word that is no word is seen"); ok(fits(g), T + ": the check fits"); g.shot("check"); 
            # ---- only the words follow the music
            g.wait_for_timeout(700); g.reload(wait_until="load"); g.wait_for_function("window.__forge"); g.wait_for_timeout(300); g.evaluate("__forge.editTimeline(t=>{const c=t.comps[0];c.layers=[];t.audio=[]})"); project(g); g.get_by_test_id("add-rhythm").click(); g.get_by_test_id("rh-music-house").click(); g.get_by_test_id("rh-heard").wait_for(timeout=40000); g.get_by_test_id("rh-who-words").click(); g.get_by_test_id("rh-strong").click(); k = g.evaluate(MAIN + ".layers.map(l=>[l.type,!!l.react?.length])"); ok(all(r == (t == "text") for t, r in k), T + ": only the words follow the music", k); ok(fits(g), T + ": the panel fits"); g.shot("who"); ok(not g.errs, T + ": no errors", g.errs); g.context.close()
        if want("market"):
            b = io.BytesIO(); Image.new("RGB", (300, 300), (181, 83, 42)).save(b, "PNG"); g = page(br, lang, size); T = g.T + " market"; plans = []; site = lambda u, t: {"id": u, "url": "https://" + u + "/", "title": t, "description": "Clay cups", "colors": ["#000000", "#050505", "#b5532a"], "icon": True, "pages": [{"url": "https://" + u + "/a", "title": "About"}], "pics": [{"alt": "Mug"}, {"alt": "Kiln"}], "products": [], "price": 0, "customer": 2, "ready": True}
            g.route("**/v1/config", lambda r: r.fulfill(json={"llm": {"on": True}, "registry": {}})); g.route("**/v1/market416/read", lambda r: r.fulfill(status=422, json={"error": "This page can't be read", "errorAr": "لا يمكن قراءة هذه الصفحة"}) if "bad" in r.request.post_data_json["url"] else r.fulfill(json=site(r.request.post_data_json["url"], "Tin"))); g.route("**/v1/market416/plan", lambda r: (plans.append(r.request.post_data_json), r.fulfill(status=503, json={"error": "no"}))); g.route("**/v1/market416/picture/**", lambda r: r.fulfill(body=b.getvalue(), content_type="image/png"))
            g.goto(f"http://127.0.0.1:{PORT}/forge/index.html?lang={lang}", wait_until="load"); g.get_by_test_id("home-prompt").fill("tin.example"); g.wait_for_timeout(200); g.get_by_test_id("home-make").click(); g.get_by_test_id("mk-site").wait_for(timeout=15000); ok("2" in g.get_by_test_id("mk-customer").inner_text(), T + ": the owner is told what a customer pays"); ok(g.locator("[data-testid=mk-site] i").count() <= 3, T + ": blacks that look the same are one")
            g.get_by_test_id("mk-seen").locator("summary").click(); g.get_by_test_id("mk-pic-1").click(); g.get_by_test_id("mk-own-add").click(); g.get_by_test_id("mk-own-0").fill("Big bowl"); g.wait_for_timeout(300); ok(fits(g), T + ": nothing is wider than the screen"); g.shot("seen"); g.get_by_test_id("mk-plan").click(); g.wait_for_timeout(700); ok(plans and plans[0]["out"] == [1] and plans[0]["products"][0]["name"] == "Big bowl", T + ": what was left out and what was added go along", plans)
            url = g.get_by_test_id("mk-url"); url.fill("bad.example"); g.wait_for_timeout(200); ok(g.get_by_test_id("mk-other").count() == 1 and g.get_by_test_id("mk-plan").is_disabled(), T + ": another link can't be planned with the old site"); g.get_by_test_id("mk-read").click(); g.wait_for_timeout(700); ok(g.get_by_test_id("mk-site").count() == 0, T + ": and when it can't be read, the old site is gone"); ok(not g.errs, T + ": no errors", g.errs); g.context.close()
    br.close()
print(f"v418: {'ALL OK' if not bad else str(len(bad)) + ' failed: ' + str(bad)}"); raise SystemExit(bool(bad))
