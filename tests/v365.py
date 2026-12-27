"""v365: every option shows a moving example (one grid video per group, built by the server), Quality in nooi Studio's box and in the price,
"Made with nooi" on Home, the Effects page, an example in empty tools, and a failed job that says why."""
import json, os, shutil, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8865; B = f"http://localhost:{PORT}"; bad = []
def ok(n, c, d=""):
    print(("  ok   " if c else "  FAIL ") + n + ("" if c else f"  -> {d}"))
    if not c: bad.append(n)
tmp = tempfile.mkdtemp(prefix="nooi-v365-"); os.makedirs(tmp + "/media"); os.makedirs(tmp + "/data"); os.symlink(ROOT + "/public", tmp + "/public"); os.symlink(ROOT + "/node_modules", tmp + "/node_modules")
def clip(n, col, size="320x240"): subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", f"color={col}:s={size}:r=24:d=2", "-pix_fmt", "yuv420p", f"{tmp}/media/{n}.mp4"], check=True)
clip("mvdolly1", "red"); clip("mvorbit1", "blue"); clip("genact1", "green"); clip("fxsand1", "yellow", "240x426"); clip("toolugc1", "purple", "240x426")
json.dump({"move": {"dollyIn": "mvdolly1.mp4", "orbit": "mvorbit1.mp4", "gone": "missing12.mp4"}, "genre": {"action": "genact1.mp4"}, "style": {"anime": "genact1.mp4", "an205felt": "mvorbit1.mp4"}, "fx": {"sand": "fxsand1.mp4"}, "tool": {"ugcads": "toolugc1.mp4", "x": "../../etc.mp4"}}, open(tmp + "/ex.json", "w"))
env = {**os.environ, "PORT": str(PORT), "PUBLIC_BASE_URL": B, "FIREBASE_PROJECT_ID": "", "NOOI_LAUNCH": "open", "EX365_FILE": tmp + "/ex.json", "EX365_DELAY_MS": "100"}
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=tmp, env=env, stdout=open(tmp + "/log", "w"), stderr=subprocess.STDOUT)
get = lambda u: json.load(urllib.request.urlopen(B + u, timeout=5))
try:
    ex = {}
    for _ in range(150):
        try:
            ex = get("/v1/examples365")
            if len(ex) >= 4 and all(k in ex for k in ('move', 'genre', 'fx')): break
        except Exception: pass
        time.sleep(.2)
    ok("server: one grid video and a still per group, missing files left out", ex.get("move", {}).get("keys") == ["dollyIn", "orbit"] and ex["move"]["cols"] == 2 and ex["genre"]["cols"] == 1 and ex["fx"]["h"] == 16, ex)
    ok("server: single examples, no path tricks", ex.get("tool") == {"big": {"ugcads": "/media/toolugc1.mp4"}}, ex.get("tool"))
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_name,width,height,duration", "-of", "csv=p=0", tmp + ex["move"]["src"]], capture_output=True, text=True).stdout.strip()
    ok("server: the grid is 640x240, 5 s, no sound", r.startswith("h264,640,240,5"), r)
    p = subprocess.run(["node", "-e", "import('./lib/billing.js').then(m=>{const p=(q,r,mo)=>m.priceOf('video',{model:mo||'seedance',dur:5,meta:q?{q365:1,res:r}:{res:r}});console.log(JSON.stringify([p(0,'1080P'),p(1,'720P'),p(1,'1080P'),p(1,'480P'),p(1,'1080P','veo31')===p(1,'720P','veo31')]));process.exit()})"], cwd=ROOT, env=env, capture_output=True, text=True).stdout
    a = json.loads(p.strip().splitlines()[-1]); ok("price: 720p as listed, 1080p more, a draft less, an engine with one size unchanged", a[0] == a[1] and a[2] == round(a[1] * 1.5 + .01) and a[3] < a[1] and a[4], a)
    with sync_playwright() as pw:
        b = pw.chromium.launch(args=["--no-sandbox"])
        for (w, h, lang) in [(1280, 860, "en"), (390, 844, "ar")]:
            ctx = b.new_context(viewport={"width": w, "height": h}, has_touch=w < 768, is_mobile=w < 768); ctx.add_init_script("window.__tn279=true;window.__tn282=true"); pg = ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
            jobs = []
            def post(route):
                if route.request.method != "POST": return route.continue_()
                jobs.append(route.request.post_data_json); route.fulfill(status=200, content_type="application/json", body=json.dumps({"id": f"r{len(jobs)}", "status": "queued", "cost": 0}))
            pg.route("**/v1/jobs", post)
            pg.goto(B + "/"); pg.wait_for_function("typeof S!=='undefined'&&API.mode==='server'", timeout=30000); E = pg.evaluate; t = lang + " "
            E("l=>{S.langAsked=true;S.user={name:'T',method:'google'};AU.showAuth=false;setUILang(l);document.getElementById('modalRoot').innerHTML='';document.getElementById('langsug')?.remove();go('home')}", lang); pg.wait_for_timeout(900)
            r = E("()=>{const m=document.querySelector('.mw365'),v=document.querySelector('.home361').getBoundingClientRect(),M=document.querySelector('#main');return{n:m.querySelectorAll('.mwc365').length,src:[...m.querySelectorAll('video')].filter(x=>x.src).length,c:Math.abs((v.left)-(M.clientWidth-v.right+M.getBoundingClientRect().left*2)),w:M.scrollWidth<=M.clientWidth}}")
            ok(t + "Home: five films, nothing downloaded before it is asked for, centred, no sideways scroll", r["n"] == 5 and r["src"] == 0 and r["c"] < 24 and r["w"], r)
            E("()=>{S.draft.model='seedance';S.draft.dur=8;S.draft.q365='';S.adv361=false;S.draft.prompt='a red kite';go('video')}"); pg.wait_for_selector("[data-o93=res365]", timeout=9000)
            ok(t + "Quality is in the box without More options", E("()=>{const b=document.querySelector('.dock98 [data-o93=res365]');return b.offsetWidth>0&&/720p/.test(b.textContent)}"))
            c0 = E("+document.querySelector('.cost,[data-act=gen-video]').textContent.match(/\\d+(?!.*\\d)/)[0]"); pg.locator(".dock98 [data-o93=res365]").click(); pg.wait_for_timeout(300)
            ok(t + "the sizes the engine makes — no 4K promise", E("[...document.querySelectorAll('[data-act=res365]')].map(b=>b.dataset.v).join()") == "480P,720P,1080P"); r = E("()=>{const s=document.querySelector('.cz98>.sec93:not([hidden])').getBoundingClientRect(),b=document.querySelector('#main>.topm').getBoundingClientRect();return[s.top,b.bottom]}"); ok(t + "its panel stays under the top bar", r[0] >= r[1] - 1, r)
            pg.locator("[data-act=res365][data-v='1080P']").click(); pg.wait_for_timeout(500)
            E("()=>document.querySelector('.dock98 [data-o93=length]').click()"); ok(t + "8 s is shown as chosen", E("document.querySelector('.len132 [aria-pressed=true]')?.dataset.v") == "8")
            E("()=>{ST93().open='';persist();renderView();makeVideo()}"); pg.wait_for_timeout(900); j = jobs[-1] if jobs else {}
            ok(t + "the job asks for 1080p and says it was chosen", j.get("meta", {}).get("res") == "1080P" and j["meta"].get("q365") == 1, j)
            E("()=>{const j=S.jobs.find(x=>x.kind==='video');j.status='failed';j.error='The engine is busy';j.title=j.prompt='a red kite over the sea';S.draft.prompt='';persist();renderView()}"); pg.wait_for_timeout(300)
            ok(t + "a failed job says why; one tap puts its words back", pg.locator(".fl365").count() >= 1); pg.locator("[data-act=again365]").first.click(); pg.wait_for_timeout(300); ok(t + "words back", "red kite" in E("document.getElementById('dprompt').value"))
            E("()=>{S.adv361=true;persist();renderView()}"); pg.wait_for_timeout(400)
            if w < 768: r = E("()=>{const o=document.querySelector('.dock98 .opt93');return[o.scrollWidth,o.clientWidth,o.clientHeight,innerHeight]}"); pg.locator("[data-act=adv361]").tap(); pg.wait_for_timeout(500); ok("phone: one short row, and All options lists every one (v366)", r[2] < 60 and E("()=>[...document.querySelectorAll('.opt93 [data-o93]')].filter(b=>b.offsetWidth).length") >= 12, r); E("()=>{ALL366.on=false;renderView()}")
            E("()=>open353('moves337')"); pg.wait_for_function("document.querySelectorAll('[data-act=mv337] .on355 canvas').length===2", timeout=9000)
            r = E("()=>[...document.querySelectorAll('[data-act=mv337] .on355 canvas')].map(c=>{const d=c.getContext('2d').getImageData(c.width/2,c.height/2,1,1).data;return[c.closest('button').dataset.v,d[0]>150,d[2]>150]})")
            ok(t + "each move's tile shows its own clip", r == [["dollyIn", True, False], ["orbit", False, True]], r)
            ok(t + "the option's words are full directions", "glides straight forward" in E("()=>{S.draft.cine93.moves=['dollyIn'];return cineWords93()}"))
            E("()=>{const s=ST93();s.open='';persist();go('video')}"); pg.wait_for_timeout(500); E("()=>[...document.querySelectorAll('.pk84c')].find(b=>/style/.test(b.dataset.key||'')).click()"); pg.wait_for_function("document.querySelectorAll('.pk84o .on355 canvas.sx365').length===2", timeout=9000); pg.screenshot(path=f"/tmp/st365-{lang}.png"); ok(t + "the drawing styles move in their sheet", E("()=>[...document.querySelectorAll('canvas.sx365')].every(c=>c.offsetWidth>56&&Math.abs(c.offsetWidth-c.previousElementSibling.offsetWidth)<3)")); E("closeSheet()")
            E("()=>{const s=ST93();s.open='';persist();go('effects365')}"); pg.wait_for_function("document.querySelector('.fxt365 .on355')", timeout=8000); ok(t + "Effects: sixteen, the ready one moves", pg.locator(".fxt365").count() == 16 and E("document.querySelector('#main').scrollWidth<=document.querySelector('#main').clientWidth"))
            pg.locator(".fxt365[data-v=sand]").click(); pg.wait_for_timeout(700); ok(t + "a tap puts its words in the box, 9:16", E("[S.view,S.draft.aspect].join()") == "video,9:16" and ("رمل" if lang == "ar" else "golden sand") in E("S.draft.prompt"))
            E("go('ugcads')"); pg.wait_for_timeout(700); ok(t + "an empty tool shows a labelled example", pg.locator(".ex365 .ext365").count() == 1 and pg.locator(".ex365 video").count() == 1)
            E("()=>{S.legalDoc='terms';}"); ok(t + "no page errors", not errs, errs[:3]); ctx.close()
        b.close()
finally:
    srv.terminate(); shutil.rmtree(tmp, ignore_errors=True)
print("v365", "PASS" if not bad else "FAIL: " + ", ".join(bad)); sys.exit(1 if bad else 0)
