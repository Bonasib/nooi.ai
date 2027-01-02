"""v427 (QA426, stage 1): the film tells every event of the brief and its quoted words, a tracked thing that is covered is lost, the picture workshop says
how far it is and can be stopped, a save whose answer got lost isn't somebody else's, no black half in the engine's lab; on the site: the sign-in service
that can't be reached, pages in the middle on a wide screen, video analysis. Nothing outside is asked. Port 8427 (and 8428: the site).
Run: python3 tests/v427.py   (ONLY=film|track|picture|save|lab|site, SHOTS=dir)"""
import functools, http.server, json, os, subprocess, sys, tempfile, threading, time, urllib.request
from playwright.sync_api import sync_playwright
PORT = int(os.environ.get("PORT", "8427")); R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); BAD = []; ONLY = os.environ.get("ONLY", ""); want = lambda k: not ONLY or k in ONLY.split(",")
def ok(c, w, d=""):
    print(("✓ " if c else "✗ ") + w + ("" if c else f"  -> {d}"), flush=True)
    if not c: BAD.append(w)
SLOW = {"on": False}
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def translate_path(self, p): q = p.split("?")[0]; return R + "/node_modules/onnxruntime-web/dist/" + q[12:] if q.startswith("/vendor/ort/") else super().translate_path(p)
    def copyfile(self, src, out):
        if SLOW["on"] and self.path.endswith((".onnx", ".wasm")):
            try:
                while (b := src.read(400000)): out.write(b); time.sleep(0.12)
            except (BrokenPipeError, ConnectionResetError): pass
            return
        try: super().copyfile(src, out)
        except (BrokenPipeError, ConnectionResetError): pass
srv = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(H, directory=R + "/public")); threading.Thread(target=srv.serve_forever, daemon=True).start()
FIRE = "فيلم موشن قصير بعنوان «نار وجليد»: ملك النار يقف وسط لهب متوهج، ثم محاربة الجليد تجمّد الأرض تحته ببلورات شفافة، ثم تصطدم سلسلة مشتعلة بالجليد فيتكسر ويتطاير، وينتهي بعبارة «من يصمد؟»"; PULSE = "إعلان خاطف لمتجر «نبض»: تختار، تدفع بلمسة واحدة، ويصلك اليوم"
SAID = "(()=>{const t=__forge.get().timeline,o=[];const go=(id,d)=>{for(const l of t.comps.find(c=>c.id===id).layers){if(l.type==='text')o.push(l.text);if(l.type==='world')for(const q of l.things)if(q.text)o.push(q.text);if(l.type==='precomp'&&d<6)go(l.comp,d+1)}};go(t.main,0);return o.join(' ')})()"
def answer(r):   # a text AI that does it badly: one scene for the whole film, no name
    q = r.request.post_data_json["prompt"]; fire = "نار وجليد" in q
    if "Choose how it looks" in q: r.fulfill(json={"preset": "clean", "layout": "center", "camera": "push", "palette": None, "objects": [], "scenes": [{"scene": "frozen", "lines": [0, 1, 2], "title": "نار وجليد", "words": [], "numbers": []}] if fire else [{"scene": "fpay", "lines": [2, 3, 4], "title": "تدفع بلمسة واحدة", "words": ["ادفع", "حذاء", "ادفع الآن", "تم"], "numbers": []}]}); return
    b = lambda t: {"shot": "", "title": t, "note": "", "seconds": 2.5}
    r.fulfill(json={"shot": "", "headline": "نار وجليد" if fire else "تسوّق بلا انتظار", "subline": "", "cta": "", "beats": [b("صراع الأضداد"), b("قوة لا تنتهي")] if fire else [b("تختار ما يعجبك"), b("تدفع بلمسة واحدة"), b("يصلك اليوم"), b("كل شيء أقرب")]})
with sync_playwright() as p:
    br = p.chromium.launch(args=["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]); errs = []
    def page(w=1054, h=761, q="?lang=ar&edit&shell=1"):
        g = br.new_context(viewport={"width": w, "height": h}, has_touch=w < 500, is_mobile=w < 500).new_page(); g.set_default_timeout(25000); g.on("pageerror", lambda e: errs.append(str(e))); g.route("**/v1/config", lambda r: r.fulfill(json={"llm": {"on": True}})); g.route("**/v1/llm/json", answer); g.goto(f"http://127.0.0.1:{PORT}/forge/index.html{q}", wait_until="load"); return g
    shot = lambda g, n: os.environ.get("SHOTS") and g.screenshot(path=f"{os.environ['SHOTS']}/v427-{n}.png")
    if want("film"):
        for w, name, brief in ((1054, "fire", FIRE), (390, "pulse", PULSE)):
            g = page(w, 761 if w > 500 else 844, "?lang=ar"); g.get_by_test_id("home-prompt").fill(brief); g.get_by_test_id("home-make").click(); g.wait_for_function("window.__forge&&__forge.get().made", timeout=60000); g.wait_for_timeout(900); said = g.evaluate(SAID); shot(g, name)
            if name == "fire":
                shots = g.evaluate("(()=>{const t=__forge.get().timeline;return t.comps.find(c=>c.id===t.main).layers.filter(l=>/^shot_/.test(l.id)).map(l=>l.name)})()"); ok(len(shots) == 3 and all(x in " ".join(shots) for x in ("ملك النار", "محاربة الجليد", "سلسلة")), "each event of the brief has its own picture", shots); ok("من يصمد؟" in said and "نار وجليد" in said, "the title and the closing words are in the film, letter for letter", said)
                ok(g.evaluate("JSON.stringify(__forge.get().timeline).includes('\"crown\"')"), "and the king is there"); g.evaluate("dispatchEvent(new CustomEvent('forge:open',{detail:'check'}))"); g.get_by_test_id("checkup").wait_for(); ok(g.get_by_test_id("ck-missing").get_attribute("data-ok") == "true", "«Check the film» finds all of it")
                g.evaluate("__forge.editTimeline(t=>{const c=t.comps.find(c=>c.id===t.main);c.layers=c.layers.filter(l=>l.id!=='shot_1'&&l.id!=='beat_1'&&l.id!=='beat_4')})"); g.wait_for_timeout(500); m = g.get_by_test_id("ck-missing"); ok(m.get_attribute("data-ok") == "false" and "ملك النار" in m.inner_text() and "من يصمد؟" in m.inner_text(), "what is taken out is named there", m.inner_text()); shot(g, "check")
            else: ok("نبض" in said, "the shop's name is in the finished film", said)
            g.context.close()
    if want("track"):
        d = tempfile.mkdtemp(); clip = d + "/pole.webm"; sign = d + "/sign.png"; subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "testsrc=s=120x80", "-frames:v", "1", sign], check=True)
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "color=0x5a6a72:s=640x360:r=30:d=3,noise=alls=18", "-loop", "1", "-i", sign, "-f", "lavfi", "-i", "color=0xb08a5a:s=130x360:r=30:d=3,drawgrid=w=26:h=40:t=6:c=0x3a2a1a", "-filter_complex", "[0][1]overlay=x='60+t*130':y=140:shortest=1[a];[a][2]overlay=x=330:y=0", "-c:v", "libvpx-vp9", "-b:v", "2M", "-t", "3", clip], check=True)
        g = page(); g.wait_for_function("window.__forge"); g.evaluate("()=>{__forge.editTimeline(t=>{const c=t.comps[0];c.width=1280;c.height=720;c.durationFrames=90;c.layers=[]})}"); g.get_by_test_id("file").set_input_files(clip); g.wait_for_function("__forge.get().timeline.comps[0].layers.some(l=>l.type==='video')"); g.evaluate("__forge.set({frame:0,playing:false});dispatchEvent(new CustomEvent('forge:open',{detail:'track'}))")
        g.wait_for_function("(c=>c&&c.width>100&&c.getContext('2d').getImageData(c.width/2,c.height/2,1,1).data[3]===255)(document.querySelector('[data-testid=trk-pic]'))"); b = g.get_by_test_id("trk-pic").bounding_box(); g.get_by_test_id("trk-pic").click(position={"x": b["width"] * 120 / 640, "y": b["height"] * 180 / 360}); g.get_by_test_id("trk-go").click(); g.get_by_test_id("trk-found").wait_for(timeout=60000); t = g.get_by_test_id("trk-found").inner_text(); shot(g, "track")
        sec = float(t.split("تتبّعته")[1].split("ث")[0]); ok("ثم ضاع" in t and 1.0 < sec < 2.7, "a sign that goes behind a pole is lost there, and it says so", t)   # (its near edge reaches the pole at 1.15 s, it is gone at 2.1 s)
        g.get_by_test_id("trk-lay").click(); g.wait_for_timeout(400); e = g.evaluate("(()=>{const l=__forge.get().timeline.comps[0].layers.find(l=>l.type==='text');return l.outFrame})()"); ok(e <= sec * 30 + 2, "the words that follow it go when it is lost", e); g.context.close()
    if want("picture"):
        g = page(); g.wait_for_function("window.__forge"); g.get_by_test_id("file").set_input_files(R + "/public/cast/daniel/body.jpg"); g.wait_for_function("__forge.get().timeline.comps[0].layers.some(l=>l.type==='image')"); g.evaluate("()=>{const t=__forge.get().timeline;__forge.set({picked:t.comps[0].layers.find(l=>l.type==='image').id});dispatchEvent(new CustomEvent('forge:open',{detail:'picture'}))}"); g.get_by_test_id("pw-view").wait_for(); g.get_by_test_id("pw-cut").click(); ok("40" in g.locator(".pw").inner_text(), "it says how much is fetched the first time")
        SLOW["on"] = True; g.get_by_test_id("pw-person").click(); g.wait_for_function("/[1-9]\\d?%/.test(document.querySelector('[data-testid=pw-busy]')?.innerText||'')"); a = g.get_by_test_id("pw-busy").inner_text(); shot(g, "picture"); g.wait_for_timeout(1500); b = g.get_by_test_id("pw-busy").inner_text(); n = lambda s: int("".join(c for c in s.split("%")[0] if c.isdigit()) or 0); ok(n(b) > n(a) > 0, "how far it is, in per cent", (a, b))
        x = g.get_by_test_id("pw-stop"); q = x.bounding_box(); ok(q and q["height"] > 30, "a way out while it is fetched"); x.click(); g.wait_for_timeout(400); ok(g.get_by_test_id("pw-busy").count() == 0 and g.locator(".modal [role=alert]").count() == 0 and g.get_by_test_id("pw-person").is_enabled(), "stopped at once, without an error"); SLOW["on"] = False
        g.get_by_test_id("pw-person").click(); g.wait_for_function("!document.querySelector('[data-testid=pw-busy]')", timeout=90000); g.wait_for_timeout(300); v = g.evaluate("(()=>{const c=document.querySelector('[data-testid=pw-view]'),x=c.getContext('2d'),p=(u,v)=>x.getImageData(u*c.width|0,v*c.height|0,1,1).data[3];return[p(.03,.03),p(.5,.5)]})()"); ok(v[0] < 20 and v[1] > 240, "and asked again, the person is cut out", (v, g.locator(".modal [role=alert]").all_inner_texts())); g.context.close()
    if want("save"):
        g = page(); g.wait_for_function("window.__forge"); DB = {"id": "prj_1", "version": 1, "name": "", "timeline": None, "scene": None, "puts": 0, "drop": False}
        def api(r):
            m, b = r.request.method, r.request.post_data_json if r.request.method in ("POST", "PUT") else None
            if "/v1/projects" not in r.request.url: return r.fulfill(json={})
            if m == "GET": return r.fulfill(json={k: DB[k] for k in ("id", "version", "name", "timeline", "scene")})
            if m == "PUT":
                DB["puts"] += 1
                if b["version"] != DB["version"]: return r.fulfill(status=409, json={"error": {"message": "changed"}})
                DB["version"] += 1
            DB.update(name=b["name"], timeline=b["timeline"], scene=b.get("scene"))
            if DB["drop"]: DB["drop"] = False; return r.abort()   # it arrived, its answer didn't
            r.fulfill(json={"id": "prj_1", "version": DB["version"]})
        g.route("**/forge-api/**", api); edit = lambda s: g.evaluate("s=>{__forge.set({server:{ok:true,ai:{}}});__forge.editTimeline(t=>{t.comps[0].background='#'+s})}", s); note = lambda: g.evaluate("(__forge.get().note?.text??'')+' '+[...document.querySelectorAll('[role=alert],[role=status]')].map(x=>x.innerText).join(' ')"); g.wait_for_timeout(1500)   # (the page's own question whether there is a motion server is answered first: its late "no" switched the saving off)
        edit("111111"); g.wait_for_function("localStorage.getItem('forge.remote')?.includes('prj_1')", timeout=40000); g.wait_for_timeout(500)
        DB["drop"] = True; edit("222222"); g.wait_for_timeout(3500); ok(DB["timeline"]["comps"][0]["background"] == "#222222", "a save arrives and its answer gets lost"); edit("333333"); g.wait_for_timeout(3500); ok(DB["timeline"]["comps"][0]["background"] == "#333333", "the next save goes on", DB["timeline"]["comps"][0]["background"]); ok("نافذة أخرى" not in note(), "and nobody is told of another window", note())
        DB["version"] += 1; DB["timeline"]["comps"][0]["background"] = "#abcdef"; edit("444444"); g.wait_for_timeout(3500); ok(DB["timeline"]["comps"][0]["background"] == "#abcdef", "a change that really came from another window isn't written over"); ok("نافذة أخرى" in note(), "and is told", note()); g.context.close()
    if want("lab"):
        g = page(1054, 761, "?lang=ar"); g.get_by_test_id("lab").scroll_into_view_if_needed(); g.evaluate("""()=>{window.L=new Map();const c=document.querySelector('[data-testid=lab]'),q=document.createElement('canvas');q.width=q.height=8;const x=q.getContext('2d',{willReadFrequently:true});let last='';const go=()=>{const f=c.dataset.frame;if(f!==undefined&&f!==last){last=f;x.clearRect(0,0,8,8);x.drawImage(c,0,0,8,8);const d=x.getImageData(0,0,8,8).data;let s=0;for(let i=0;i<d.length;i+=4)s+=(d[i]+d[i+1]+d[i+2])/3;L.set(+f,s/64)}requestAnimationFrame(go)};go()}"""); g.wait_for_function("L.size>40&&Math.max(...L.keys())>70", timeout=60000); q = g.evaluate("[...L].filter(([,v])=>v<12).map(([f])=>f)"); ok(not q, "«glass shatters»: the picture after it is never black", q); ok(g.evaluate("Math.max(...L.keys())") < 80, "and the round ends with its last picture"); g.context.close()
    ok(not errs, "no errors on the studio's pages", errs[:3])
    if want("site"):
        d = tempfile.mkdtemp(); [os.symlink(f"{R}/{x}", f"{d}/{x}") for x in ("public", "node_modules", "lib", "providers")]; os.mkdir(d + "/data"); os.mkdir(d + "/media"); subprocess.run(["cp", R + "/package.json", d]); env = {k: v for k, v in os.environ.items() if not k.endswith(("_API_KEY", "_KEY"))}; S = subprocess.Popen(["node", R + "/server.js"], cwd=d, env={**env, "PORT": "8428", "SECRET_KEY": "0" * 40, "FIREBASE_PROJECT_ID": "", "FREE_PERIOD": "false", "NV_AUTOCHECK": "false", "ADMIN_EMAILS": "boss@dev.local"}, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        try:
            for _ in range(60):
                try: urllib.request.urlopen("http://127.0.0.1:8428/v1/health", timeout=1); break
                except Exception: time.sleep(0.5)
            def site(w, h, lang="ar"):
                g = br.new_context(viewport={"width": w, "height": h}, has_touch=w < 500, is_mobile=w < 500).new_page(); g.set_default_timeout(20000); g.add_init_script("window.__tn279=1;window.__tn282=1"); g.on("pageerror", lambda e: errs.append(str(e))); g.goto("http://127.0.0.1:8428/"); g.wait_for_function("typeof API!=='undefined'&&API.mode==='server'&&API.cfg&&typeof vssOff427==='function'"); g.wait_for_timeout(1200); g.evaluate("l=>{S.langAsked=true;S.lang=l;S.user={name:'T',method:'google'};AU.showAuth=false;renderAll()}", lang); g.wait_for_timeout(1500); return g
            g = site(1054, 761); g.evaluate("""()=>{API.cfg.launch182='soon';window.__hang=true;const real=API.token;API.fb={auth:()=>({currentUser:{getIdToken:()=>window.__hang?new Promise(()=>{}):Promise.resolve('x')}})};const f=window.fetch;window.fetch=(u,o)=>/\\/v1\\/me(\\?|$)/.test(String(u))&&window.__hang?new Promise(()=>{}):f(u,o);ME.uid182=null;ME.role=null;soonPaint182()}"""); box = g.locator("#soon182"); ok("نتحقق" in box.inner_text(), "first it says it is checking"); g.wait_for_timeout(8600); t = box.inner_text(); shot(g, "signin"); ok(all(x in t for x in ("تعذّر التحقق", "أعد المحاولة", "تصفّح كزائر")), "after 8 s: what is wrong, try again, look around", t[:160])
            g.locator("[data-act=soon427-guest]").click(); g.wait_for_timeout(300); ok("قادمون قريباً" in box.inner_text(), "as a visitor the page is there", box.inner_text()[:80]); g.evaluate("SOON182.guest=false;SOON182.since=Date.now()-9000;soonPaint182()"); g.evaluate("window.__hang=false"); g.locator("[data-act=soon427-again]").click(); g.wait_for_function("!document.getElementById('soon182')", timeout=12000); ok(True, "asked again when the service is back, the site opens")
            t0 = time.time(); g.evaluate("async()=>{window.__hang=true;API.token.bad=0;return await API.token()}"); ok(7 < time.time() - t0 < 10, "no request waits longer than 8 s for a sign-in"); w = g.evaluate("[auth427('Firebase: Error (auth/network-request-failed).'),auth427('مرحباً')]"); ok("Firebase" not in w[0] and "خدمة تسجيل الدخول" in w[0] and w[1] == "مرحباً", "Firebase's own words aren't shown", w); g.context.close()
            for w in (1440, 2174):
                g = site(w, 1000); q = g.evaluate("""async()=>{const o=[];for(const v of ['home','video','image','account','legal','wallet','voice','community204','subs','avatars348','plan','hooks','support','integrations','library','calendar']){go(v);await new Promise(r=>setTimeout(r,120));const M=document.getElementById('main'),e=M.querySelector(':scope>.view'),m=M.getBoundingClientRect(),r=e.getBoundingClientRect(),a=Math.round(r.left-m.left),b=Math.round(M.clientWidth-(r.right-m.left));if(Math.abs(a-b)>3)o.push([v,a,b])}return o}"""); ok(not q, f"{w}: every page stands in the middle", q)
                g.evaluate("go('home')"); g.wait_for_timeout(600); shot(g, f"home-{w}"); g.evaluate("go('account')"); g.wait_for_timeout(500); shot(g, f"account-{w}"); g.context.close()
            g = site(1054, 761); staff = g.evaluate("[vssOff427(),staff82()]"); g.evaluate("API.cfg.auth427=1;Object.defineProperty(ME,'role',{get:()=>null,set(){},configurable:true});go('vss');renderShell();renderView()"); g.wait_for_timeout(700); ok(staff[0] and g.locator("[data-act=vss-run]").is_disabled(), "video analysis: off on the server → its button is off", staff); ok(g.evaluate("[...document.querySelectorAll('[data-go=vss]')].every(e=>!e.offsetParent)&&!tnSecs279().some(s=>s[4].some(t=>t[0]==='vss'))"), "and customers don't find it in the menus"); shot(g, "vss")
            g.evaluate("()=>{API.cfg.llm={on:true};const f=API.req;API.req=function(p){return String(p)==='/v1/vss'?Promise.reject(new Error('x')):f.apply(API,arguments)};VSSD.loaded=false;VSSD.loading=false;renderView()}"); g.wait_for_timeout(700); t = g.locator("#main").inner_text(); ok("غير متاح حالياً" not in t and "تعذّر جلب" in t and g.locator("[data-act=vss-run]").is_enabled(), "a request that failed isn't called «not available»"); ok(not errs, "no errors on the site's pages", errs[:3])
        finally: S.terminate()
    br.close()
print("PASS" if not BAD else f"FAIL: {len(BAD)}"); sys.exit(1 if BAD else 0)
