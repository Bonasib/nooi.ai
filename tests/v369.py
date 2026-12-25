# v369: the layered scene in nooi Studio — pictures cut out into paper pieces at different depths, one camera between them (near
# pieces move more, the background never shows its edge), pieces that drop in, the stop-motion step, the scene made from words
# (the text AI and the picture engine stood in by page routes), the export, on a computer and an Arabic phone.
import asyncio, base64, io, json, os, random, subprocess, tempfile, time, urllib.request
from PIL import Image, ImageDraw
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8871; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v369-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
SH = os.environ.get("SHOTS"); fails = []
def chk(name, ok, info=None):
    print(("✓ " if ok else "✗ ") + name + ("" if ok or info is None else " · " + json.dumps(info, ensure_ascii=False, default=str)[:700]), flush=True)
    if not ok: fails.append(name)
def png(im): b = io.BytesIO(); im.save(b, "PNG"); return b.getvalue()
def bg():
    im = Image.new("RGB", (900, 600)); d = ImageDraw.Draw(im); random.seed(3)
    for y in range(600): d.line([(0, y), (900, y)], fill=(90 + y // 6, 130 + y // 8, 190))
    for i in range(9): x = i * 110 - 40; h = random.randint(180, 340); d.polygon([(x, 600), (x + 130, 600 - h), (x + 260, 600)], fill=(200, 210, 225))
    return im
def tree(col=(30, 110, 60)):
    im = Image.new("RGB", (500, 700), "white"); d = ImageDraw.Draw(im); d.rectangle([225, 560, 275, 690], fill=(90, 60, 30))
    for i in range(4): y = 60 + i * 130; d.polygon([(250, y), (90 + (3 - i) * 25, y + 200), (410 - (3 - i) * 25, y + 200)], fill=col)
    return im
def ring():   # a hole in the middle that must be seen through
    im = Image.new("RGB", (600, 600), "white"); d = ImageDraw.Draw(im); d.ellipse([60, 60, 540, 540], fill=(200, 30, 40)); d.ellipse([200, 200, 400, 400], fill="white"); return im
F = {"bg": png(bg()), "ring": png(ring()), "tree": png(tree()), "near": png(tree((20, 60, 160)))}
for k, v in F.items(): open(f"{D}/{k}.png", "wb").write(v)
for k in ("bg", "ring", "tree"): open(f"{D}/media/{k}369.png", "wb").write(F[k])
env = {k: v for k, v in os.environ.items() if not k.startswith(("LLM_", "ANTHROPIC_", "NVIDIA_", "OPENAI_", "KIE_", "FAL_", "GOOGLE_", "GEMMA_", "FIREBASE_", "NOOI_", "RENDER_", "MINIMAX", "WHISPER"))}
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=dict(env, PORT=str(PORT), SECRET_KEY="g" * 40, FIREBASE_PROJECT_ID="", PUBLIC_BASE_URL=B, NV_AUTOCHECK="false"), stdout=open(D + "/srv.log", "w"), stderr=subprocess.STDOUT)
for _ in range(60):
    try: urllib.request.urlopen(B + "/v1/health", timeout=1); break
    except Exception: time.sleep(.3)
P = "window.__studio.editor.project"
SHOT = "async(t)=>{const X=window.__studio,pl=X.player.current||X.player;pl.pause();pl.seek(t);await new Promise(r=>setTimeout(r,350));pl.render&&pl.render();const c=document.querySelector('.stage canvas');return c.toDataURL('image/png').split(',')[1]}"
async def shot(pg, t, name=None):
    im = Image.open(io.BytesIO(base64.b64decode(await pg.evaluate(SHOT, t)))).convert("RGB")
    if SH and name: im.save(f"{SH}/{name}.png")
    return im
def centre(im, f):
    w, h = im.size; px = im.load(); xs = [(x, y) for x in range(0, w, 3) for y in range(0, h, 3) if f(*px[x, y])]
    return (sum(x for x, _ in xs) / len(xs) / w, sum(y for _, y in xs) / len(xs) / h, len(xs) * 9 / w / h) if xs else None
red = lambda r, g, b: r > 150 and g < 80 and b < 90
blue = lambda r, g, b: b > 110 and r < 70 and g < 100
async def one(pw, lang, w, h, phone):
    b = await pw.chromium.launch(args=["--use-gl=swiftshader", "--enable-unsafe-swiftshader"]); c = await b.new_context(viewport={"width": w, "height": h}, locale=lang, has_touch=phone, is_mobile=phone); pg = await c.new_page(); errs = []; tag = f"[{lang} {w}] "
    pg.on("pageerror", lambda e: errs.append(str(e)[:200])); jobs = {}
    async def r_llm(rt): await rt.fulfill(json={"background": "snowy mountains", "camera": "push", "pieces": [{"what": "a red ring", "name": "حلقة", "x": 0, "y": 0, "size": .4, "depth": .45, "enter": "drop"}, {"what": "a pine tree", "name": "شجرة", "x": -.35, "y": .1, "size": .4, "depth": .1, "enter": "left"}, {"what": "broken", "name": "ناقص", "x": .3, "y": 0, "size": .3, "depth": .2, "enter": "rise"}]})
    async def r_jobs(rt):
        q = rt.request
        if q.url.endswith("/quote"): return await rt.fulfill(json={"cost": 5 if "nanopro" not in (q.post_data or "") else 22})
        if q.method == "POST": j = json.loads(q.post_data); i = f"j{len(jobs)}"; jobs[i] = j; return await rt.fulfill(json={"id": i, "kind": "image", "status": "queued"})
        i = q.url.split("?")[0].split("/")[-1]
        if i not in jobs: return await rt.fulfill(json={"jobs": []})
        n = "bg" if "background plate" in jobs[i]["prompt"] else "ring" if "ring" in jobs[i]["prompt"] else "tree"
        await rt.fulfill(json={"id": i, "kind": "image", "status": "failed", "error": "x"} if "broken" in jobs[i]["prompt"] else {"id": i, "kind": "image", "status": "done", "resultUrl": f"/media/{n}369.png", "url": f"/media/{n}369.png"})
    await pg.route("**/v1/llm/json", r_llm); await pg.route("**/v1/jobs**", r_jobs); await pg.route("**/v1/jobs/**", r_jobs)
    await pg.goto(f"{B}/studio/?new=1&lang={lang}"); await pg.wait_for_function("window.__studio&&window.__studio.editor.project", timeout=40000)
    openp = "()=>window.__studio.ui.set(s=>({rail:'stock',panelOpen:true,sub:{...s.sub,stock:'layers'}}))"; await pg.evaluate(openp); await pg.wait_for_selector("[data-testid=ls369]")
    await pg.set_input_files("[data-testid=ls-bg]", D + "/bg.png"); await pg.wait_for_selector("[data-testid=ls-layer]", timeout=30000)
    await pg.set_input_files("[data-testid=ls-pieces]", [D + "/ring.png", D + "/tree.png", D + "/near.png"]); await pg.wait_for_function("document.querySelectorAll('[data-testid=ls-layer]').length===4", timeout=60000); await pg.wait_for_timeout(500)
    I = await pg.evaluate("()=>{const p=" + P + ";return {tr:p.tracks.filter(t=>t.clips.length).map(t=>t.clips.map(c=>[c.name,c.lay&&c.lay.z,c.lay&&c.lay.cut,c.start,c.dur])),n:Object.keys(p.scenes369).length}}")
    zs = [t[0][1] for t in I["tr"]]; chk(tag + "a background and three pieces: one scene, a track each, near on top", I["n"] == 1 and len(zs) == 4 and zs == sorted(zs) and zs[-1] == 1, I)
    chk(tag + "each picture on white was cut out by itself", sum(t[0][2] == "plain" for t in I["tr"]) == 3, I)
    # the pieces' own places, a strong push in, smooth
    await pg.evaluate("()=>{const e=window.__studio.editor;e.run('t',p=>{const s=Object.values(p.scenes369)[0];Object.assign(s,{cam:'panR',strength:1,step:0,wobble:0,dof:0,shake:0});for(const t of p.tracks)for(const c of t.clips){if(!c.lay)continue;if(c.name==='ring'){c.transform.x=0;c.transform.y=-.15}if(c.name==='near'){c.transform.x=.1;c.transform.y=.2;c.lay={...c.lay,z:.05}}if(c.name==='tree')c.transform.x=-.3;c.lay={...c.lay,enter:'none'};if(c.name==='ring')c.lay.z=.8}})}")
    a, m, z = [await shot(pg, t, f"{lang}-pan-{i}") for i, t in enumerate((.05, 2.5, 4.95))]; R = [centre(i, red) for i in (a, m, z)]; N = [centre(i, blue) for i in (a, m, z)]
    ok = all(R) and all(N); chk(tag + "the camera slides: the near tree crosses much more of the picture than the far ring", ok and abs(N[0][0] - N[2][0]) > 1.5 * abs(R[0][0] - R[2][0]) > .02, [R, N])
    W, H = m.size; mid = m.getpixel((int(R[1][0] * W), int(R[1][1] * H))) if ok else (0, 0, 0); chk(tag + "the hole in the ring shows the scene behind it, not white", ok and mid[2] - mid[0] > 5 and not all(v > 238 for v in mid), mid)
    edge = [i.getpixel((x, y)) for i in (a, z) for x in (1, W // 2, W - 2) for y in (1, H - 2)]; chk(tag + "the background covers the frame at both ends of the move", all(sum(e) > 60 for e in edge), edge)
    # entrance and the stop-motion step
    await pg.evaluate("()=>window.__studio.editor.run('t',p=>{const s=Object.values(p.scenes369)[0];Object.assign(s,{cam:'push',step:8});for(const t of p.tracks)for(const c of t.clips)if(c.name==='ring')c.lay={...c.lay,z:.4,enter:'drop',at:1}})")
    p0 = centre(await shot(pg, .8), red); p1 = centre(await shot(pg, 3.51), red); s1 = await shot(pg, 3.51); s2 = await shot(pg, 3.60); s3 = await shot(pg, 3.64)
    chk(tag + "a piece isn't there before its moment and is after", (p0 is None or p0[2] < .002) and p1 and p1[2] > .01, [p0, p1]); chk(tag + "stop motion: the picture holds, then jumps", s1.tobytes() == s2.tobytes() and s2.tobytes() != s3.tobytes())
    # panel: a tile, a layer's depth, a title inside the scene, undo
    await pg.evaluate(openp); await pg.click("[data-testid=ls-cam-fly]"); await pg.evaluate("()=>{const x=window.__studio.player;(x.current||x).pause()}"); chk(tag + "the camera tile sets the scene's camera", await pg.evaluate("Object.values(" + P + ".scenes369)[0].cam") == "fly")
    await pg.click("[data-testid=ls-title]"); await pg.wait_for_timeout(300)
    T = await pg.evaluate("()=>{const p=" + P + ";return p.tracks.filter(t=>t.clips.length).map(t=>[t.kind,t.clips[0].lay&&t.clips[0].lay.z])}"); k = [x[0] for x in T].index("text"); chk(tag + "the title stands between the pieces at its own depth", 0 < k < len(T) - 1 and [x[1] for x in T] == sorted(x[1] for x in T), T)
    await shot(pg, 2.4, f"{lang}-title")
    ov = await pg.evaluate("()=>{const e=document.querySelector('[data-testid=ls369]');const r=e.getBoundingClientRect();return {page:document.documentElement.scrollWidth-innerWidth,out:[...e.querySelectorAll('button,input:not([hidden]),select,label')].filter(x=>{const q=x.getBoundingClientRect();return q.width&&(q.left<r.left-2||q.right>r.right+2)}).map(x=>x.textContent.slice(0,30)),noname:[...e.querySelectorAll('button')].filter(x=>!(x.textContent.trim()||x.getAttribute('aria-label'))).length}}"); chk(tag + "nothing sticks out of the panel, every button has a name", ov["page"] <= 0 and not ov["out"] and not ov["noname"], ov)
    if SH: await pg.screenshot(path=f"{SH}/{lang}-panel.png")
    # from words
    await pg.fill("[data-testid=ls-idea]", "حلقة حمراء بين الأشجار" if lang == "ar" else "a red ring between pine trees"); await pg.wait_for_function("/132|126/.test(document.querySelector('[data-testid=ls-make]').textContent)", timeout=5000)
    await pg.click("[data-testid=ls-make]"); await pg.wait_for_function("Object.keys(" + P + ".scenes369).length===2", timeout=60000); await pg.wait_for_timeout(600)
    J = list(jobs.values()); chk(tag + "from words: a picture for the background and one per piece, alone on white", len(J) == 4 and sum("background plate" in j["prompt"] for j in J) == 1 and sum("plain flat pure white background" in j["prompt"] for j in J) == 3, [j["prompt"][:80] for j in J])
    S2 = await pg.evaluate("()=>{const p=" + P + ",k=Object.keys(p.scenes369)[1],c=p.tracks.flatMap(t=>t.clips).filter(c=>c.lay&&c.lay.s===k);return {n:c.length,at:c.map(x=>x.start),cam:p.scenes369[k].cam,tr:p.tracks.filter(t=>t.kind==='video').length}}"); chk(tag + "the second scene follows the first on the same tracks; the picture that failed is only left out", S2["n"] == 3 and min(S2["at"]) >= 4.9 and S2["tr"] <= 5, S2)
    chk(tag + "it says one picture is missing", "1" in (await pg.inner_text("[data-testid=ls-fail]")))
    if not phone:
        n = await pg.evaluate("async()=>{const X=window.__studio;const r=await X.engine.exportProject(X.editor.project,{preset:'tiktok',format:'webm',res:'720p',fps:12,quality:'low'});const u=new Uint8Array(await r.blob.arrayBuffer());let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode(...u.subarray(i,i+32768));return btoa(s)}"); open(D + "/o.webm", "wb").write(base64.b64decode(n))
        d = json.loads(subprocess.run(["ffprobe", "-v", "error", "-show_format", "-of", "json", D + "/o.webm"], capture_output=True, text=True).stdout)["format"]; subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", "3.5", "-i", D + "/o.webm", "-frames:v", "1", D + "/f.png"]); e = centre(Image.open(D + "/f.png").convert("RGB"), red); chk(tag + "the export has both scenes and the pieces", abs(float(d["duration"]) - 10) < .3 and e and e[2] > .005, [d["duration"], e])
    M = await pg.evaluate("(q)=>{const r=window.__studio.mate.understandAll(q);r.cards.forEach(c=>c.run());return [r.cards.length,r.missed.length]}", "اصنع مشهد طبقات: قطار قديم، شجرتان وقمر" if lang == "ar" else "make a layered scene of an old train, two pines and a moon"); await pg.evaluate(openp); await pg.wait_for_timeout(300); v = await pg.input_value("[data-testid=ls-idea]"); chk(tag + "the agents open it with the whole sentence", M == [1, 0] and ("قطار قديم، شجرتان وقمر" in v or "an old train, two pines and a moon" in v), [M, v])
    chk(tag + "no page errors", not errs, errs); await b.close()
async def main():
    async with async_playwright() as pw:
        await one(pw, "en", 1440, 900, False); await one(pw, "ar", 390, 844, True)
try: asyncio.run(main())
finally: srv.kill()
print("ALL OK" if not fails else f"FAILED {len(fails)}: {fails}"); raise SystemExit(1 if fails else 0)
