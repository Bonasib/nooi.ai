"""v429: a second 3D character comes beside the first, both whole in the picture and turned to each other; a turn asked for in degrees is done and
said to be done. No server needed. Port 8431. Run: python3 tests/v429.py   (ONLY=two|say, SIZE=ar1054|en1440|ar390, SHOTS=dir)"""
import functools, math, http.server, os, threading
from playwright.sync_api import sync_playwright
PORT = int(os.environ.get("PORT", "8431")); R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); bad = []; ONLY = os.environ.get("ONLY", ""); want = lambda k: not ONLY or k in ONLY.split(",")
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
        shot = lambda s: os.environ.get("SHOTS") and g.screenshot(path=f"{os.environ['SHOTS']}/v429-{T}-{s}.png"); fits = lambda: g.evaluate("document.documentElement.scrollWidth<=innerWidth+1&&[...document.querySelectorAll('.modal,.drawbar')].every(m=>m.scrollWidth<=m.clientWidth+1)")
        g.route("**/v1/config", lambda r: r.fulfill(json={})); g.goto(f"http://127.0.0.1:{PORT}/forge/index.html?lang={lang}&edit&shell=2", wait_until="load"); g.wait_for_function("window.__forge"); tid("say-words").wait_for()
        film = lambda ww, hh: g.evaluate("([w,h])=>{__forge.editTimeline(t=>{const c=t.comps[0];c.width=w;c.height=h;c.fps=30;c.durationFrames=90;c.layers=[];t.audio=[];t.assets=[]});__forge.addLayer({type:'solid',color:'#101820'});__forge.set({picked:null,many:[],frame:0,playing:false})}", [ww, hh])
        def hero(k):
            if w < 1200: g.locator("[data-testid=lib-open]").first.click()
            s_ = tid("lib-search"); s_.fill("شخصيات" if lang == "ar" else "Characters"); s_.press("Enter"); tid("hero-" + k).click(); tid("character").wait_for(state="attached")
        if want("two"):
            film(1080, 1080); hero("fireking"); hero("icesmith"); W = g.evaluate(MAIN + ".layers.find(l=>l.type==='world')"); C = [q for q in W["things"] if q["kind"] == "character"]
            ok(len(C) == 2 and abs(C[0]["position"][0] - C[1]["position"][0]) > 9, T + ": two characters, apart", [q["position"] for q in C]); ok(C[0]["rotation"][1] * C[1]["rotation"][1] < 0 and C[0].get("look") == C[1]["id"] and C[1].get("look") == C[0]["id"], T + ": turned to each other")
            cam = W["camera"]; d = ((cam["position"][0] - cam["target"][0]) ** 2 + (cam["position"][1] - cam["target"][1]) ** 2 + (cam["position"][2] - cam["target"][2]) ** 2) ** .5; half = d * math.tan(math.radians(cam["fov"] / 2)); ok(all(abs(q["position"][0] - cam["target"][0]) + 5 < half for q in C), T + ": both whole in the picture", [half, [q["position"][0] for q in C]]); g.wait_for_timeout(2500); shot("two"); g.evaluate("document.activeElement&&document.activeElement.blur()"); g.keyboard.press("Control+z"); g.wait_for_timeout(400); ok(g.evaluate(MAIN + ".layers.find(l=>l.type==='world').things.filter(t=>t.kind==='character').length") == 1, T + ": one undo step")
        if want("say"):
            film(1080, 1080); g.evaluate("__forge.addLayer({type:'text',text:'هدوء',size:200,color:'#ffffff',weight:800})"); g.wait_for_timeout(300); z = g.evaluate(MAIN + ".layers.find(l=>l.type==='text').size"); tid("say-words").fill("كبّر النص ودوّره 10 درجات" if lang == "ar" else "make the text bigger and rotate it 10 degrees"); tid("say-words").press("Enter"); g.wait_for_function("!!__forge.get().staged", timeout=15000); S_ = g.evaluate("({say:__forge.get().staged.say,doubt:__forge.get().staged.doubt||'',l:(t=>t.comps.find(c=>c.id===t.main).layers.find(l=>l.type==='text'))(__forge.get().staged.timeline)})")
            ok(S_["l"]["transform"]["rotation"] == 10 and S_["l"]["size"] > z, T + ": bigger and turned ten degrees", S_["l"]["transform"]); ok("10" in S_["say"] and not S_["doubt"], T + ": and it says so, without a doubt", S_["say"] + "|" + S_["doubt"]); shot("say")
        ok(not errs, T + ": no errors on the page", errs[:3]); g.close()
    br.close()
print("FAILED " + str(len(bad)) if bad else "ALL PASS"); raise SystemExit(1 if bad else 0)
