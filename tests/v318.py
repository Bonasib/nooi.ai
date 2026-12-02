# v318: a Vox-style explainer from one sentence, in English on a computer and in Arabic on a phone — paper texture, a typewriter
# title with keyboard sounds, a radio voice on the voice-over, the person cut out of the background, the subject tracked with a
# label and a hand-drawn circle that follow it, a slow turn, hand-drawn lines, an arrow, a marker highlight, connected push
# transitions, the music — then the tracking and the paper checked in the exported video itself.
# And a Johnny-Harris-style brief: an animated paper map (real country shapes) with a route, a paper cut-out with a white border,
# a shadow and 3D parallax, a rack focus, halftone, a headline match cut with camera shutters, a counter, a slide-projector bed,
# a riser into a sub drop — every item placed on its own shot, checked on the timeline and in the exported picture.
import asyncio, json, os, subprocess, tempfile, time
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8818; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v318-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
M = D + "/in"; os.makedirs(M)
FF = ["ffmpeg", "-v", "error", "-y"]
# s0: the "subject" — a white square on grey that moves right (320 → 480 px in 2 s), first on the timeline · c1 green · c2 yellow · a song · a voice-over
subprocess.run(FF + ["-f", "lavfi", "-i", "color=c=0x505050:s=640x360:r=30:d=2", "-f", "lavfi", "-i", "color=c=white:s=70x70:r=30:d=2", "-filter_complex", "[0][1]overlay=x='285+t*80':y=145", "-c:v", "libvpx-vp9", "-b:v", "400k", f"{M}/a0.webm"], check=True, stdin=subprocess.DEVNULL)
subprocess.run(FF + ["-f", "lavfi", "-i", "color=c=green:s=640x360:r=30:d=2", "-c:v", "libvpx-vp9", "-b:v", "200k", f"{M}/c1.webm"], check=True, stdin=subprocess.DEVNULL)
subprocess.run(FF + ["-f", "lavfi", "-i", "color=c=yellow:s=640x360:r=30:d=2", "-c:v", "libvpx-vp9", "-b:v", "200k", f"{M}/c2.webm"], check=True, stdin=subprocess.DEVNULL)
subprocess.run(FF + ["-f", "lavfi", "-i", "aevalsrc=exp(-28*mod(t\\,0.5))*sin(2*PI*70*t):d=12:s=48000", "-c:a", "libopus", f"{M}/song.webm"], check=True, stdin=subprocess.DEVNULL)
subprocess.run(FF + ["-f", "lavfi", "-i", "aevalsrc=0.4*sin(2*PI*220*t)*(0.6+0.4*sin(2*PI*4*t)):d=4:s=48000", "-c:a", "libopus", f"{M}/voiceover.webm"], check=True, stdin=subprocess.DEVNULL)
env = {k: v for k, v in os.environ.items() if not k.startswith(("LLM_", "ANTHROPIC_", "NVIDIA_", "OPENAI_", "KIE_", "FAL_", "GOOGLE_", "FIREBASE_", "NOOI_", "FREE_PERIOD", "RENDER_", "ELEVENLABS_", "GEMMA_", "LOCAL_LLM", "DASHSCOPE_"))}
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=dict(env, PORT=str(PORT), SECRET_KEY="h" * 40, FIREBASE_PROJECT_ID="", PUBLIC_BASE_URL=B, FREE_PERIOD="false", NV_AUTOCHECK="false"), stdout=open(D + "/srv.log", "w"), stderr=subprocess.STDOUT)
fails = []
def chk(name, ok, info=None):
    print(("✓ " if ok else "✗ ") + name + ("" if ok or info is None else " · " + json.dumps(info, ensure_ascii=False, default=str)[:700]))
    if not ok: fails.append(name)
P = "window.__studio.editor.project"
DUMP = """()=>{const p=window.__studio.editor.project,A=p.assets;return {w:p.width,h:p.height,trans:p.transitions.map(x=>x.type),
  tr:p.tracks.map(t=>({k:t.kind,clips:t.clips.map(c=>({id:c.id,ty:c.type,s:+c.start.toFixed(2),d:+c.dur.toFixed(2),n:c.type==='media'?(A[c.asset]?.name||''):c.text,m:c.motion?c.motion.tpl:null,pr:c.motion?c.motion.props:null,
  x:c.transform&&c.transform.x,y:c.transform&&c.transform.y,sc:c.transform&&c.transform.scale,fh:!!(c.transform&&c.transform.flipH),ch:c.choppy||0,rev:!!c.reverse,sp:c.speed,fz:c.freeze,fo:c.fadeOut||0,
  fx:(c.effects||[]).map(e=>e.type),col:c.color||null,kf:Object.keys(c.keyframes||{}).filter(k=>(c.keyframes[k]||[]).length),ai:c.animIn&&c.animIn.type,z:c.style&&c.style.size,co:c.style&&c.style.color}))}))}}"""
async def ask(pg, text):
    E = pg.evaluate
    if not await E("()=>!!document.querySelector('.mate textarea')"): await E("()=>document.querySelector('[data-testid=mate-fab]').click()")
    await pg.wait_for_selector('.mate textarea', timeout=10000); await pg.fill('.mate textarea', text); await pg.click('[data-testid="mate-go"]')
    await pg.wait_for_function("!document.querySelector('[data-testid=mate-thinking]')", timeout=30000); await pg.wait_for_timeout(300)
    cards = await E("()=>[...document.querySelectorAll('.mate .mcard span')].map(x=>x.textContent)")
    missed = await E("()=>document.querySelector('[data-testid=mate-missed]')?.textContent||''")
    return cards, missed
async def fresh(pg, lang, clips=("a0", "c1", "c2"), timeline=True):
    E = pg.evaluate
    await pg.goto(B + "/studio/?new=1"); await pg.wait_for_function("window.__studio&&" + P, timeout=30000)
    await E("(l)=>{const S=window.__studio;S.ui.set({lang:l});S.ui.set({rail:'media',panelOpen:true})}", lang)
    await pg.set_input_files('[data-testid="file-input"]', [f"{M}/{c}.webm" for c in clips] + [f"{M}/song.webm", f"{M}/voiceover.webm"])
    await pg.wait_for_function("Object.values(" + P + ".assets).length>=%d" % (len(clips) + 2), timeout=60000)
    if timeline:   # the clips on the timeline in order, like a creator who already dropped them in
        await E("""()=>{const S=window.__studio,p=S.editor.project;const as=Object.values(p.assets).filter(a=>a.kind!=='audio').sort((a,b)=>a.name<b.name?-1:1);let t=0;for(const a of as){S.actions.addAsset(a,t);t+=2}const vo=Object.values(p.assets).find(a=>a.name==='voiceover');S.actions.addAsset(vo,0);S.editor.select([]);S.ui.set({panelOpen:false});S.player.seek(0.5)}""")
        await pg.wait_for_function("window.__studio.editor.project.tracks.filter(t=>t.kind==='video').slice(-1)[0].clips.length>=%d" % len(clips), timeout=10000)
    else: await E("()=>window.__studio.ui.set({panelOpen:false})")
def mains(d): return sorted([c for c in [t for t in d["tr"] if t["k"] == "video"][-1]["clips"] if c["ty"] == "media"], key=lambda c: c["s"])
def texts(d): return [c for t in d["tr"] if t["k"] == "text" for c in t["clips"]]
def sounds(d): return [c for t in d["tr"] if t["k"] == "audio" for c in t["clips"]]
def gfx(d, tpl): return [c for c in texts(d) if c["m"] == tpl]
def plain(d): return [c for c in texts(d) if not c["m"]]
def end(d): return max(c["s"] + c["d"] for c in mains(d))
def near(a, b, e=0.06): return abs(a - b) < e
def sfx(d, k): return sorted([c for c in sounds(d) if k in (c["n"] or "").lower()], key=lambda c: c["s"])
def music_ok(d): m = [c for c in sounds(d) if c["n"] == "song"]; return len(m) == 1 and near(m[0]["s"] + m[0]["d"], end(d))
def cuts(d): ms = mains(d); return [c["s"] for c in ms[1:]]
def lands(d, k): s = sfx(d, k); return len(s) == len(cuts(d)) and all(near(a["s"], c) for a, c in zip(s, cuts(d)))
# [key, english, arabic, timeline?, check(d) → (ok, info)]

def vids(d): return [t for t in d["tr"] if t["k"] == "video"]
EN = ('vox style explainer: paper texture on every clip, a typewriter title "Why cities are getting hotter" with a keyboard typing sound, '
      'a radio voice on the voice-over, cut out the person from the background, track a label "the heat island" on the subject, '
      'a slow rotation on the clips, hand-drawn lines and arrows, a circle around the subject, highlight "2°C hotter" with a marker, '
      'connected slide transitions between the clips, add the music')
AR = ('أسلوب فوكس: ملمس ورق على كل المقاطع، عنوان آلة كاتبة "لماذا تزداد المدن حرارة" مع صوت كتابة كيبورد، صوت راديو على التعليق الصوتي، '
      'اعزل الشخص عن الخلفية، تتبع ملصق "جزيرة الحرارة" على الشخص، دوران بطيء على المقاطع، خطوط وأسهم مرسومة باليد، دائرة حول الشخص، '
      'ظلل "أحر بدرجتين" بالقلم، انتقالات انزلاق متصلة بين المقاطع، أضف الموسيقى')
EXTRA = """()=>{const p=window.__studio.editor.project,A=p.assets,all=p.tracks.flatMap(t=>t.clips);const main=p.tracks.filter(t=>t.kind==='video').slice(-1)[0];
  const s0=main.clips.find(c=>A[c.asset]?.name==="a0");const ti=p.tracks.findIndex(t=>t.clips.some(c=>c.id===(s0&&s0.id)));
  const cut=all.find(c=>c.type==='media'&&A[c.asset]?.alpha==='stacked');const cti=cut?p.tracks.findIndex(t=>t.clips.some(c=>c.id===cut.id)):-1;
  const lab=all.find(c=>c.motion&&c.motion.tpl==='co-arrow'&&c.motion.props.label);const cir=all.find(c=>c.motion&&c.motion.tpl==='co-circle');
  const fo=(c,t)=>c?window.__studio.core.followOffset(p,c,t,p.width,p.height):null;
  return {s0:s0&&{id:s0.id,pts:s0.track?s0.track.pts.length:0,u0:s0.track?s0.track.pts[0][1]:null,u1:s0.track?s0.track.pts.slice(-1)[0][1]:null,blur:s0.effects.map(e=>e.type),sat:s0.color.saturation},
    cut:cut&&{start:cut.start,dur:cut.dur,muted:!!cut.muted,above:cti>=0&&cti<ti,fx:cut.effects.length},
    lab:lab&&{f:lab.follow&&lab.follow.clip,text:lab.motion.props.label,tx:lab.motion.props.tx,ty:lab.motion.props.ty,s:lab.start,d:lab.dur,off:fo(lab,1.9)},
    cir:cir&&{f:cir.follow&&cir.follow.clip,tx:cir.motion.props.tx,ty:cir.motion.props.ty,size:cir.motion.props.size,off:fo(cir,1.9)},
    afx:all.filter(c=>c.afx&&c.afx.voice&&c.afx.voice!=='none').map(c=>A[c.asset]?.name+':'+c.afx.voice),markers:(p.markers||[]).length}}"""
async def run(b, w, lang):
    ctx = await b.new_context(viewport={"width": w, "height": 900 if w > 500 else 844}); pg = await ctx.new_page(); errs = []; E = pg.evaluate
    pg.on("pageerror", lambda e: errs.append(str(e)[:300])); pg.on("console", lambda m: errs.append(m.text[:300]) if m.type == "warning" and "agents:" in m.text else None)
    await pg.add_init_script("window.__studio219=true")
    await fresh(pg, lang)
    t0 = time.time(); cards, missed = await ask(pg, AR if lang == "ar" else EN)
    chk(f"[{lang} {w}] the whole Vox brief is read — 13 steps, nothing left unread", len(cards) == 13 and not missed, {"cards": cards, "missed": missed})
    await E("()=>document.querySelector('[data-testid=mate-all]').click()")
    await pg.wait_for_function("[...document.querySelectorAll('.mate .mcard')].every(x=>x.classList.contains('done'))", timeout=180000); await pg.wait_for_timeout(1500)
    secs = time.time() - t0; d = await E(DUMP); x = await E(EXTRA); ms = mains(d)
    chk(f"[{lang}] every step done, in {secs:.0f}s (the cut-out and the tracking run on this device)", secs < 120, secs)
    chk(f"[{lang}] paper texture on every clip, a slow turn on every clip — and the speed untouched (a slow turn isn't slow motion)",
        all("paper" in c["fx"] and "rotation" in c["kf"] and "scale" in c["kf"] and c["sp"] == 1 for c in ms) and len(ms) == 3, ms)
    chk(f"[{lang}] connected transitions: the next shot pushes the last one out, on both cuts", d["trans"] == ["pushL", "pushL"], d["trans"])
    T = [c for c in plain(d) if c["ai"] == "typewriter"]; K = sfx(d, "typing")
    chk(f"[{lang}] the title types itself out, the keys sounding from its first letter while it types", len(T) == 1 and near(T[0]["s"], 0) and len(K) >= 1 and near(K[0]["s"], 0) and len(plain(d)) == 1, {"T": T, "K": K, "plain": plain(d)})
    chk(f"[{lang}] the radio voice is on the voice-over — not the music, not the sound effects", x["afx"] == ["voiceover:radio"], x["afx"])
    chk(f"[{lang}] the subject clip is followed through its frames (the square moved right ~0.25 of its picture)", x["s0"] and x["s0"]["pts"] >= 15 and 0.15 < x["s0"]["u1"] - x["s0"]["u0"] < 0.4, x["s0"])
    chk(f"[{lang}] the cut-out sits on a track above, muted, in step with its clip; the picture under it is quietened (softer, less colour)",
        x["cut"] and x["cut"]["above"] and x["cut"]["muted"] and x["cut"]["start"] == 0 and near(x["cut"]["dur"], 2) and x["cut"]["fx"] == 0 and "blur" in x["s0"]["blur"] and x["s0"]["sat"] < -0.5, x)
    lab = x["lab"]; cir = x["cir"]
    chk(f"[{lang}] the label points at the subject and follows it (it has moved right by about a quarter of the frame at 1.9 s)",
        lab and lab["f"] == x["s0"]["id"] and lab["text"] in ("the heat island", "جزيرة الحرارة") and 35 < lab["tx"] < 65 and near(lab["d"], 2) and lab["off"][0] > 0.12, lab)
    chk(f"[{lang}] the hand-drawn circle is around the subject and follows it", cir and cir["f"] == x["s0"]["id"] and 40 < cir["tx"] < 60 and 35 < cir["ty"] < 65 and cir["off"][0] > 0.12, cir)
    HL = gfx(d, "ti-marker"); SC = gfx(d, "co-scribble"); AR3 = [c for c in gfx(d, "co-arrow") if not c["pr"]["label"]]
    chk(f"[{lang}] the marker highlight and the drawn line are on the second shot, the arrow on the last — and no timeline marker",
        len(HL) == 1 and HL[0]["pr"]["text"] in ("2°C hotter", "أحر بدرجتين") and near(HL[0]["s"], ms[1]["s"]) and len(SC) == 1 and near(SC[0]["s"], ms[1]["s"]) and len(AR3) == 1 and near(AR3[0]["s"], ms[2]["s"]) and x["markers"] == 0,
        {"HL": HL, "SC": SC, "AR": AR3, "markers": x["markers"]})
    chk(f"[{lang}] the music runs under the whole video and ends with it", music_ok(d), sounds(d))
    if lang == "en":
        r = await E("""async()=>{const S=window.__studio;const r=await S.engine.exportProject(S.editor.project,{preset:'youtube',format:'webm',res:'720p',fps:30,quality:'high',width:320,height:180});
          const v=document.createElement('video');v.muted=true;v.src=URL.createObjectURL(r.blob);await new Promise(x=>v.onloadedmetadata=x);const c=document.createElement('canvas');c.width=320;c.height=180;const g=c.getContext('2d',{willReadFrequently:true});
          const at=async t=>{v.currentTime=t;await new Promise(x=>v.onseeked=x);g.drawImage(v,0,0,320,180);return g.getImageData(0,0,320,180).data};
          const red=d=>{let n=0,sx=0;for(let i=0;i<320*180;i++){const r=d[i*4],gg=d[i*4+1],b=d[i*4+2];if(r>170&&gg<110&&b<110){n++;sx+=i%320}}return n?[n,sx/n]:[0,0]};
          const a=red(await at(0.95)),b2=red(await at(1.55));const y=await at(4.9);const k=(90*320+256)*4;return {a,b:b2,yel:[y[k],y[k+1],y[k+2]]}}""")
        chk("[en] in the exported video the red circle moves right with the subject (its centre ~+22 px of 320 in 0.6 s)", r["a"][0] > 30 and r["b"][0] > 30 and 12 < r["b"][1] - r["a"][1] < 40, r)
        chk("[en] in the exported video the yellow shot is printed on paper (warm, off-white, no pure yellow)", r["yel"][2] > 35 and r["yel"][0] < 245, r)
        # the old meanings still hold
        for q, ok, name in [("slow zoom on every clip", lambda d: all("scale" in c["kf"] and c["sp"] == 1 for c in mains(d)), "a slow zoom is still a zoom"),
                            ("slow motion on the second clip", lambda d: mains(d)[1]["sp"] == 0.5 and mains(d)[0]["sp"] == 1, "slow motion is still a speed"),
                            ("seamless transitions between the clips", lambda d: d["trans"] == ["pushL", "pushL"] and len(mains(d)) == 3, "seamless transitions aren't a loop")]:
            await fresh(pg, lang); cards, missed = await ask(pg, q)
            await E("()=>(document.querySelector('[data-testid=mate-all]')||document.querySelector('[data-testid=mate-apply-0]')).click()"); await pg.wait_for_timeout(1500)
            d2 = await E(DUMP); chk(f"[{lang}] {name} («{q}»)", ok(d2) and not missed, {"cards": cards, "d": [(c["n"], c["sp"], c["kf"]) for c in mains(d2)], "t": d2["trans"]})
    ov = await E("()=>({sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth})")
    chk(f"[{lang} {w}] nothing sticks out of the page", ov["sw"] <= ov["cw"] + 1, ov)
    chk(f"[{lang} {w}] no page errors and no failed step", not errs, errs)
    await ctx.close()

JEN = ('johnny harris style with sound effects: an animated map from Shanghai to Riyadh on the second clip, paper cut-out of the person with a white border and 3D parallax, '
       'rack focus on the first clip, halftone on the last clip, headlines match cut "Silver hits record", "Demand surges", "Mines can\'t keep up", a counter up to 25000, '
       'a projector sound, a riser into a sub drop')
JAR = ('أسلوب جوني هاريس مع المؤثرات الصوتية: خريطة متحركة من شنغهاي إلى الرياض على المقطع الثاني، قصاصة ورقية للشخص بحدود بيضاء وعمق ثلاثي الأبعاد، تمويه عدسي على المقطع الأول، '
       'نقاط الطباعة على المقطع الأخير، قطع متطابق للعناوين "الفضة تسجل رقماً قياسياً"، "الطلب يرتفع"، "المناجم لا تلحق"، عداد حتى 25000، صوت آلة عرض، صوت تصاعدي ثم ضربة عميقة')
JX = """()=>{const p=window.__studio.editor.project,A=p.assets,all=p.tracks.flatMap(t=>t.clips.map(c=>({c,ti:p.tracks.indexOf(t)})));
  const cuts=all.filter(o=>o.c.type==='media'&&A[o.c.asset]?.alpha==='stacked').map(o=>({ti:o.ti,fx:o.c.effects.map(e=>e.type),op:o.c.opacity??1,kx:(o.c.keyframes.x||[]).map(k=>k.v),ks:(o.c.keyframes.scale||[]).map(k=>k.v)}));
  const main=p.tracks.filter(t=>t.kind==='video').slice(-1)[0],c0=main.clips[0];
  return {cuts,base:{ks:(c0.keyframes.scale||[]).map(k=>k.v),fxk:Object.keys(c0.keyframes).filter(k=>k.startsWith('fx.')).map(k=>c0.keyframes[k].map(q=>q.v))},
    beds:all.filter(o=>o.c.type==='media'&&/projector/.test(A[o.c.asset]?.name||'')).map(o=>[o.c.start,o.c.dur,o.c.volume])}}"""
async def johnny(b, w, lang):
    ctx = await b.new_context(viewport={"width": w, "height": 900 if w > 500 else 844}); pg = await ctx.new_page(); errs = []; E = pg.evaluate
    pg.on("pageerror", lambda e: errs.append(str(e)[:300])); pg.on("console", lambda m: errs.append(m.text[:300]) if m.type == "warning" and "agents:" in m.text else None)
    await pg.add_init_script("window.__studio219=true"); await fresh(pg, lang)
    t0 = time.time(); cards, missed = await ask(pg, JAR if lang == "ar" else JEN)
    chk(f"[{lang} {w}] Johnny-Harris brief: 13 steps read, nothing unread", len(cards) == 13 and not missed, {"cards": cards, "missed": missed})
    await E("()=>document.querySelector('[data-testid=mate-all]').click()")
    await pg.wait_for_function("[...document.querySelectorAll('.mate .mcard')].every(x=>x.classList.contains('done'))", timeout=180000); await pg.wait_for_timeout(1500)
    d = await E(DUMP); x = await E(JX); ms = mains(d); secs = time.time() - t0
    chk(f"[{lang}] the style in one word: paper, grain, a warm look, a hand-held camera on every clip; connected pushes ({secs:.0f}s)",
        all("paper" in c["fx"] and "grain" in c["fx"] and c["col"] and c["col"].get("temperature", 0) > 0 and "rotation" in c["kf"] for c in ms) and d["trans"] == ["pushL", "pushL"], ms)
    mp = gfx(d, "mp-route")
    chk(f"[{lang}] the animated map is on the second shot, from Shanghai to Riyadh", len(mp) == 1 and near(mp[0]["s"], ms[1]["s"]) and near(mp[0]["d"], ms[1]["d"]) and mp[0]["pr"]["from"] in ("Shanghai", "شنغهاي") and mp[0]["pr"]["to"] in ("Riyadh", "الرياض"), mp)
    cu = x["cuts"]
    chk(f"[{lang}] the paper cut-out: the person on top, a white copy just under it, a soft black shadow under that, sliding",
        len(cu) == 3 and cu[0]["fx"] == [] and cu[1]["fx"] == ["silWhite"] and cu[2]["fx"] == ["silBlack", "blur"] and cu[0]["ti"] < cu[1]["ti"] < cu[2]["ti"] and cu[2]["op"] < 0.5 and cu[2]["kx"][-1] > cu[2]["kx"][0], cu)
    chk(f"[{lang}] 3D parallax: the person grows faster than the picture behind it", cu and cu[0]["ks"] and x["base"]["ks"] and (cu[0]["ks"][-1] / cu[0]["ks"][0]) > (x["base"]["ks"][-1] / x["base"]["ks"][0]) + 0.05, x)
    chk(f"[{lang}] rack focus: the first shot starts blurred and comes sharp", x["base"]["fxk"] and x["base"]["fxk"][0][0] > 1 and x["base"]["fxk"][0][-1] == 0 and "blur" in ms[0]["fx"], x["base"])
    chk(f"[{lang}] halftone on the last shot only", "halftone" in ms[2]["fx"] and "halftone" not in ms[0]["fx"] and "halftone" not in ms[1]["fx"], ms)
    hd = sorted([c for c in plain(d) if c["d"] < 0.3], key=lambda c: c["s"]); sh = sfx(d, "shutter")
    chk(f"[{lang}] the headline match cut: 6 headlines × 0.24 s on the last shot, a shutter on each", len(hd) == 6 and near(hd[0]["s"], ms[2]["s"]) and len(sh) == 6 and all(near(a["s"], h["s"]) for a, h in zip(sh, hd)), {"hd": hd, "sh": sh})
    ct = gfx(d, "ch-counter")
    chk(f"[{lang}] the counter takes the shot that is still free (the first), up to 25000", len(ct) == 1 and near(ct[0]["s"], ms[0]["s"]) and ct[0]["pr"]["to"] == 25000, ct)
    chk(f"[{lang}] a slide projector softly under the whole video", len(x["beds"]) == 2 and near(x["beds"][0][0], 0) and near(sum(b2[1] for b2 in x["beds"]), end(d)) and all(b2[2] < 0.5 for b2 in x["beds"]), x["beds"])
    R, Sd = sfx(d, "riser"), sfx(d, "subdrop")
    chk(f"[{lang}] the riser lands on the first cut, where the sub drop hits; the sounds of the style come with their pieces", len(R) == 1 and len(Sd) == 1 and near(Sd[0]["s"], ms[1]["s"]) and near(R[0]["s"], max(0, ms[1]["s"] - 2.15), 0.05)
        and len(sfx(d, "thud")) == 1 and len(sfx(d, "paper")) == 1 and near(sfx(d, "paper")[0]["s"], ms[1]["s"]), sounds(d))
    if lang == "en":
        r = await E("""async()=>{const S=window.__studio;const r=await S.engine.exportProject(S.editor.project,{preset:'youtube',format:'webm',res:'720p',fps:30,quality:'high',width:320,height:180});
          const v=document.createElement('video');v.muted=true;v.src=URL.createObjectURL(r.blob);await new Promise(x=>v.onloadedmetadata=x);const c=document.createElement('canvas');c.width=320;c.height=180;const g=c.getContext('2d',{willReadFrequently:true});
          v.currentTime=3.5;await new Promise(x=>v.onseeked=x);g.drawImage(v,0,0,320,180);const d=g.getImageData(0,0,320,180).data;let land=0,sea=0,red=0;
          for(let i=0;i<320*180;i++){const R=d[i*4],G=d[i*4+1],B=d[i*4+2];if(R>200&&G>170&&B<150&&R-B>60)land++;if(R>200&&G>195&&B>165)sea++;if(R>170&&G<90&&B<90)red++}return {land,sea,red}}""")
        chk("[en] the exported map shot is a paper map: a highlighted land, paper sea, and the red route", r["land"] > 1500 and r["sea"] > 1500 and r["red"] > 40, r)
        # the silhouette effects on a picture with real see-through parts
        q = await E("""async()=>{const S=window.__studio,p=S.editor.project;const c=document.createElement('canvas');c.width=200;c.height=200;const g=c.getContext('2d');g.fillStyle='#ff0000';g.beginPath();g.arc(100,100,60,0,7);g.fill();
          const b=await new Promise(r=>c.toBlob(r,'image/png'));const f=new File([b],'disc.png',{type:'image/png'});const dt=new DataTransfer();dt.items.add(f);const inp=document.querySelector('[data-testid=file-input]');inp.files=dt.files;inp.dispatchEvent(new Event('change',{bubbles:true}));
          await new Promise(r=>{const k=setInterval(()=>{if(Object.values(S.editor.project.assets).some(a=>a.name==='disc')){clearInterval(k);r()}},100)});
          const a=Object.values(S.editor.project.assets).find(a=>a.name==='disc');return a.id}""")
        out = {}
        for fx in ("silWhite", "silBlack"):
            out[fx] = await E("""async(o)=>{const S=window.__studio;S.editor.run('t',p=>{for(const t of p.tracks)t.clips=[];p.transitions=[]});const a=S.editor.project.assets[o.id];S.actions.addAsset(a,0);
              S.editor.run('t',p=>{const c=p.tracks.flatMap(t=>t.clips).find(c=>c.asset===o.id);c.effects=[{id:'e1',type:o.fx,enabled:true,params:{amount:1}}];c.dur=1;p.background='#2040ff'});
              const r=await S.engine.exportProject(S.editor.project,{preset:'youtube',format:'webm',res:'720p',fps:30,quality:'high',width:320,height:180});const v=document.createElement('video');v.muted=true;v.src=URL.createObjectURL(r.blob);
              await new Promise(x=>v.onloadedmetadata=x);v.currentTime=0.5;await new Promise(x=>v.onseeked=x);const c=document.createElement('canvas');c.width=320;c.height=180;const g=c.getContext('2d');g.drawImage(v,0,0,320,180);
              const m=[...g.getImageData(160,90,1,1).data].slice(0,3),e=[...g.getImageData(8,8,1,1).data].slice(0,3);return {mid:m,edge:e}}""", {"id": q, "fx": fx})
        chk("[en] a white silhouette fills the shape white and keeps what is around it; a black one fills it black",
            min(out["silWhite"]["mid"]) > 215 and min(out["silBlack"]["mid"][:2]) < 40 and out["silWhite"]["edge"] == out["silBlack"]["edge"] and out["silWhite"]["edge"][0] < 150, out)
    ov = await E("()=>({sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth})")
    chk(f"[{lang} {w}] Johnny brief: nothing sticks out, no errors, no failed step", ov["sw"] <= ov["cw"] + 1 and not errs, {"ov": ov, "errs": errs})
    await ctx.close()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); await run(b, 1440, "en"); await run(b, 390, "ar"); await johnny(b, 1440, "en"); await johnny(b, 390, "ar"); await b.close()
try:
    time.sleep(2.5); asyncio.run(main())
finally:
    srv.terminate()
print("PASS" if not fails else f"FAIL {len(fails)}: {fails}"); raise SystemExit(1 if fails else 0)
