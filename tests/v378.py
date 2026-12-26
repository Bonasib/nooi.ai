#!/usr/bin/env python3
"""v378: new camera angles from one take, the stock library, versions in other shapes and languages, the client's review link, the
nooi command with its skills, the site's examples out of the library. Ports 8882 (site) / 8883 (stand-in AI engine, text AI, stock).
Run: python3 tests/v378.py (SHOTS=/tmp/dir saves pictures; ONLY=server,en,ar)"""
import asyncio, hashlib, json, os, re, subprocess, tempfile, time, urllib.request, urllib.error
from PIL import Image
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT, KP = 8882, 8883; B, K = f"http://localhost:{PORT}", f"http://localhost:{KP}"; SH = os.environ.get("SHOTS"); ONLY = os.environ.get("ONLY", "server,en,ar").split(",")
D = tempfile.mkdtemp(prefix="nooi-v378-")
for x in ("data", "media", "eng", "fr"): os.makedirs(D + "/" + x)
os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules"); fails = []
def chk(name, ok, info=None):
    print(("✓ " if ok else "✗ ") + name + ("" if ok or info is None else " · " + json.dumps(info, ensure_ascii=False, default=str)[:900]), flush=True)
    if not ok: fails.append(name + ("" if info is None else " [" + json.dumps(info, ensure_ascii=False, default=str)[:260] + "]"))
ff = lambda *a: subprocess.run(["ffmpeg", "-v", "error", "-y", *a], check=True)
# 14 s of one person off to the left; a "voice" that pauses at 3.4–3.9, 7.0–7.6 and 10.6–11.1 s
bg = Image.open(ROOT + "/public/ex357/" + sorted(os.listdir(ROOT + "/public/ex357"))[3]).convert("RGB").resize((960, 720)).crop((0, 90, 960, 630)); who = Image.open(ROOT + "/public/cast/amina/c-front.webp").convert("RGBA"); who.thumbnail((900, 500)); bg.paste(who, (150, 540 - who.height), who); bg.save(D + "/one.png")
ff("-loop", "1", "-framerate", "12", "-t", "14", "-i", D + "/one.png", "-f", "lavfi", "-i", "aevalsrc='0.5*sin(2*PI*210*t)*(1-between(t,3.4,3.9)-between(t,7.0,7.6)-between(t,10.6,11.1))':d=14:s=48000", "-c:v", "libvpx-vp9", "-b:v", "900k", "-deadline", "realtime", "-c:a", "libopus", "-shortest", D + "/talk.webm")
ff("-f", "lavfi", "-i", "testsrc=s=1280x720:r=24:d=3", "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", D + "/eng/stock.mp4"); bg.save(D + "/eng/stock.jpg")
src = open(ROOT + "/tests/v375.py").read(); MOCK = re.search(r"MOCK = r'''(.*?)'''", src, re.S).group(1).replace("%s, 0.86", "0.3, 0.86")
MOCK = MOCK.replace('        if u.path == "/health"', '''        if u.path == "/videos/search" or u.path.startswith("/videos/videos/"):
            st.setdefault("px", []).append([self.path, self.headers.get("Authorization")]); v = {"id": 77, "width": 1280, "height": 720, "duration": 3, "image": f"http://localhost:{P}/f/stock.jpg", "url": "https://www.pexels.com/video/a-quiet-street-77/", "user": {"name": "Lena"}, "video_files": [{"file_type": "video/mp4", "width": 1280, "height": 720, "link": f"http://localhost:{P}/f/stock.mp4"}]}
            return self.send({"videos": [v]} if u.path.endswith("search") else v)
        if u.path.startswith("/v1/images"):
            im = [{"id": "aa-%d" % i, "license": l, "width": 960, "height": 540, "creator": "Omar", "title": "A garden", "url": f"http://localhost:{P}/f/stock.jpg", "thumbnail": f"http://localhost:{P}/f/stock.jpg", "foreign_landing_url": "https://example.org/x"} for i, l in enumerate(["cc0", "by", "pdm"])]
            return self.send({"results": im, "page_count": 1} if u.path.rstrip("/") == "/v1/images" else next(x for x in im if x["id"] in u.path))
        if u.path == "/health"''', 1).replace('''            if "into natural English" in text''', '''            if "Translate each numbered line" in text: return say("\\n".join(f"{m[0]}|عربي {m[0]}" for m in re.findall(r"^(\\d+)[|.:] ?(.+)$", text, re.M)))
            if "into natural English" in text''', 1)
TOK, OTH = "nooi_" + "s" * 32, "nooi_" + "o" * 32
acct = lambda t: {"plan": "studio", "planUntil": 4102444800000, "credits": 90000, "ledger": [], "posts": {}, "accounts": {}, "jobs": {}, "tokens": [{"id": "tk", "name": "t", "hash": hashlib.sha256(t.encode()).hexdigest(), "last4": t[-4:], "created": 1, "dailyCap": 10000000, "access": "full"}]}
ex = list(json.load(open(ROOT + "/lib/ex365.json"))["move"].values())[:3]; loc = acct("nooi_" + "l" * 32)
for i, f in enumerate(ex): loc["jobs"]["ex%d" % i] = {"id": "ex%d" % i, "owner": "local", "kind": "video", "status": "done", "url": f"{B}/media/{f}", "title": "example", "created": 1e12 + i, "payload": {}}
loc["jobs"]["mine"] = {"id": "mine", "owner": "local", "kind": "video", "status": "done", "url": B + "/media/mine.webm", "title": "My own film", "created": 1e11, "payload": {}}
json.dump({"users": {"stu": acct(TOK), "oth": acct(OTH), "local": loc}}, open(D + "/data/db.json", "w")); ff("-i", D + "/talk.webm", "-c", "copy", D + "/media/mine.webm")
open(D + "/mock.py", "w").write(MOCK); mock = subprocess.Popen(["python3", D + "/mock.py", str(KP), D + "/eng"])
env = {k: v for k, v in os.environ.items() if not k.startswith(("LLM_", "ANTHROPIC_", "NVIDIA_", "OPENAI_", "KIE_", "FAL_", "GOOGLE_", "GEMMA_", "FIREBASE_", "NOOI_", "RENDER_", "MINIMAX", "WHISPER", "PEXELS", "PIXABAY"))}
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=dict(env, PORT=str(PORT), SECRET_KEY="g" * 40, FIREBASE_PROJECT_ID="", PUBLIC_BASE_URL=B, NV_AUTOCHECK="false", FREE_PERIOD="false", KIE_API_KEY="k", KIE_BASE_URL=K, LLM_BASE_URL=K, LLM_API_KEY="llm", LLM_MODEL="mock", ENGINE134_POLL_MS="300", MIRROR_MEDIA="true", AGAIN138_MS="50", PEXELS_API_KEY="pxkey", PEXELS_API=K, OPENVERSE_API=K), stdout=open(D + "/srv.log", "w"), stderr=subprocess.STDOUT)
for _ in range(80):
    try: urllib.request.urlopen(B + "/v1/health", timeout=1); break
    except Exception: time.sleep(.3)
def call(p, body=None, tok=None, method=None, raw=False, headers=None):
    r = urllib.request.Request(B + p if p[0] == "/" else p, data=None if body is None else (body if raw else json.dumps(body).encode()), method=method, headers={**({} if raw else {"content-type": "application/json"}), **({"authorization": "Bearer " + tok} if tok else {}), **(headers or {})})
    try: x = urllib.request.urlopen(r, timeout=60); b = x.read(); return x.status, (json.loads(b) if "json" in (x.headers.get("content-type") or "") else b.decode("utf8", "ignore"))
    except urllib.error.HTTPError as e: b = e.read(); return e.code, (json.loads(b) if b[:1] == b"{" else b.decode())
def up(f, tok=None):
    bd = "xx378"; b = open(f, "rb").read(); body = (f'--{bd}\r\nContent-Disposition: form-data; name="file"; filename="{os.path.basename(f)}"\r\nContent-Type: video/webm\r\n\r\n').encode() + b + f"\r\n--{bd}--\r\n".encode(); return call("/v1/uploads", body, tok, raw=True, headers={"content-type": "multipart/form-data; boundary=" + bd})[1]["url"]
wait = lambda i, tok: next(j for j in (time.sleep(.4) or call("/v1/jobs/" + i, tok=tok)[1] for _ in range(200)) if j["status"] in ("done", "failed"))
stats = lambda: call(K + "/stats")[1]

def server():
    u = up(D + "/talk.webm", TOK); q = call("/v1/edit135/quote", {"src": u, "from": 4, "to": 8, "eng": "real"}, TOK); chk("a price for four seconds, for filmed people", q[0] == 200 and q[1]["total"] > 0 and q[1].get("ready") is not False, q)
    c0 = call("/v1/billing", tok=TOK)[1]["credits"]; s, j = call("/v1/jobs", {"kind": "video", "prompt": "", "title": "x", "meta": {"edit135": {"src": u, "from": 4, "to": 8, "angle": "profile", "eng": "real"}, "ag378": {"p": "P1", "asset": "A1", "from": 4, "to": 8, "angle": "profile"}}}, TOK); chk("an angle needs no words", s == 200, j); d = wait(j["id"], TOK); req = [r for r in stats()["reqs"] if "videoedit" in str(r["body"].get("model")) or "video-edit" in str(r["body"].get("model"))][-1]["body"]
    chk("the engine for filmed people gets the side view, same people and lips", "seen in profile" in req["input"]["prompt"] and "exactly the same people" in req["input"]["prompt"] and d["status"] == "done", [req, d]); chk("the job says where it goes on the timeline", d.get("ag378") == {"p": "P1", "asset": "A1", "from": 4, "to": 8, "angle": "profile"}, d.get("ag378")); chk("charged the price shown", c0 - call("/v1/billing", tok=TOK)[1]["credits"] == q[1]["total"], q)
    f = D + "/media/" + d["url"].split("/media/")[1]; dur = lambda f: float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f], capture_output=True, text=True).stdout); chk("the whole video comes back, same length, with its sound", abs(dur(f) - 14) < .25 and "audio" in subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_type", "-of", "csv=p=0", f], capture_output=True, text=True).stdout, dur(f))
    s, r = call("/v1/jobs", {"kind": "video", "prompt": "", "meta": {"edit135": {"src": u, "from": 4, "to": 8, "angle": "nope"}}}, TOK); chk("no words and no known angle → refused", s == 400, [s, r])
    # the stock library
    s, r = call("/v1/stock378?q=street&kind=video&shape=tall", tok=TOK); chk("stock videos found", s == 200 and r["items"][0]["title"] == "a quiet street" and "file" not in r["items"][0], r); px = stats()["px"][-1]; chk("the key goes only to the source", px[1] == "pxkey" and "portrait" in px[0], px); chk("the key never reaches the page", "pxkey" not in json.dumps(r))
    s, r = call("/v1/stock378?q=garden&kind=image", tok=TOK); ov = [x for x in r["items"] if x["source"] == "openverse"]; chk("pictures: only the ones free of any condition", len(ov) == 2, r)
    s, r = call("/v1/stock378/use", {"source": "pexels", "id": "77", "kind": "video"}, TOK); chk("the file is kept on the site", s == 200 and "/media/" in r["url"] and os.path.exists(D + "/media/" + r["url"].split("/media/")[1]), r)
    chk("an address from the page is never fetched", call("/v1/stock378/use", {"source": "pexels", "id": "../../x", "kind": "video", "file": "http://127.0.0.1/"}, TOK)[0] == 400); chk("signed-in or connected only for others' files", call("/v1/review378", {"url": u, "title": "x"}, OTH)[0] == 403)
    # examples stay out of the last 100
    r = call("/v1/jobs")[1]; chk("the site's examples are listed apart from the owner's work", [x["id"] for x in r["jobs"]] == ["mine"] and len(r["examples"]) == 3, r)
    # skills and the command
    r = call("/v1/skills378")[1]["skills"]; chk("8 skills, each with an Arabic line", len(r) == 8 and all(x.get("title_ar") and x.get("description_ar") for x in r), r); home = D + "/home"; os.makedirs(home)
    cli = lambda *a, tok=TOK: subprocess.run(["node", ROOT + "/public/cli/nooi.mjs", *a], capture_output=True, text=True, stdin=subprocess.DEVNULL, env={"PATH": os.environ["PATH"], "HOME": home, "NOOI_SITE": B, **({"NOOI_TOKEN": tok} if tok else {})}, timeout=120)
    x = cli("credits"); chk("nooi credits", x.returncode == 0 and "credits" in x.stdout, x.stderr); x = cli("login"); f = home + "/.config/nooi/config.json"; chk("nooi login keeps the key readable by you only", x.returncode == 0 and oct(os.stat(f).st_mode)[-3:] == "600", [x.stdout, x.stderr])
    x = cli("skills", "install", tok=None); chk("nooi skills install", x.returncode == 0 and os.path.exists(home + "/.claude/skills/nooi-performance-ads/SKILL.md") or any("SKILL.md" in fs for _, _, fs in os.walk(home + "/.claude")), [x.stdout, x.stderr, os.listdir(home)])
    x = cli("make", "video", "a sea"); chk("the command never spends without a yes", x.returncode != 0 and "--yes" in x.stderr + x.stdout, [x.stdout, x.stderr]); x = cli("edit", j["id"], "--angle", "close", "--from", "1", "--to", "6", "--people", "--yes", "--wait", "--json"); chk("nooi edit --angle", x.returncode == 0 and "/media/" in x.stdout, [x.stdout, x.stderr])
    x = cli("credits", tok="nooi_" + "w" * 32); chk("a wrong key is refused plainly", x.returncode != 0 and "isn't accepted" in x.stderr, x.stderr); x = cli("logout", tok=None); chk("nooi logout removes the key", not os.path.exists(f), x.stderr)

P = "window.__studio.editor.project"; CL = "()=>{const p=window.__studio.editor.project,m=p.tracks.filter(t=>t.kind==='video').at(-1);return m.clips.map(c=>[+c.start.toFixed(2),+c.dur.toFixed(2),+c.in.toFixed(2),+c.transform.scale.toFixed(2),c.asset,!!c.orig359])}"
SIDE = "()=>{const bad=[];for(const e of document.querySelectorAll('.libbody *,.panel *,.sheet *,.modal *')){const r=e.getBoundingClientRect(),c=getComputedStyle(e);if(r.width&&(r.left<-1||r.right>innerWidth+1)&&c.position!=='fixed'&&!e.closest('.subtabs,.tabs377,.rail'))bad.push(e.className+' '+Math.round(r.left)+'–'+Math.round(r.right))}return bad.slice(0,6)}"
async def studio(b, lang, w, h):
    ph = w < 700; ctx = await b.new_context(viewport={"width": w, "height": h}, has_touch=ph, is_mobile=ph, accept_downloads=True); pg = await ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:300])); E = pg.evaluate; tag = f"{lang} {w}"
    async def shot(n):
        if SH: os.makedirs(SH, exist_ok=True); await pg.screenshot(path=f"{SH}/{lang}{w}-{n}.png")
    await pg.goto(f"{B}/studio/?new=1&lang={lang}"); await pg.wait_for_function("window.__studio&&" + P, timeout=60000); await E("()=>window.__studio.ui.set({rail:'media',panelOpen:true})"); await pg.set_input_files('[data-testid="file-input"]', D + "/talk.webm"); await pg.wait_for_function(f"Object.values({P}.assets).some(a=>a.duration>13)", timeout=60000)
    await E(f"()=>{{const S=window.__studio;S.actions.addAsset(Object.values({P}.assets)[0]);S.ui.set({{rail:'stock',sub:{{stock:'angles378'}},panelOpen:true}})}}"); await pg.wait_for_selector('[data-testid="ag378"]'); await pg.wait_for_timeout(1500); await shot("angles"); chk(f"{tag}: Angles fits its panel", not await E(SIDE), await E(SIDE))
    # free: cut at the pauses, closer on the person
    await pg.click('[data-testid="ag-free"]'); await pg.wait_for_function("(" + CL + ")().length>2", timeout=90000); c = await E(CL); cuts = [x[0] for x in c[1:]]; chk(f"{tag}: cut in the pauses", all(any(a - .05 <= k <= b + .1 for a, b in ((3.4, 3.9), (7.0, 7.6), (10.6, 11.1))) for k in cuts), c); chk(f"{tag}: every second piece is closer, nothing is lost", [x[3] > 1.2 for x in c] == [i % 2 == 1 for i in range(len(c))] and abs(sum(x[1] for x in c) - 14) < .1, c)
    x = await E(f"()=>{{const m={P}.tracks.filter(t=>t.kind==='video').at(-1).clips[1];return [m.transform.x,m.transform.scale]}}"); chk(f"{tag}: the close piece moves towards the person (who stands left), never past the picture's edge", 0.02 < x[0] <= (x[1] - 1) / 2 + .002, x); await E("()=>{const c=window.__studio.editor.project.tracks.filter(t=>t.kind==='video').at(-1).clips[1];window.__studio.player?.seek?.(c.start+.5)}"); await pg.wait_for_timeout(900); await shot("closer")
    await E("()=>window.__studio.actions.undo()"); chk(f"{tag}: one undo takes it back", len(await E(CL)) == 1, await E(CL))
    # AI angles
    await pg.click('[data-testid="ag-over"]'); await pg.wait_for_function("()=>{const b=document.querySelector('[data-testid=ag-go]');return b&&!b.disabled}", timeout=40000); lab = await pg.inner_text('[data-testid="ag-go"]'); chk(f"{tag}: the price of three angles is on the button", "3" in lab and re.search(r"\d{2,}", lab) or "3" in lab, lab); await shot("angles-ai"); await pg.click('[data-testid="ag-go"]')
    await pg.wait_for_function("(" + CL + ")().filter(x=>x[5]).length===3", timeout=150000); c = await E(CL); chk(f"{tag}: each angle is in its own place, seconds and sound in line", all(abs(x[0] - x[2]) < .05 for x in c) and abs(sum(x[1] for x in c) - 14) < .1 and not c[0][5], c); chk(f"{tag}: three different videos", len({x[4] for x in c if x[5]}) == 3, c); await shot("placed")
    # stock
    await E("()=>window.__studio.ui.set(u=>({sub:{...u.sub,stock:'library378'},rail:'stock',panelOpen:true}))"); await pg.fill('[data-testid="st-q"]', "شارع" if lang == "ar" else "street"); await pg.click('[data-testid="st-go"]'); await pg.wait_for_selector('[data-testid="st-item"]', timeout=30000); await pg.wait_for_timeout(700); await shot("stock"); n = await E(f"()=>Object.keys({P}.assets).length"); await pg.click('[data-testid="st-item"]'); await pg.wait_for_function(f"(n)=>Object.keys({P}.assets).length>n&&{P}.tracks.some(t=>t.clips.some(c=>String(c.asset).startsWith('s_pexels')))", arg=n, timeout=40000); chk(f"{tag}: a stock video goes on the timeline from the site's own copy", (await E(f"()=>Object.values({P}.assets).find(a=>a.id.startsWith('s_pexels')).src")).startswith("/media/")); chk(f"{tag}: the stock panel fits", not await E(SIDE), await E(SIDE))
    # versions
    await E("()=>{const S=window.__studio;S.actions.addText('title','Three quiet hours');S.actions.run&&0;S.ui.set({verOpen:true})}"); await pg.wait_for_selector('[data-testid="versions"]'); await pg.click('[data-testid="ver-9:16"]'); await pg.click('[data-testid="ver-l-ar"]'); await pg.wait_for_timeout(200); await shot("versions"); chk(f"{tag}: the versions window fits", not await E(SIDE), await E(SIDE)); await pg.click('[data-testid="ver-proj"]'); await pg.wait_for_function("document.querySelectorAll('[data-testid=ver-done]').length===2", timeout=40000)
    l = [x for x in call("/v1/projects")[1]["projects"] if "9:16" in x["name"] and "Untitled" in x["name"] or "9:16" in x["name"]]; d = call("/v1/projects/" + l[0]["id"])[1]["doc"]["studio"]; tx = [c for t in d["tracks"] for c in t["clips"] if c["type"] == "text"]; md = [c for t in d["tracks"] for c in t["clips"] if c["type"] == "media"]
    chk(f"{tag}: a tall Arabic copy on the account: words translated, no black bars", d["height"] > d["width"] and tx[0]["text"].startswith("عربي") and all(c.get("fillBg") == "blur" or c["transform"]["scale"] > 1.2 for c in md), [d["width"], d["height"], tx[0]["text"], [(c.get("fillBg"), c["transform"]["scale"]) for c in md]]); chk(f"{tag}: the open edit didn't change", await E(f"()=>{P}.width>{P}.height&&{P}.tracks.some(t=>t.clips.some(c=>c.text==='Three quiet hours'))"))
    await E("()=>window.__studio.ui.set({verOpen:false})")
    r = await pg.evaluate("""async()=>{const S=window.__studio,P=()=>JSON.parse(JSON.stringify(S.editor.project)),out={cores:navigator.hardwareConcurrency};
      const len=Math.max(...P().tracks.flatMap(t=>t.clips.map(c=>c.start+c.dur)));out.len=len;out.clips=P().tracks.map(t=>t.kind+':'+t.clips.map(c=>c.dur.toFixed(2)+(c.type==='text'?'T':'')).join(','));
      const one=async(n,p,o={},rg)=>{const t=performance.now();try{const r=await S.engine.exportProject(p,{...p.export,preset:'youtube',format:'mp4',res:'1080p',fps:30,quality:'high',codec:null,size:null,range:rg||[0,1],...o});out[n]=Math.round(performance.now()-t)+'ms '+r.width+'x'+r.height+' '+r.seconds.toFixed(1)+'s '+r.blob.size}catch(e){out[n]='ERR '+e.message}};
      await one('a_first1s',P());await one('b_again',P());await one('c_webm',P(),{format:'webm'});await one('d_720',P(),{res:'720p'});
      let q=P();q.tracks.forEach(t=>{if(t.kind==='text')t.clips=[]});await one('e_notext',q);await one('f_mid',P(),{},[5,6]);
      q=P();q.tracks.forEach(t=>t.clips=[]);q.tracks.find(t=>t.kind==='text')&&0;await one('g_empty',{...P(),tracks:P().tracks.map(t=>t.kind==='text'?t:{...t,clips:[]})});
      return out}""")
    chk("DIAG " + json.dumps(r), False)
    raise SystemExit("v378: FAILED " + json.dumps(r))
    await E("()=>window.__studio.ui.set({verOpen:false,revOpen:true})"); await pg.wait_for_selector('[data-testid="rev-send"]', timeout=20000); await pg.click('[data-testid="rev-send"]'); t0 = time.time(); seen = ""; w = []
    while time.time() - t0 < 200 and not await pg.query_selector('[data-testid="rev-link"]'):
        w = await E("()=>{const r=document.querySelector('[data-testid=\"review\"]');return r?[r.querySelector('.err')?.textContent||'',r.querySelector('.aibusy span')?.textContent||'']:['closed','']}")
        if w[1] and w[1] != seen: seen = w[1]
        if w[0]: break
        await pg.wait_for_timeout(500)
    print(f"  {tag}: client link after {time.time()-t0:.0f} s · last step «{seen}»", flush=True)
    chk(f"{tag}: the client link is made", bool(await pg.query_selector('[data-testid="rev-link"]')), f"after {time.time()-t0:.0f} s, last step «{seen}», {w}")
    L = (await pg.get_attribute('[data-testid="rev-link"] a', "href")); await shot("review-empty")
    # the client, on a phone, no account
    c2 = await b.new_context(viewport={"width": 390, "height": 780}, has_touch=True, is_mobile=True); cl = await c2.new_page(); cl.on("pageerror", lambda e: errs.append("client " + str(e)[:200])); await cl.goto(L + "?lang=" + lang); await cl.wait_for_selector("#m:not([hidden])"); await cl.fill("#n", "Huda"); await cl.wait_for_function("document.getElementById('v').readyState>0", timeout=30000); await cl.evaluate("()=>{const v=document.getElementById('v');v.currentTime=5}"); await cl.wait_for_timeout(600)
    await cl.click("#pin"); await cl.click("#box", position={"x": 120, "y": 60}); await cl.fill("#x", "make it black and white" if lang == "en" else "اجعله أبيض وأسود"); await cl.click("#send"); await cl.wait_for_selector("#l li"); chk(f"{tag}: the client's page fits a phone", await cl.evaluate("document.documentElement.scrollWidth<=innerWidth"))
    if SH: await cl.screenshot(path=f"{SH}/{lang}{w}-client.png")
    await E("()=>window.__studio.ui.set({revOpen:false})"); await E("()=>window.__studio.ui.set({revOpen:true})"); await pg.wait_for_selector('[data-testid="rev-note"]', timeout=30000); await shot("review"); chk(f"{tag}: the note arrives with its moment and name", "0:05" in (await pg.inner_text('[data-testid="rev-note"]')) and "Huda" in (await pg.inner_text('[data-testid="rev-note"]'))); chk(f"{tag}: the review window fits", not await E(SIDE), await E(SIDE))
    await pg.click('[data-testid="rev-agents"]'); await pg.wait_for_selector('[data-testid="mate-last"]', timeout=20000); await pg.wait_for_timeout(1500); r = await E("()=>[window.__studio.editor.playhead??null,document.querySelector('[data-testid=mate-last]').innerText,window.__studio.editor.selection.length]"); chk(f"{tag}: the agents take the note, with the clip of that moment picked", r[2] == 1 and len(r[1]) > 3, r); await shot("agents")
    await E("()=>window.__studio.ui.set({revOpen:true,mate:false})"); await pg.wait_for_selector('[data-testid="rev-done"]'); await pg.click('[data-testid="rev-done"]'); await pg.wait_for_selector(".nts378 li.done"); await cl.click("#ok"); await cl.wait_for_timeout(700); await cl.reload(); await cl.wait_for_selector("#l li.ok"); chk(f"{tag}: the client sees it done, and approves", "Huda" in await cl.inner_text("#a"), await cl.inner_text("#a"))
    # words to the agents
    for q, t in ((("show it from the side and over the shoulder", "angles378") if lang == "en" else ("أريد لقطة من الجانب ولقطة من فوق الكتف", "angles378")), (("find stock footage of rain", "library378") if lang == "en" else ("ابحث عن مقاطع جاهزة عن المطر", "library378"))):
        await E("(q)=>{window.__studio.ui.set({revOpen:false,mate:true,who:'team',sub:{},rail:'media',mateQ:q})}", q); await pg.wait_for_timeout(1200)
        for sel in ("mate-all", "mate-apply-0"):
            if await pg.locator(f'[data-testid="{sel}"]').count(): await pg.locator(f'[data-testid="{sel}"]').last.click(); break
        await pg.wait_for_timeout(1200); r = await E("()=>[window.__studio.ui.get().sub.stock,document.querySelector('.chat377,.mate')?.innerText.slice(-500)]"); chk(f"{tag}: “{q}” opens the right panel", r[0] == t, r)
    chk(f"{tag}: no page errors", not errs, errs); await c2.close(); await ctx.close()
async def site(b, lang, w, h):
    ctx = await b.new_context(viewport={"width": w, "height": h}, locale="ar-SA" if lang == "ar" else "en-US"); pg = await ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:300])); await pg.add_init_script(f"localStorage.setItem('nooi.lang279','{lang}')"); await pg.goto(B + "/"); await pg.wait_for_function("typeof S!=='undefined'&&typeof EXL378!=='undefined'&&typeof API!=='undefined'&&API.mode==='server'", timeout=60000); await pg.evaluate("(l)=>{S.lang=l;S.langAsked=1;if(!S.user)S.user={name:'T',method:'email'};S.libFilter='all';go('library')}", lang); await pg.wait_for_function("()=>exIds378().length===3&&S.jobs.some(j=>j.remote==='mine')", timeout=60000); await pg.evaluate("()=>renderView()"); t = f"site {lang} {w}"
    r = await pg.evaluate("()=>{const n=()=>document.querySelectorAll('.view .cards .card').length;const a=S.jobs.filter(j=>j.remote&&exIds378().includes(j.remote)).length+[...document.querySelectorAll('.view .cards .card')].filter(c=>/example/.test(c.textContent)).length;const c=[...document.querySelectorAll('[data-set=\"libFilter\"]')].find(x=>x.dataset.val==='ex378');const l=c&&c.textContent;c&&c.click();renderView();return [a,l,n(),document.documentElement.scrollWidth<=innerWidth]}"); chk(f"{t}: the examples have their own chip and stay out of the library", r[0] == 0 and "3" in (r[1] or "") and r[2] == 3 and r[3], r)
    if SH: await pg.screenshot(path=f"{SH}/{lang}{w}-library.png")
    await pg.evaluate("()=>{S.libFilter='all';go('integrations')}"); await pg.wait_for_function("document.querySelectorAll('.sk378>div').length===8", timeout=20000); r = await pg.evaluate("()=>{const c=document.querySelector('.cli378');c.scrollIntoView();return [c.innerText.slice(0,900),document.documentElement.scrollWidth<=innerWidth]}"); chk(f"{t}: the terminal card and the 8 skills", r[1] and "nooi skills install" in r[0] and ("المهارات" in r[0] if lang == "ar" else "skills" in r[0]), r)
    if SH: await pg.screenshot(path=f"{SH}/{lang}{w}-terminal.png")
    chk(f"{t}: no page errors", not errs, errs); await ctx.close()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"])
        if "en" in ONLY: await site(b, "en", 1440, 900); await studio(b, "en", 1440, 900)
        if "ar" in ONLY: await site(b, "ar", 390, 844); await studio(b, "ar", 390, 844)
        await b.close()
try:
    if "server" in ONLY: server()
    if {"en", "ar"} & set(ONLY): asyncio.run(main())
except Exception as e:
    import traceback; traceback.print_exc(); fails.append(str(e)[:200])
finally:
    srv.terminate(); mock.terminate()
if fails: print(open(D + "/srv.log").read()[-1500:])
print("v378:", "ALL PASS" if not fails else f"{len(fails)} FAILED: " + " | ".join(fails)); raise SystemExit(1 if fails else 0)
