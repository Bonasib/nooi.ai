"""v366: the box on a phone (one short row, "All options" as a list, every option a bottom sheet that scrolls), Create image's own colours / light /
camera / framing / mood / avoid / size, ready characters as moving picture galleries (no name or number on a picture), the owner makes the missing pictures."""
import json, os, shutil, subprocess, sys, tempfile, threading, time, urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8866; MP = 8867; B = f"http://localhost:{PORT}"; bad = []; asked = []
def ok(n, c, d=""):
    print(("  ok   " if c else "  FAIL ") + n + ("" if c else f"  -> {d}"))
    if not c: bad.append(n)
class M(BaseHTTPRequestHandler):
    def log_message(s, *a): pass
    def out(s, b, t="application/json"): s.send_response(200); s.send_header("Content-Type", t); s.send_header("Content-Length", str(len(b))); s.end_headers(); s.wfile.write(b)
    def do_GET(s): s.out(open(ROOT + "/public/cast/jana/face.jpg", "rb").read(), "image/jpeg")
    def do_POST(s):
        j = json.loads(s.rfile.read(int(s.headers.get("Content-Length", 0))) or b"{}")
        if s.path == "/v1/image_generation": asked.append(j)
        s.out(json.dumps({"data": {"image_urls": [f"http://localhost:{MP}/i.jpg"]}, "base_resp": {"status_code": 0, "status_msg": "success"}}).encode())
mock = ThreadingHTTPServer(("127.0.0.1", MP), M); threading.Thread(target=mock.serve_forever, daemon=True).start()
tmp = tempfile.mkdtemp(prefix="nooi-v366-"); [os.makedirs(tmp + d) for d in ("/media", "/data")]; os.symlink(ROOT + "/public", tmp + "/public"); os.symlink(ROOT + "/node_modules", tmp + "/node_modules")
env = {**os.environ, "PORT": str(PORT), "PUBLIC_BASE_URL": B, "FIREBASE_PROJECT_ID": "", "NOOI_LAUNCH": "open", "MINIMAX_API_KEY": "k", "MINIMAX_BASE_URL": f"http://localhost:{MP}", "KIE_API_KEY": "k", "KIE_BASE_URL": f"http://localhost:{MP}"}
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=tmp, env=env, stdout=open(tmp + "/log", "w"), stderr=subprocess.STDOUT)
def call(m, u, j=None): return json.load(urllib.request.urlopen(urllib.request.Request(B + u, method=m, data=json.dumps(j).encode() if j is not None else None, headers={"Content-Type": "application/json"}), timeout=8))
try:
    for _ in range(100):
        try: call("GET", "/v1/health"); break
        except Exception: time.sleep(.2)
    v = call("GET", "/v1/cast/views")["items"]
    ok("server: the twenty with a sheet have ten clean pictures each, the others none yet", sorted(len(x) for x in v.values()) == [0] * 20 + [10] * 20, {k: len(x) for k, x in v.items()})
    r = call("POST", "/v1/admin/cast366", {"ids": ["cast-jana"]}); ok("server: five to make for one character", r["n"] == 5, r)
    for _ in range(80):
        if not call("GET", "/v1/admin/cast366")["run"]["on"]: break
        time.sleep(.25)
    w = call("GET", "/v1/cast/views")["items"]["cast-jana"]; ok("server: made from her own portrait, shown to everyone", len(w) == 5 and len(asked) == 5 and all((a.get("subject_reference") or [{}])[0].get("image_file") for a in asked), (w, call("GET", "/v1/admin/cast366")))
    call("DELETE", "/v1/admin/cast366", {"id": "cast-jana", "key": "left"}); ok("server: one taken out", len(call("GET", "/v1/cast/views")["items"]["cast-jana"]) == 4)
    p = subprocess.run(["node", "-e", "import('./lib/billing.js').then(m=>{const p=(r,q,mo)=>m.priceOf('image',{model:mo||'nano',meta:{res:r,...(q?{q366:1}:{})}});console.log(JSON.stringify([p('2K'),p('1K',1),p('2K',1),p('4K',1),p('4K',1,'mmimage'),p('2K',0,'mmimage')]));process.exit()})"], cwd=ROOT, env={**env, "DATA_DIR": tmp + "/data"}, capture_output=True, text=True).stdout
    a = json.loads(p.strip().splitlines()[-1]); ok("price: 1K less, 2K as listed, 4K more, an engine with one size unchanged", a[1] < a[0] == a[2] < a[3] and a[4] == a[5], a)
    with sync_playwright() as pw:
        b = pw.chromium.launch(args=["--no-sandbox"])
        for (wd, h, lang) in [(1280, 800, "en"), (390, 664, "ar"), (360, 640, "en")]:
            ph = wd < 768; ctx = b.new_context(viewport={"width": wd, "height": h}, has_touch=ph, is_mobile=ph); ctx.add_init_script("window.__tn279=true;window.__tn282=true"); pg = ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e))); jobs = []; t = f"{lang} {wd} "
            def post(route):
                if route.request.method != "POST": return route.continue_()
                jobs.append(route.request.post_data_json); route.fulfill(status=200, content_type="application/json", body=json.dumps({"id": f"r{len(jobs)}", "status": "queued", "cost": 0}))
            pg.route("**/v1/jobs", post); pg.goto(B + "/"); pg.wait_for_function("typeof S!=='undefined'&&API.mode==='server'", timeout=30000); E = pg.evaluate
            E("l=>{S.langAsked=true;S.user={name:'T',method:'google'};AU.showAuth=false;setUILang(l);document.getElementById('modalRoot').innerHTML='';document.getElementById('langsug')?.remove();S.img.prompt='a red kite';S.img.cine93={};S.img.neg='';S.adv361=false;S.img.model='nano';go('image')}", lang); pg.wait_for_timeout(900)
            if ph:
                for view in ("video", "image"):
                    E("v=>{ALL366.on=false;ST93().open='';go(v)}", view); pg.wait_for_timeout(700)
                    r = E("()=>{const d=document.querySelector('.dock98').getBoundingClientRect(),o=document.querySelector('.dock98 .opt93').getBoundingClientRect();return[d.height,innerHeight,o.height,document.documentElement.scrollWidth-innerWidth]}"); ok(t + view + ": the box stays short, its options on one row", r[0] < r[1] * .5 and r[2] < 60 and r[3] <= 0, r)
                    pg.locator("[data-act=adv361]").tap(); pg.wait_for_timeout(600)
                    keys = E("()=>[...document.querySelectorAll('.opt93 [data-o93]')].filter(b=>b.offsetWidth).map(b=>b.dataset.o93)"); ok(t + view + ": All options lists them", len(keys) >= (9 if view == "image" else 12), keys); miss = []
                    for k in keys:
                        pg.locator(f".opt93 [data-o93='{k}']").scroll_into_view_if_needed(); pg.locator(f".opt93 [data-o93='{k}']").tap(); pg.wait_for_timeout(260)
                        z = E("""k=>{const s=document.querySelector('#sec93-'+k)||document.querySelector('.sec93.dlg357');if(!s||!s.offsetWidth)return'closed';const a=s.getBoundingClientRect();let sc=s;if(sc.scrollHeight<=sc.clientHeight+2)sc=[...s.querySelectorAll('*')].find(x=>x.scrollHeight>x.clientHeight+4&&/auto|scroll/.test(getComputedStyle(x).overflowY))||s;sc.scrollTop=1e6;
                          const c=[...s.querySelectorAll('button,input,textarea,select')].filter(x=>x.offsetWidth&&!x.closest('.dh357')).pop();if(!c)return'';c.scrollIntoView({block:'nearest'});const q=c.getBoundingClientRect();return a.top<0||a.bottom>innerHeight+1||q.bottom>innerHeight+1||q.top<a.top?[a.top,a.bottom,q.top,q.bottom,innerHeight].map(Math.round).join():''}""", k)
                        if z: miss.append(k + ":" + z)
                        E("()=>{ST93().open='';renderView()}"); pg.wait_for_timeout(120)
                    ok(t + view + ": every option opens and scrolls to its last choice", not miss, miss); E("()=>{ALL366.on=false;ST93().open='';renderView()}")
            else: E("()=>{S.adv361=true;persist();renderView()}"); pg.wait_for_timeout(400)
            E("()=>{Object.assign(S.img.cine93={},{light:'golden',pal:'bw',shot:'cu'});S.img.neg='text, blur';S.img.res366='4K';S.img.count=1;persist();go('image')}"); pg.wait_for_timeout(500); n0 = len(jobs); shown = E("()=>+document.querySelector('[data-act=gen-images] .cost,[data-act=gen-images] .crc').textContent.match(/\\d+/)[0]")
            sizes = E("sizes366('nano').length"); E("makeImages()"); pg.wait_for_timeout(1500); j = jobs[n0] if len(jobs) > n0 else {}
            ok(t + "the picture's job carries the light, colours, framing and what to avoid", "kite" in j.get("prompt", "") and len(j.get("prompt", "")) > 60 and j.get("meta", {}).get("neg") == "text, blur", j)
            ok(t + "the size chosen goes with it, at the price on the button", (not sizes) or (j["meta"].get("res") == "4K" and j["meta"].get("q366") == 1 and E("S.jobs.find(x=>x.kind==='image').cost") == shown), (sizes, j.get("meta"), shown))
            E("()=>{V366.all=null;go('chars')}"); pg.wait_for_selector("#main .ch364 .cc273", timeout=15000); pg.wait_for_timeout(900)
            r = E("()=>[...document.querySelectorAll('.ch364 .cc273')].map(b=>{const p=b.querySelector('.pt364').getBoundingClientRect(),n=b.querySelector('.cn273');return n.getBoundingClientRect().top>=p.bottom-1&&!/[0-9٠-٩]/.test(n.textContent)})"); ok(t + "no name or number on any character's picture", len(r) == 40 and all(r), r)
            E("()=>document.querySelectorAll('.cgrid273')[1].scrollIntoView()"); pg.wait_for_function("document.querySelectorAll('[data-at366]').length>1", timeout=12000); ok(t + "the cards change picture by themselves", True)
            E("()=>{CAST.open='cast-hassan';V366.i=0;castSheet273()}"); pg.wait_for_timeout(700)
            r = E("()=>{const g=document.querySelector('.gl366').getBoundingClientRect(),m=document.querySelector('.gp366[data-p=\"0\"]').getBoundingClientRect(),u=document.querySelector('[data-act=cast273-use]').getBoundingClientRect(),sp=document.querySelector('[data-act=cast273-use] span').getBoundingClientRect();return{n:document.querySelectorAll('.gp366').length,c:Math.abs(g.left+g.width/2-m.left-m.width/2),side:document.querySelectorAll('.gp366[data-p=\"1\"],.gp366[data-p=\"-1\"]').length,use:u.bottom<=innerHeight,mid:Math.abs(u.left+u.width/2-sp.left-sp.width/2),w:document.documentElement.scrollWidth-innerWidth}}")
            ok(t + "ten pictures, the face in the middle, Use this character in view and centred", r["n"] == 10 and r["c"] < 2 and r["side"] == 2 and r["use"] and r["mid"] < 22 and r["w"] <= 0, r)
            pg.wait_for_function("V366.i>0", timeout=6000); ok(t + "the gallery moves by itself", True)
            i0 = E("()=>{show366(2,true);return V366.i}"); bx = pg.locator(".gl366").bounding_box(); y = bx["y"] + 80; x = bx["x"] + bx["width"] * .7
            if ph:
                c = ctx.new_cdp_session(pg); c.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x, "y": y}]})
                for d in range(15, 120, 15): c.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": x - d, "y": y}]})
                c.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
            else: pg.mouse.move(x, y); pg.mouse.down(); pg.mouse.move(x - 120, y, steps=6); pg.mouse.up()
            pg.wait_for_timeout(3200); ok(t + "a swipe goes to the next one and stays there", E("V366.i") == i0 + 1, E("V366.i"))
            E("()=>{CAST.open='cast-jana';V366.i=0;castSheet273()}"); pg.wait_for_timeout(300); ok(t + "the owner can make the missing one", pg.locator(".st366 [data-act=mk366]").count() >= 2)
            E("()=>{ME.role='';castSheet273()}"); ok(t + "a customer sees no owner buttons", pg.locator(".st366").count() == 0)
            ok(t + "no page errors", not errs, errs[:3]); ctx.close()
        b.close()
finally: srv.terminate(); mock.shutdown(); shutil.rmtree(tmp, ignore_errors=True)
print("v366", "PASS" if not bad else "FAIL: " + ", ".join(bad)); sys.exit(1 if bad else 0)
