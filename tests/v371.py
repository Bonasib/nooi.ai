# v371: an AI agent (an MCP client with a connection token) builds a video in nooi Studio from nothing — a project, its own motion
# code, titles, a motion graphic, library files, real sounds, keyframes, transitions, the beats — while the editor has it open: every
# request appears there as one undo step; it looks at exact frames, hears that its code is broken, asks the editor's own agents for
# something in words, exports the file. Nothing is lost when both sides change the project; a read-only connection only looks;
# another project the agent works on is offered. English computer + Arabic phone. Nothing here spends credits.
import asyncio, base64, io, json, math, os, struct, subprocess, sys, tempfile, time, urllib.request, wave
from playwright.async_api import async_playwright
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8874; B = f"http://localhost:{PORT}"; SH = os.environ.get("SHOTS"); fails = []
def chk(n, ok, info=None):
    print(("✓ " if ok else "✗ ") + n + ("" if ok or info is None else " · " + json.dumps(info, ensure_ascii=False, default=str)[:700]), flush=True)
    if not ok: fails.append(n)
D = tempfile.mkdtemp(prefix="nooi-v371-"); [os.makedirs(D + x) for x in ("/data", "/media")]
for x in ("public", "node_modules"): os.symlink(f"{ROOT}/{x}", f"{D}/{x}")
ff = lambda *a: subprocess.run(["ffmpeg", "-v", "error", "-y", *a], check=True)
ff("-f", "lavfi", "-i", "color=red:s=640x360:r=30:d=4", "-f", "lavfi", "-i", "color=blue:s=640x360:r=30:d=4", "-filter_complex", "[0][1]concat=n=2:v=1", "-c:v", "libvpx-vp9", "-b:v", "500k", "-deadline", "realtime", D + "/media/two.webm")
Image.new("RGB", (800, 600), (20, 160, 60)).save(D + "/media/green.png")
sr = 22050; w = wave.open(D + "/media/song.wav", "wb"); w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); n = sr * 16; step = 60 / 120
w.writeframes(b"".join(struct.pack("<h", int(22000 * math.exp(-(((i / sr) % step) * 22)) * math.sin(2 * math.pi * 70 * i / sr))) for i in range(n))); w.close()
J = lambda i, k, f: {"id": i, "kind": k, "status": "done", "progress": 1, "url": f"{B}/media/{f}", "title": f, "created": 1, "payload": {"prompt": ""}}
json.dump({"users": {"local": {"plan": "studio", "credits": 500, "ledger": [], "jobs": {"jv": J("jv", "video", "two.webm"), "ji": J("ji", "image", "green.png"), "js": J("js", "music", "song.wav")}}}}, open(D + "/data/db.json", "w"))
env = {k: v for k, v in os.environ.items() if not k.startswith(("LLM_", "ANTHROPIC_", "NVIDIA_", "KIE_", "GOOGLE_", "LOCAL_LLM", "GEMMA_", "MINIMAX_"))}
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=dict(env, PORT=str(PORT), SECRET_KEY="s" * 40, FIREBASE_PROJECT_ID="", PUBLIC_BASE_URL=B, NV_AUTOCHECK="false", AGENTS_AUTO_LEARN="false"), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
def http(p, body=None, method=None):
    r = urllib.request.Request(B + p, data=None if body is None else json.dumps(body).encode(), headers={"Content-Type": "application/json"}, method=method or ("GET" if body is None else "POST"))
    try:
        with urllib.request.urlopen(r, timeout=120) as f: return json.loads(f.read())
    except urllib.error.HTTPError as e: return {"http": e.code, **json.loads(e.read() or b"{}")}
for _ in range(80):
    try: http("/v1/health"); break
    except Exception: time.sleep(.25)
TK = http("/v1/tokens", {"name": "Claude"}).get("token"); RO = http("/v1/tokens", {"name": "Reader"}).get("token"); k = [0]
http("/v1/tokens/" + [t for t in http("/v1/tokens")["tokens"] if t["name"] == "Reader"][0]["id"], {"access": "read"}, "PUT")
def mcp(name, args=None, tk=None):
    k[0] += 1; r = http("/mcp?token=" + (tk or TK), {"jsonrpc": "2.0", "id": k[0], "method": "tools/call", "params": {"name": name, "arguments": args or {}}})["result"]; T = [c["text"] for c in r["content"] if c["type"] == "text"]; im = [c["data"] for c in r["content"] if c["type"] == "image"]
    try: o = json.loads(T[0]) if T else {}
    except Exception: o = {"text": T[0]}
    return {"err": bool(r.get("isError")), "o": o, "T": T, "im": [Image.open(io.BytesIO(base64.b64decode(x))).convert("RGB") for x in im]}
tool = lambda *a, **kw: asyncio.to_thread(mcp, *a, **kw)
WATCH = """const x = m.ctx, u = m.u; x.fillStyle = "#101418"; x.fillRect(0, 0, m.W, m.H); x.translate(m.W / 2, m.H / 2);
const k = M.interpolate(m.t, [0, 0.8], [0, 1]), R = u * 0.3;
x.lineWidth = u * 0.02; x.strokeStyle = "#ffffff"; x.beginPath(); x.arc(0, 0, R, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2); x.stroke();
x.globalAlpha = M.interpolate(m.t, [1, 1.4], [0, 1]); x.fillStyle = "#ffcc00"; x.beginPath(); x.arc(0, 0, R * 0.9, 0, 7); x.fill();"""
near = lambda p, q, d=45: all(abs(a - b) < d for a, b in zip(p, q))
P = "()=>{const p=window.__studio.editor.project;return {name:p.name,w:p.width,h:p.height,past:window.__studio.editor.past.filter(x=>x.label==='AI agent').length,beats:p.beats.length,tr:p.transitions.length,clips:p.tracks.flatMap(t=>t.clips.map(c=>({t:t.name,id:c.id,name:c.name,start:c.start,dur:c.dur,x:c.transform.x})))}}"
async def main():
    async with async_playwright() as pw:
        # ---- what the agent is told
        ls = http("/mcp?token=" + TK, {"jsonrpc": "2.0", "id": 1, "method": "tools/list"})["result"]["tools"]; nm = [t["name"] for t in ls]; ini = http("/mcp?token=" + TK, {"jsonrpc": "2.0", "id": 1, "method": "initialize"})["result"]
        chk("nine studio tools and a sound maker, and the first words point to the guide", sum(x.startswith("nooi_studio_") for x in nm) == 9 and "nooi_generate_sound" in nm and "nooi_studio_guide" in ini["instructions"], nm)
        g = [mcp("nooi_studio_guide", {"topic": t})["T"][0] for t in ("start", "edits", "motion_code")]; c1 = mcp("nooi_studio_catalog")["o"]; c2 = mcp("nooi_studio_catalog", {"kind": "graphics", "search": "price tag"})["o"]; c3 = mcp("nooi_studio_catalog", {"kind": "sounds", "search": "مطر"})["o"]; c4 = mcp("nooi_studio_catalog", {"kind": "transitions", "search": "whip"})["o"]
        chk("the guide and the catalog: graphics with their fields, sounds by an Arabic word", all(len(x) > 1500 for x in g) and len(c1["kinds"]) >= 11 and c2["items"][0].get("fields") and any(x["id"] == "rain" for x in c3["items"]) and any(x["id"] == "whipL" for x in c4["items"]), [c1, c2["items"][:1], c3["found"]])
        # ---- a project from nothing, opened by the user
        new = mcp("nooi_studio_new", {"name": "Chrono", "aspect": "16:9", "background": "#000000"})["o"]; pid = new["project_id"]; chk("a new project with an address to open", pid.startswith("st") and new["open"] == f"{B}/studio/?project={pid}" and new["size"] == "1920x1080", new)
        b = await pw.chromium.launch(args=["--use-gl=swiftshader", "--enable-unsafe-swiftshader"]); ctx = await b.new_context(viewport={"width": 1440, "height": 900}, locale="en"); pg = await ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        async def there(q, ms=20000):
            try: await pg.wait_for_function(q, timeout=ms); return True
            except Exception: return False
        # an Arabic font that comes in pieces, the Arabic one a second late (as Google serves it)
        async def fcss(r): await r.fulfill(status=200, content_type="text/css", body="".join(f"@font-face{{font-family:'Aref Ruqaa';font-weight:400;src:url(https://fonts.gstatic.com/{n}.ttf) format('truetype');unicode-range:{u}}}" for n, u in (("la", "U+0-FF"), ("ar", "U+600-6FF"))))
        async def fttf(r):
            if "/ar." in r.request.url: await asyncio.sleep(1)
            await r.fulfill(status=200, content_type="font/ttf", headers={"Access-Control-Allow-Origin": "*"}, body=open("/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf", "rb").read())
        await pg.route("https://fonts.googleapis.com/css2?family=Aref*", fcss); await pg.route("https://fonts.gstatic.com/*.ttf", fttf)
        await pg.goto(new["open"] + "&lang=en"); chk("that address opens it from the account", await there("window.__studio&&window.__studio.editor.project.name==='Chrono'", 40000))
        e1 = [{"do": "motion_code", "at": 0, "length": 3, "code": WATCH, "as": "watch"}, {"do": "text", "text": "TIME, *drawn*", "at": 1.5, "length": 1.5, "as": "title", "style": {"accent": "#ff2222", "size": 0.12, "font": "Inter"}, "place": {"y": 0.38}, "anim_in": "none"},
              {"do": "media", "library_id": "jv", "trim_start": 1, "length": 2, "as": "red", "fit": "fill", "at": 3}, {"do": "media", "library_id": "jv", "trim_start": 5, "length": 2, "as": "blue"}, {"do": "transition", "clip": "red", "transition": "whipL", "seconds": 0.4},
              {"do": "media", "library_id": "ji", "track": "over", "at": 5.5, "length": 1, "place": {"x": 0.3, "scale": 0.3}, "as": "logo"}, {"do": "graphic", "graphic": "ti-marker", "at": 3.4, "length": 1, "props": {"text": "Swiss made"}, "as": "mark"},
              {"do": "media", "sound": "rain", "at": 0, "length": 7, "volume": 0.2}, {"do": "media", "sound": "thunder", "hit_at": 3}, {"do": "keyframes", "clip": "title", "points": {"scale": [[0, 0.7], [0.4, 1, "easeOut"]]}}]
        r = await tool("nooi_studio_edit", {"project_id": pid, "edits": e1, "note": "the watch draws itself, two shots"}); chk("ten edits in one request", not r["err"] and len(r["o"]["did"]) == 10 and r["o"]["seconds"] == 7 and "seen" in r["o"], r["T"])
        ok = await there("window.__studio.editor.project.tracks.flatMap(t=>t.clips).length>=9"); s = await pg.evaluate(P); A = {c["name"]: c for c in s["clips"]}; srvp = http("/v1/projects/" + pid)["doc"]["studio"]; ids = lambda q: sorted(c["id"] for t in q["tracks"] for c in t["clips"])
        chk("the open editor shows them as one undo step, the same clips with the same ids as on the account", ok and s["past"] == 1 and sorted(c["id"] for c in s["clips"]) == ids(srvp) and s["tr"] == 1 and A["red"]["start"] == 3 and A["blue"]["start"] == 5 and abs(A["Thunder"]["start"] - (3 - .743)) < .04, s)
        # ---- exact frames
        L = await tool("nooi_studio_look", {"project_id": pid, "times": [0.4, 2.5, 4.4, 6]}); im = L["im"]; T = [json.loads(x) for x in L["T"] if x.startswith("{")]; c = lambda i, x, y: im[i].getpixel((int(im[i].width * x), int(im[i].height * y)))
        half = [c(0, .5 + .3 * 9 / 16 * math.cos(a), .5 + .3 * math.sin(a)) for a in (0, math.pi)] if len(im) == 4 else []
        chk("four exact frames: the ring half drawn, then the gold face; the red shot; the logo over the blue one", len(im) == 4 and im[0].size == (640, 360) and near(half[0], (255, 255, 255)) and near(half[1], (16, 20, 24)) and near(c(1, .5, .5), (255, 204, 0)) and near(c(2, .5, .15), (254, 0, 0)) and near(c(3, .8, .5), (20, 160, 60)) and near(c(3, .2, .2), (0, 0, 254)), [L["T"][:2], half])
        chk("…with what is on screen, in words", len(T) >= 4 and any(o.get("name") == "watch" for o in T[0]["on_screen"]) and any(o.get("text") == "TIME, *drawn*" for o in T[1]["on_screen"]), T[:2])
        if SH: [x.save(f"{SH}/look{i}.png") for i, x in enumerate(im)]; await pg.screenshot(path=SH + "/en.png")
        # ---- mistakes are said, nothing changes
        bad = [await tool("nooi_studio_edit", {"project_id": pid, "edits": [{"do": "marker", "at": 1, "name": "x"}, e]}) for e in ({"do": "motion_code", "at": 0, "code": "const a = ;"}, {"do": "graphic", "graphic": "ti-marker", "at": 0, "props": {"nope": 1}}, {"do": "media", "library_id": "zzz"}, {"do": "transition", "clip": "blue", "transition": "fade"})]
        chk("a wrong edit is named with its reason and nothing is kept", all(x["err"] and "Edit 2" in x["T"][0] for x in bad) and "Motion code" in bad[0]["T"][0] and "text, color" in bad[1]["T"][0] and "nooi_list_assets" in bad[2]["T"][0] and not http("/v1/projects/" + pid)["doc"]["studio"]["markers"], [x["T"][0] for x in bad])
        r = await tool("nooi_studio_edit", {"project_id": pid, "edits": [{"do": "text", "text": "ساعة", "at": 0, "length": 0.4, "as": "ar", "style": {"font": "Aref Ruqaa", "size": 0.2}, "anim_in": "none", "anim_out": "none"}]}); F = [(await tool("nooi_studio_look", {"project_id": pid, "times": [0.2]}))["im"][0].tobytes() for _ in (0, 1)]
        st = await pg.evaluate("[...document.fonts].filter(f=>/Aref/.test(f.family)&&/6ff/i.test(f.unicodeRange)).map(f=>f.status)"); tr = await pg.evaluate("window.__studio.editor.project.tracks.map(t=>t.clips.map(c=>c.name))"); lvl = lambda n: next(i for i, x in enumerate(tr) if n in x)
        chk("Arabic words wait for the Arabic part of their font, and the title lies over the scene that is there", not r["err"] and F[0] == F[1] and st == ["loaded"] and lvl("ar") < lvl("watch"), [r["T"], F[0] == F[1], st, tr]); await tool("nooi_studio_edit", {"project_id": pid, "edits": [{"do": "remove", "clip": "ar"}]})
        await tool("nooi_studio_edit", {"project_id": pid, "edits": [{"do": "change", "clip": "watch", "code": "m.ctx.nope();"}]}); L = await tool("nooi_studio_look", {"project_id": pid, "times": [0.5]}); chk("code that fails while drawing: the look says so", any("nope" in x and "watch" in x for x in L["T"]), L["T"]); await tool("nooi_studio_edit", {"project_id": pid, "edits": [{"do": "change", "clip": "watch", "code": WATCH}]})
        # ---- both sides change it
        await pg.wait_for_timeout(3200); await pg.evaluate("()=>{const S=window.__studio;S.editor.select([S.editor.project.tracks.flatMap(t=>t.clips).find(c=>c.name==='logo').id]);S.actions.setProp('transform.x',-0.3)}"); await tool("nooi_studio_edit", {"project_id": pid, "edits": [{"do": "text", "text": "Later", "at": 5, "length": 1, "as": "later"}, {"do": "change", "clip": "title", "text": "TIME"}]})
        await pg.wait_for_timeout(9000); s = await pg.evaluate(P); d = http("/v1/projects/" + pid)["doc"]["studio"]; dc = {c["name"]: c for t in d["tracks"] for c in t["clips"]}; mine = {c["name"]: c for c in s["clips"]}
        chk("the user's move and the agent's edits are both kept, here and on the account, each once", mine["logo"]["x"] == -.3 and "later" in mine and dc["logo"]["transform"]["x"] == -.3 and dc["title"]["text"] == "TIME" and ids(d) == sorted(c["id"] for c in s["clips"]) and sum(c["name"] == "later" for c in s["clips"]) == 1, [s, sorted(dc)])
        # ---- the beat, and the editor's own agents
        await tool("nooi_studio_edit", {"project_id": pid, "edits": [{"do": "media", "library_id": "js", "at": 1, "length": 6, "as": "song"}]}); bt = (await tool("nooi_studio_beats", {"project_id": pid, "clip": "song", "on_ruler": True}))["o"]; gap = [round(y - x, 2) for x, y in zip(bt["beats"], bt["beats"][1:])]
        chk("the beats of the song, in timeline seconds, on the ruler", abs(bt["bpm"] - 120) < 2 and bt["beats"][0] >= 1 and bt["beats"][-1] <= 7.01 and all(abs(x - .5) < .04 for x in gap) and await there("window.__studio.editor.project.beats.length>8"), bt)
        sy = await tool("nooi_studio_say", {"project_id": pid, "say": "black and white on every clip, then zzgrumble the frobnicator"}); d = http("/v1/projects/" + pid)["doc"]["studio"]; V = [c for t in d["tracks"] for c in t["clips"] if c["name"] in ("red", "blue")]
        chk("a sentence for the editor's agents: done, saved, and what they didn't understand", not sy["err"] and sy["o"]["did"] and all(c["color"]["saturation"] <= -.9 or any(e["type"] == "mono" for e in c["effects"]) for c in V) and "frobnicator" in " ".join(sy["o"].get("not_understood", [])), [sy["T"], [c["color"] for c in V][:1]])
        # ---- the file
        await tool("nooi_studio_edit", {"project_id": pid, "edits": [{"do": "remove_time", "from": 4, "to": 7}, {"do": "project", "fps": 24}]}); ex = await tool("nooi_studio_export", {"project_id": pid}); rid = ex["o"].get("request_id")
        for _ in range(20):
            if ex["err"] or ex["o"].get("state") == "done": break
            ex = await tool("nooi_studio_export", {"project_id": pid, "request_id": rid})
        f = D + "/media/" + str(ex["o"].get("url", "x")).split("/")[-1]; pr = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_type,width,height:format=duration", "-of", "json", f], capture_output=True, text=True).stdout if os.path.exists(f) else "{}"; pr = json.loads(pr or "{}")
        chk("the exported file: 4 s, 1920×1080, with sound, in the library", ex["o"].get("state") == "done" and abs(float(pr["format"]["duration"]) - 4) < .15 and any(x.get("width") == 1920 for x in pr["streams"]) and any(x["codec_type"] == "audio" for x in pr["streams"]) and any(x["id"] == ex["o"]["library_id"] for x in mcp("nooi_list_assets")["o"]), [ex["T"], pr])
        # ---- rules
        ro = [mcp(x, {"project_id": pid, "name": "x", "say": "x", "edits": [{"do": "marker"}]}, RO) for x in ("nooi_studio_edit", "nooi_studio_new", "nooi_studio_say", "nooi_studio_export")]; rd = mcp("nooi_studio_read", {"project_id": pid}, RO); cl = mcp("nooi_timeline_read", {"project_id": pid}); led = json.load(open(D + "/data/db.json"))["users"]["local"]["ledger"]
        chk("a read-only connection only looks; the classic tools point to the new ones; no credits spent", all(x["err"] for x in ro) and rd["o"]["editor_open"] and rd["o"]["size"] == "1920x1080" and cl["err"] and "nooi_studio_read" in cl["T"][0] and not [x for x in led if x.get("delta", 0) < 0], [x["T"][0][:60] for x in ro])
        n2 = mcp("nooi_studio_new", {"name": "Second", "aspect": "9:16"})["o"]; await pg.wait_for_function("[...document.querySelectorAll('.toast,[class*=toast]')].some(e=>e.textContent.includes('Second'))", timeout=15000); await pg.evaluate("()=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Open it').click()"); chk("another project it works on: offered here, one tap opens it", await there("window.__studio.editor.project.name==='Second'&&window.__studio.editor.project.height===1920"))
        chk("no page errors (computer)", not errs, errs); await ctx.close()
        # ---- an Arabic phone: an untouched editor goes to the project being built
        ctx = await b.new_context(viewport={"width": 390, "height": 844}, locale="ar", has_touch=True, is_mobile=True); pg = await ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:200])); await pg.goto(B + "/studio/?new=1&lang=ar"); await pg.wait_for_function("window.__studio&&window.__studio.editor.project", timeout=40000); chk("phone: the empty editor opens the project the agent is building", await there("window.__studio.editor.project.name==='Second'"))
        await tool("nooi_studio_edit", {"project_id": n2["project_id"], "note": "عنوان", "edits": [{"do": "text", "text": "أهلاً *بكم*", "at": 0, "length": 3, "style": {"accent": "#ffcc00"}}, {"do": "graphic", "graphic": "ti-marker", "at": 0, "length": 3, "place": {"y": 0.2}, "props": {"text": "صُنع هنا"}}]})
        chk("phone: its edits arrive", await there("window.__studio.editor.project.tracks.flatMap(t=>t.clips).length===2")); await pg.wait_for_timeout(700); ov = await pg.evaluate("document.documentElement.scrollWidth-innerWidth"); await pg.evaluate("()=>window.__studio.ui.set({mate:true})"); await pg.wait_for_selector("[data-testid=mate-connect] a"); mc = await pg.text_content("[data-testid=mate-connect]"); chk("phone: nothing sideways; the agents' box says Claude can build here", ov <= 0 and "Claude" in mc and "اربطه" in mc, [ov, mc])
        if SH: await pg.screenshot(path=SH + "/ar.png")
        chk("no page errors (phone)", not errs, errs); await b.close()
try: asyncio.run(main())
finally: srv.terminate()
print("v371:", "ALL OK" if not fails else f"{len(fails)} FAILED: {fails}"); raise SystemExit(1 if fails else 0)
