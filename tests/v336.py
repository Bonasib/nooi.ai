# v336 — the library of real sounds and 120 Hz motion in nooi Studio. A real nooi server, a stand-in AI engine whose sound-effects
# model makes a real sound for the words it gets; the clip conversion runs the real ffmpeg on this machine.
#  · library: 244 sounds in 19 categories (cars, people, footsteps on snow / water / dirt / porcelain / parquet, hits, shots & aircraft &
#    drones, phones & classic rings, bells, nature, spills, clocks, machines, clicks, breaks & tears, cameras, beeps, writing, zippers,
#    home, ads & news); asking for one makes it once (as the site, nobody's credits), the length and words reach the engine, the
#    second ask uses the same file, a customer's asks are limited, staff make all; the studio panel lists, searches (EN/AR), plays
#    and adds a library sound at the playhead (it stays on the server — no upload)
#  · 120 Hz: a 30 fps clip becomes 120 fps with real in-between frames (a moving bar sits half-way between its 30 fps places, not
#    on one of them), same length and look on the timeline, "Back" restores it; the export dialog offers 120 fps and the note;
#    a 120 fps export comes out at 120 fps
# Run: python3 tests/v336.py
import asyncio, hashlib, json, os, re, subprocess, sys, tempfile, time, urllib.request
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT, KPORT = 8836, 8837; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v336-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.makedirs(D + "/eng"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
TOK = "nooi_" + "q" * 32
json.dump({"users": {"local": {"plan": "studio", "planUntil": 4102444800000, "credits": 90000, "ledger": [], "posts": {}, "accounts": {}, "jobs": {}},
  "cus": {"plan": "pro", "planUntil": 4102444800000, "credits": 500, "ledger": [], "posts": {}, "accounts": {}, "jobs": {}, "tokens": [{"id": "tkq", "name": "t", "hash": hashlib.sha256(TOK.encode()).hexdigest(), "last4": "qqqq", "created": 1, "access": "full", "dailyCap": 5000, "approvePosts": False}]}}}, open(D + "/data/db.json", "w"))
FF = lambda *a: subprocess.run(["ffmpeg", "-v", "error", "-y", *a], check=True, timeout=300, stdin=subprocess.DEVNULL)
# a white bar moving 16 px a frame at 30 fps on black (VP9, so the test browser can play it)
FF("-f", "lavfi", "-i", "color=c=black:s=640x360:r=30:d=3", "-f", "lavfi", "-i", "color=c=white:s=24x80:r=30:d=3", "-filter_complex", "[0][1]overlay=x='mod(n*16,600)':y=140:eval=frame", "-c:v", "libvpx-vp9", "-deadline", "realtime", "-b:v", "1M", D + "/bar30.webm")
MOCK = r'''
import json, sys, urllib.parse, subprocess, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
P, DIR = int(sys.argv[1]), sys.argv[2]; st = {"reqs": []}; LOCK = threading.Lock()
class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def send(self, o, code=200):
        b = json.dumps(o).encode(); self.send_response(code); self.send_header("content-type", "application/json"); self.send_header("content-length", str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_GET(self):
        u = urllib.parse.urlparse(self.path); q = urllib.parse.parse_qs(u.query)
        if u.path == "/stats": return self.send(st)
        if u.path.startswith("/f/"):
            b = open(DIR + "/" + u.path[3:], "rb").read(); self.send_response(200); self.send_header("content-length", str(len(b))); self.end_headers(); return self.wfile.write(b)
        tid = (q.get("taskId") or [""])[0]
        return self.send({"code": 200, "data": {"state": "success", "resultJson": json.dumps({"resultUrls": [f"http://localhost:{P}/f/{tid}.mp3"]})}})
    def do_POST(self):
        n = int(self.headers.get("content-length") or 0); j = json.loads(self.rfile.read(n) or b"{}"); u = urllib.parse.urlparse(self.path)
        if u.path.endswith("credit"): return self.send({"code": 200, "data": 5})
        with LOCK: tid = "t%d" % (len(st["reqs"]) + 1); st["reqs"].append({"model": j.get("model"), "input": j.get("input")})
        d = float((j.get("input") or {}).get("duration_seconds") or 2)
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"anoisesrc=d={d}:c=brown:a=0.4", DIR + "/" + tid + ".mp3"], check=True)
        return self.send({"code": 200, "data": {"taskId": tid}})
ThreadingHTTPServer(("127.0.0.1", P), H).serve_forever()
'''
open(D + "/mock.py", "w").write(MOCK)
fails = []
def chk(name, ok, info=None):
    print(("ok   " if ok else "FAIL ") + name + ("" if ok or info is None else " · " + json.dumps(info, ensure_ascii=False, default=str)[:700]), flush=True)
    if not ok: fails.append(name)
def api(p, body=None, tok=None):
    req = urllib.request.Request(B + p, data=json.dumps(body).encode() if body is not None else None, method="POST" if body is not None else "GET", headers={"content-type": "application/json", **({"authorization": "Bearer " + tok} if tok else {})})
    try:
        with urllib.request.urlopen(req, timeout=120) as r: return json.loads(r.read())
    except urllib.error.HTTPError as e:
        try: return {"_status": e.code, **json.loads(e.read() or b"{}")}
        except Exception: return {"_status": e.code}
def probe(f):
    j = json.loads(subprocess.run(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", f], capture_output=True, text=True).stdout or "{}")
    v = next((s for s in j.get("streams", []) if s.get("codec_type") == "video"), {}); a, b = (v.get("avg_frame_rate") or "0/1").split("/")
    return {"fps": round(float(a) / float(b or 1), 2) if float(b or 1) else 0, "dur": round(float((j.get("format") or {}).get("duration") or 0), 2), "audio": any(s.get("codec_type") == "audio" for s in j.get("streams", []))}
def stats(): return json.loads(urllib.request.urlopen(f"http://localhost:{KPORT}/stats", timeout=10).read())

def library():
    lib = api("/v1/sfxlib"); cats = lib.get("cats", []); ids = [x["id"] for g in cats for x in g["items"]]
    want = {"cars", "people", "steps", "hits", "air", "phone", "bells", "nature", "water", "clocks", "machines", "clicks", "breaks", "camera", "beeps", "scribbles", "zips", "home", "media"}
    chk("library: 244 sounds in the 19 categories asked for", len(ids) == 244 and len(set(ids)) == 244 and {g["cat"] for g in cats} == want, [len(ids), [g["cat"] for g in cats]])
    names = {x["id"]: x for g in cats for x in g["items"]}
    chk("library: footsteps on snow, water, dirt, porcelain and parquet; classic phone ring; zipper; drone; spill; clock ticks",
        all(k in names for k in ["steps-snow", "steps-water", "steps-dirt", "steps-tile", "steps-parquet", "phone-classic", "zip-open", "drone", "spill", "clock-tick", "glass-break", "paper-tear", "dslr", "beep", "scribble", "gears", "thunder", "fire", "river"]) and names["steps-tile"]["ar"] == "خطوات على البورسلان")
    r = api("/v1/sfxlib/steps-snow/make", {}, TOK)
    chk("a customer asks for a sound → it is being made", r.get("status") == "rendering", r)
    for _ in range(60):
        it = next(x for g in api("/v1/sfxlib")["cats"] for x in g["items"] if x["id"] == "steps-snow")
        if it["url"]: break
        time.sleep(1)
    req = [q for q in stats()["reqs"] if str(q["model"]).startswith("elevenlabs/sound-effect")]
    chk("…made once on the engine's sound model with its words and length, kept on this server", it["url"] and it["url"].startswith("/media/") and len(req) == 1 and req[0]["input"].get("duration_seconds") == 6 and "snow" in req[0]["input"].get("text", ""), [it, req])
    db = json.load(open(D + "/data/db.json")); cus = db["users"]["cus"]
    chk("…nobody's credits used (the customer's balance is the same)", cus.get("credits") == 500, cus.get("credits"))
    r2 = api("/v1/sfxlib/steps-snow/make", {}, TOK)
    chk("asking again uses the same file (no second job)", r2.get("url") == it["url"] and len([q for q in stats()["reqs"] if str(q["model"]).startswith("elevenlabs/sound-effect")]) == 1, r2)
    chk("an unknown sound is refused", api("/v1/sfxlib/nope/make", {}, TOK).get("_status") == 404)
    lim = [api(f"/v1/sfxlib/{i}/make", {}, TOK).get("_status") for i in ids[1:45]]
    chk("a customer can ask for 40 new sounds an hour", 429 in lim, lim[-6:])
    chk("only staff make the whole library", api("/v1/admin/sfxlib/make", {}, TOK).get("_status") == 403)
    return it["url"]

async def studio(p, lang, vw, vh, snd_url):
    b = await p.chromium.launch(); ctx = await b.new_context(viewport={"width": vw, "height": vh}, locale="ar" if lang == "ar" else "en-US")
    pg = await ctx.new_page(); errs = []; E = pg.evaluate; pg.on("pageerror", lambda e: errs.append(str(e)[:300])); tag = "AR phone: " if lang == "ar" else ""
    await pg.add_init_script("try{localStorage.setItem('nooi-studio-ui',JSON.stringify({lang:'" + lang + "'}))}catch(e){}")
    await pg.goto(B + "/studio/"); await pg.wait_for_function("window.__studio&&window.__studio.player", timeout=30000); await pg.wait_for_timeout(1500)
    # ---- the library panel
    await E("()=>window.__studio.ui.set({rail:'audio',panelOpen:true,sub:{audio:'sfx'}})"); await pg.wait_for_timeout(600)
    if not await E("()=>!!document.querySelector('[data-testid=sfxlib-search]')"):
        await E("()=>{const b=[...document.querySelectorAll('button')].find(x=>/sound effects|المؤثرات الصوتية/i.test(x.textContent)&&x.closest('.e-sub,.chips,[role=tablist],.subtabs'));b&&b.click()}"); await pg.wait_for_timeout(800)
    await pg.wait_for_selector('[data-testid=sfxlib-search]', timeout=15000)
    n = await E("()=>document.querySelectorAll('[data-testid^=sfxlib-]:not([data-testid^=sfxlib-add]):not([data-testid^=sfxlib-make]):not([data-testid=sfxlib-search]):not([data-testid=sfxlib-makeall])').length")
    chk(tag + "the studio lists the library (244 sounds, 19 categories + All)", n == 244 and await E("()=>document.querySelectorAll('[data-testid^=sfxcat-]').length") == 20, n)
    await pg.fill('[data-testid=sfxlib-search]', "بورسلان" if lang == "ar" else "porcelain"); await pg.wait_for_timeout(250)
    hit = await E("()=>[...document.querySelectorAll('.sfxi[data-testid^=sfxlib-]')].map(x=>x.dataset.testid)")
    chk(tag + "searching finds footsteps on porcelain", hit == ["sfxlib-steps-tile"], hit)
    await pg.fill('[data-testid=sfxlib-search]', ""); await pg.click('[data-testid=sfxcat-steps]'); await pg.wait_for_timeout(200)
    st = await E("()=>[...document.querySelectorAll('.sfxi[data-testid^=sfxlib-]')].map(x=>x.dataset.testid)")
    chk(tag + "the Footsteps category shows only footsteps", len(st) == 13 and all(x.startswith("sfxlib-steps") for x in st), st)
    await E("()=>{const S=window.__studio;S.editor.run('t',p=>{const tt=p.tracks.find(t=>t.kind==='text');tt.clips=[S.core.textClip('timeline',0,{dur:8})]});S.editor.select([]);S.player.seek(1.5)}"); await pg.wait_for_timeout(300)
    await pg.click('[data-testid=sfxlib-add-steps-snow]'); await pg.wait_for_timeout(1500)
    cl = await E("()=>{const p=window.__studio.editor.project;const c=p.tracks.flatMap(t=>t.clips).find(c=>c.asset&&p.assets[c.asset]&&p.assets[c.asset].src&&p.assets[c.asset].src.includes('/media/'));return c?{src:p.assets[c.asset].src,start:c.start,dur:c.dur,kind:p.assets[c.asset].kind}:null}")
    chk(tag + "a library sound goes on the timeline at the playhead, from the server", cl and cl["src"] == snd_url and abs(cl["start"] - 1.5) < 0.05 and abs(cl["dur"] - 6) < 0.5 and cl["kind"] == "audio", cl)
    if lang == "ar": chk(tag + "no page errors", not errs, errs[:3]); await b.close(); return
    # ---- 120 Hz on a real 30 fps clip
    await E("()=>{const e=window.__studio.editor;e.run('clear',p=>{for(const t of p.tracks)t.clips=[];p.transitions=[];p.assets={}});e.select([]);window.__studio.ui.set({rail:'media',panelOpen:true})}")
    await pg.set_input_files('[data-testid="file-input"]', [D + "/bar30.webm"])
    await pg.wait_for_function("()=>Object.keys(window.__studio.editor.project.assets).length===1", timeout=30000); await pg.wait_for_timeout(500)
    cid = await E("()=>{const S=window.__studio,a=Object.values(S.editor.project.assets)[0],c=S.actions.addAsset(a,0);S.editor.run('trim',p=>{const k=p.tracks.flatMap(t=>t.clips).find(x=>x.id===c.id);k.in=0.5;k.dur=2});S.editor.select([c.id]);S.ui.set({inspector:'video',panelOpen:true});return c.id}")
    await pg.wait_for_timeout(800)
    await E("()=>{const d=[...document.querySelectorAll('details')].filter(x=>!x.open);d.forEach(x=>x.open=true)}"); await pg.wait_for_timeout(300)
    chk("the clip's settings have “Make it 120 Hz” and 60 Hz", await E("()=>!!document.querySelector('[data-testid=hz-120]')&&!!document.querySelector('[data-testid=hz-60]')"))
    t0 = time.time(); await pg.click('[data-testid=hz-120]')
    await pg.wait_for_function("()=>!!document.querySelector('[data-testid=hz-on]')", timeout=240000)
    c = await E("(id)=>{const p=window.__studio.editor.project,c=p.tracks.flatMap(t=>t.clips).find(x=>x.id===id);return {asset:p.assets[c.asset],hz:c.hz,hzIn:c.hzIn,in:c.in,dur:c.dur,start:c.start}}", cid)
    f = D + "/media/" + c["asset"]["src"].split("/media/")[-1]; pr = probe(f)
    chk("the clip is now a 120 fps file of the same part (2 s), same place on the timeline", pr["fps"] == 120 and abs(pr["dur"] - 2) < 0.15 and c["hz"] == 120 and c["hzIn"] == 0.5 and c["in"] == 0 and c["dur"] == 2 and c["start"] == 0, [pr, c, round(time.time() - t0, 1)])
    # real in-between frames: the bar at 120 fps frame 2 (half-way between two 30 fps frames) sits half-way between their places
    def barx(src, i, fps):
        raw = subprocess.run(["ffmpeg", "-v", "error", "-i", src, "-vf", f"select=eq(n\\,{i}),format=gray,crop=640:2:0:180", "-frames:v", "1", "-f", "rawvideo", "-"], capture_output=True).stdout[:640]
        xs = [k for k, v in enumerate(raw) if v > 128]; return (sum(xs) / len(xs)) if xs else None
    x0, x2, x4 = barx(f, 0, 120), barx(f, 2, 120), barx(f, 4, 120)
    chk("the new frames are made from the motion: half-way frame = the bar half-way (not a copy of either side)", None not in (x0, x2, x4) and abs(x2 - (x0 + x4) / 2) < 4 and abs(x4 - x0 - 16) < 4, [x0, x2, x4])
    await pg.click('[data-testid=hz-back]'); await pg.wait_for_timeout(500)
    back = await E("(id)=>{const p=window.__studio.editor.project,c=p.tracks.flatMap(t=>t.clips).find(x=>x.id===id);return {name:p.assets[c.asset].name,in:c.in,hz:c.hz}}", cid)
    chk("Back restores the original clip and its trim", back["in"] == 0.5 and not back["hz"] and "Hz" not in back["name"], back)
    # ---- the export dialog at 120
    await E("()=>window.__studio.ui.set({exportOpen:true})"); await pg.wait_for_timeout(800)
    await E("()=>{const b=[...document.querySelectorAll('[role=dialog] button')].find(x=>x.textContent.trim()==='120');b&&b.click()}"); await pg.wait_for_timeout(400)
    chk("the export offers 120 fps and says the clips can be made 120 Hz", await E("()=>!!document.querySelector('[data-testid=hz-exp]')&&!!document.querySelector('[data-testid=hz-exp-all]')"))
    await pg.click('[data-testid=hz-exp-all]')
    await pg.wait_for_function("()=>!!document.querySelector('[data-testid=hz-exp-ok]')", timeout=240000)
    chk("“Make all clips 120 Hz” from the export dialog", True)
    await E("()=>window.__studio.ui.set({exportOpen:false})")
    out = await E("""async()=>{const S=window.__studio;const r=await S.engine.exportProject(S.editor.project,{format:'webm',res:'720p',fps:120,quality:'medium'});const b=new Uint8Array(await r.blob.arrayBuffer());let s='';for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode.apply(null,b.subarray(i,i+8192));return btoa(s)}""")
    import base64; open(D + "/out.webm", "wb").write(base64.b64decode(out)); po = probe(D + "/out.webm")
    nfr = int(subprocess.run(["ffprobe", "-v", "error", "-count_frames", "-select_streams", "v:0", "-show_entries", "stream=nb_read_frames", "-of", "csv=p=0", D + "/out.webm"], capture_output=True, text=True).stdout.strip() or 0)
    chk("a 120 fps export has 120 frames a second", abs(nfr - 240) <= 3, [nfr, po])
    chk("no page errors", not errs, errs[:3])
    await b.close()

async def main():
    async with async_playwright() as p:
        await studio(p, "en", 1440, 900, SND)
        await studio(p, "ar", 390, 844, SND)

env = {k: v for k, v in os.environ.items() if not k.startswith(("LLM_", "ANTHROPIC_", "NVIDIA_", "OPENAI_", "KIE_", "FAL_", "GOOGLE_", "FIREBASE_", "NOOI_", "FREE_PERIOD", "RENDER_"))}
mk = subprocess.Popen([sys.executable, D + "/mock.py", str(KPORT), D + "/eng"], stdout=subprocess.DEVNULL, stderr=open(D + "/mock.log", "w"))
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=dict(env, PORT=str(PORT), SECRET_KEY="w" * 40, FIREBASE_PROJECT_ID="", PUBLIC_BASE_URL=B, NV_AUTOCHECK="false", AGENTS_AUTO_LEARN="false",
    KIE_API_KEY="kk", KIE_BASE_URL=f"http://localhost:{KPORT}", MIRROR_MEDIA="true", FREE_PERIOD="false"), stdout=open(D + "/srv.log", "w"), stderr=subprocess.STDOUT)
try:
    for _ in range(80):
        try: urllib.request.urlopen(B + "/v1/health", timeout=1); break
        except Exception: time.sleep(0.5)
    SND = library()
    asyncio.run(main())
finally: srv.terminate(); mk.terminate()
print("v336:", "ALL OK" if not fails else f"{len(fails)} FAILED: {fails}")
sys.exit(1 if fails else 0)
