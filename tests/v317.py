# v317: the trend gauntlet — 19 viral formats (recipe, reaction, lyric/karaoke, glow-up, motivational quote, text-message story,
# fail compilation, retro VHS, real-estate tour, rewind, podcast clip, stop motion, workout timer, unboxing, wedding invitation,
# replying to a comment, fit check, seamless loop, Eid greeting), each built from ONE sentence in the agents' box, in English on a
# computer and in Arabic on a phone, on a fresh project with real files — then every result checked on the timeline, and the
# hard ones checked in the exported video itself (flip, picture in picture, stop motion, seamless loop). Plus a 30-clip stress run.
# This is the bar the big editors (CapCut, Filmora, Edits) set: one sentence → the whole edit, nothing silently dropped.
import asyncio, json, os, subprocess, tempfile, time
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8817; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v317-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
M = D + "/in"; os.makedirs(M)
FF = ["ffmpeg", "-v", "error", "-y"]
# c0: red on the left, blue on the right (a flip swaps them) · c1: green with a white bar racing across (stop motion holds it) · c2: yellow
subprocess.run(FF + ["-f", "lavfi", "-i", "color=c=red:s=640x360:r=30:d=2", "-f", "lavfi", "-i", "color=c=blue:s=320x360:r=30:d=2", "-filter_complex", "[0][1]overlay=320:0", "-c:v", "libvpx-vp9", "-b:v", "300k", f"{M}/c0.webm"], check=True, stdin=subprocess.DEVNULL)
subprocess.run(FF + ["-f", "lavfi", "-i", "color=c=green:s=640x360:r=30:d=2", "-f", "lavfi", "-i", "color=c=white:s=40x60:r=30:d=2", "-filter_complex", "[0][1]overlay=x='mod(t*600\\,600)':y=150", "-c:v", "libvpx-vp9", "-b:v", "300k", f"{M}/c1.webm"], check=True, stdin=subprocess.DEVNULL)
subprocess.run(FF + ["-f", "lavfi", "-i", "color=c=yellow:s=640x360:r=30:d=2", "-c:v", "libvpx-vp9", "-b:v", "200k", f"{M}/c2.webm"], check=True, stdin=subprocess.DEVNULL)
subprocess.run(FF + ["-f", "lavfi", "-i", "aevalsrc=exp(-28*mod(t\\,0.5))*sin(2*PI*70*t):d=12:s=48000", "-c:a", "libopus", f"{M}/song.webm"], check=True, stdin=subprocess.DEVNULL)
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
async def fresh(pg, lang, clips=("c0", "c1", "c2"), timeline=True):
    E = pg.evaluate
    await pg.goto(B + "/studio/?new=1"); await pg.wait_for_function("window.__studio&&" + P, timeout=30000)
    await E("(l)=>{const S=window.__studio;S.ui.set({lang:l});S.ui.set({rail:'media',panelOpen:true})}", lang)
    await pg.set_input_files('[data-testid="file-input"]', [f"{M}/{c}.webm" for c in clips] + [f"{M}/song.webm"])
    await pg.wait_for_function("Object.values(" + P + ".assets).length>=%d" % (len(clips) + 1), timeout=60000)
    if timeline:   # the clips on the timeline in order, like a creator who already dropped them in
        await E("""()=>{const S=window.__studio,p=S.editor.project;const as=Object.values(p.assets).filter(a=>a.kind!=='audio').sort((a,b)=>a.name<b.name?-1:1);let t=0;for(const a of as){S.actions.addAsset(a,t);t+=2}S.editor.select([]);S.ui.set({panelOpen:false});S.player.seek(0.5)}""")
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
TRENDS = [
 ["recipe", 'recipe video: vertical, ingredients list "2 eggs, 1 cup flour, milk", a step title on each clip "Mix", "Bake", "Serve", a timer on the second clip, a ding sound on every cut, add the music',
  'فيديو وصفة: عمودي، قائمة المكونات "بيضتان، كوب دقيق، حليب"، عنوان خطوة على كل مقطع "اخلط"، "اخبز"، "قدّم"، مؤقت على المقطع الثاني، صوت جرس عند كل قطع، أضف الموسيقى', True,
  lambda d: (d["w"] * 16 == d["h"] * 9 and (lambda L, m: len(L) == 1 and near(L[0]["s"], m[0]["s"]) and near(L[0]["d"], m[0]["d"]) and len(str(L[0]["pr"]["items"]).split("|")) == 3)(gfx(d, "ig-checklist"), mains(d))
   and len(plain(d)) == 3 and [c["s"] for c in sorted(plain(d), key=lambda c: c["s"])] == [c["s"] for c in mains(d)]
   and (lambda T: len(T) == 1 and near(T[0]["s"], mains(d)[1]["s"]) and near(T[0]["d"], mains(d)[1]["d"]))(gfx(d, "tm-clock")) and lands(d, "ding") and music_ok(d))],
 ["reaction", 'reaction video: picture in picture of the second clip in the top corner, comment bubble "this is crazy" at the start, a pop sound',
  'فيديو ردة فعل: صورة داخل صورة للمقطع الثاني في الزاوية العلوية، فقاعة تعليق "هذا جنون" في البداية، صوت فرقعة', True,
  lambda d: (lambda ov: len(ov) == 1 and ov[0]["n"] == "c1" and ov[0]["sc"] < 0.5 and ov[0]["y"] < 0 and ov[0]["x"] > 0 and ov[0]["s"] == 0)([c for t in [t for t in d["tr"] if t["k"] == "video"][:-1] for c in t["clips"]])
   and [c["n"] for c in mains(d)] == ["c0", "c2"] and (lambda C: len(C) == 1 and C[0]["s"] == 0 and C[0]["pr"]["text"] in ("this is crazy", "هذا جنون"))(gfx(d, "so-comment")) and len(sfx(d, "pop")) == 1],
 ["lyric", 'lyric video: captions word by word, karaoke style, add the music, neon glow on the text',
  'فيديو كلمات أغنية: ترجمة كلمة بكلمة بأسلوب الكاريوكي، أضف الموسيقى، توهج نيون على النص', True,
  lambda d: music_ok(d) and len(mains(d)) == 3],
 ["glowup", 'glow up transition: a zoom transition on every cut, add the music',
  'تحول قلو اب: انتقال تقريب عند كل قطع، أضف الموسيقى', True,
  lambda d: d["trans"].count("zoomIn") == 2 and not any("glow" in c["fx"] for c in mains(d)) and music_ok(d)],
 ["quote", 'motivational quote: a slow zoom on every clip, black and white on every clip, typewriter text "Discipline beats motivation", add the music, fade out at the end',
  'اقتباس تحفيزي: تقريب بطيء على كل المقاطع، أبيض وأسود على كل المقاطع، نص آلة كاتبة "الانضباط يتفوق على الحماس"، أضف الموسيقى، اختفاء تدريجي في النهاية', True,
  lambda d: all("scale" in c["kf"] for c in mains(d)) and all("mono" in c["fx"] for c in mains(d)) and len(texts(d)) == 1 and texts(d)[0]["ai"] == "typewriter" and near(texts(d)[0]["s"], 0) and near(texts(d)[0]["s"] + texts(d)[0]["d"], end(d))
   and mains(d)[-1]["fo"] > 0 and mains(d)[0]["fo"] == 0 and music_ok(d)],
 ["chat", 'text message story: chat messages "where are you?", "on my way", "hurry!", a notification "New message" at the start, typing sound',
  'قصة رسائل: رسائل دردشة "وينك؟"، "بالطريق"، "استعجل!"، إشعار "رسالة جديدة" في البداية، صوت كتابة', True,
  lambda d: (lambda C: len(C) == 1 and C[0]["s"] == 0 and C[0]["pr"]["m1"] in ("where are you?", "وينك؟") and C[0]["pr"]["m3"] in ("hurry!", "استعجل!"))(gfx(d, "so-chat")) and (lambda N: len(N) == 1 and N[0]["s"] == 0 and N[0]["pr"]["title"] in ("New message", "رسالة جديدة"))(gfx(d, "so-notify"))
   and not plain(d) and len(sfx(d, "typing")) == 1],
 ["fail", 'fail compilation: freeze the last clip, record scratch sound, text "wait for it…" on the first clip, slow motion on the last clip',
  'تجميعة مواقف: ثبّت المقطع الأخير، صوت خدش أسطوانة، نص "انتظر…" على المقطع الأول، حركة بطيئة على المقطع الأخير', True,
  lambda d: (lambda ms: any(c["fz"] is not None for c in ms) and len(plain(d)) == 1 and near(plain(d)[0]["s"], ms[0]["s"]) and near(plain(d)[0]["d"], ms[0]["d"]) and ms[0]["sp"] == 1
   and any(c["n"] == "c2" and c["sp"] == 0.5 for c in ms) and (lambda S, F: len(S) == 1 and abs(S[0]["s"] - F["s"]) < 0.1)(sfx(d, "scratch"), [c for c in ms if c["fz"] is not None][0]))(mains(d))],
 ["vhs", 'retro vhs edit: vhs look on every clip, glitch transition between the clips, grain on every clip, add the music',
  'مونتاج ريترو: مظهر في إتش إس على كل المقاطع، انتقال تشويش بين المقاطع، حبيبات على كل المقاطع، أضف الموسيقى', True,
  lambda d: all("vhs" in c["fx"] and "grain" in c["fx"] and "rain" not in c["fx"] and "glitch" not in c["fx"] for c in mains(d)) and d["trans"].count("glitch") == 2 and not sfx(d, "glitch") and music_ok(d)],
 ["estate", 'real estate tour: horizontal, smooth zoom on every clip, location tag "Riyadh · Al Malqa", price tag "1.2M SAR", call to action "Book a visit" at the end',
  'جولة عقارية: أفقي، تقريب ناعم على كل المقاطع، وسم الموقع "الرياض · الملقا"، بطاقة سعر "1.2 مليون ريال"، واختم بـ "احجز زيارة"', True,
  lambda d: d["w"] * 9 == d["h"] * 16 and all("scale" in c["kf"] for c in mains(d)) and (lambda P: len(P) == 1 and P[0]["s"] == mains(d)[0]["s"] and P[0]["pr"]["place"] in ("Riyadh · Al Malqa", "الرياض · الملقا"))(gfx(d, "co-pin"))
   and len(gfx(d, "bd-price")) == 3 and (lambda E: len(E) == 1 and near(E[0]["s"] + E[0]["d"], end(d)))(plain(d))],
 ["rewind", 'rewind trend: reverse the last clip, speed up the last clip 2x, rewind sound',
  'ترند الترجيع: اعكس المقطع الأخير، سرّع المقطع الأخير مرتين، صوت ترجيع', True,
  lambda d: (lambda ms: ms[-1]["rev"] and ms[-1]["sp"] == 2 and not ms[0]["rev"] and ms[0]["sp"] == 1 and (lambda R: len(R) == 1 and near(R[0]["s"], ms[-1]["s"], 0.1))(sfx(d, "rewind")))(mains(d)) and "wind" not in d["trans"]],
 ["podcast", 'podcast clip: a sound wave, title "Episode 12", progress bar at the top',
  'مقطع بودكاست: موجة صوتية، عنوان "الحلقة 12"، شريط تقدم في الأعلى', True,
  lambda d: (lambda W: len(W) == 1 and W[0]["s"] == 0 and near(W[0]["d"], end(d)))(gfx(d, "au-wave")) and len(mains(d)) == 3 and not any("wave" in c["fx"] for c in mains(d)) and len(plain(d)) == 1 and len(gfx(d, "tm-bar")) == 1],
 ["stopmotion", 'stop motion: frame drop effect on every clip, a click sound on every cut',
  'ستوب موشن: تقطيع الإطارات على كل المقاطع، صوت نقرة عند كل قطع', True,
  lambda d: all(c["ch"] == 8 for c in mains(d)) and lands(d, "click")],
 ["workout", 'workout timer: a countdown 3 on each clip, a timer, beep sound on every cut, add the music',
  'مؤقت تمرين: عد تنازلي 3 على كل مقطع، مؤقت، صوت صفارة عند كل قطع، أضف الموسيقى', True,
  lambda d: len(plain(d)) == 3 and (lambda T: len(T) == 1 and T[0]["s"] == 0 and near(T[0]["d"], end(d)))(gfx(d, "tm-clock")) and lands(d, "beep") and music_ok(d)],
 ["unboxing", 'unboxing: zoom in on the first clip, a pop sound, sparkles effect, text "it\'s finally here"',
  'فتح صندوق: تقريب على المقطع الأول، صوت فرقعة، مؤثر لمعان، نص "وصل أخيراً"', True,
  lambda d: "scale" in mains(d)[0]["kf"] and "scale" not in mains(d)[1]["kf"] and any("sparkle" in c["fx"] for c in mains(d)) and len(sfx(d, "pop")) == 1 and len(plain(d)) == 1],
 ["wedding", 'wedding invitation: elegant title "Sara & Omar", soft fade between the clips, warm look, date "12.12.2026", add the music',
  'دعوة زفاف: عنوان أنيق "سارة وعمر"، تلاشي ناعم بين المقاطع، لون دافئ، تاريخ "12.12.2026"، أضف الموسيقى', True,
  lambda d: d["trans"].count("fade") == 2 and (lambda T: len(T) == 1 and T[0]["pr"]["day"] == 12 and str(T[0]["pr"]["month"]) in ("DECEMBER", "ديسمبر") and T[0]["pr"]["year"] == 2026 and near(T[0]["s"] + T[0]["d"], end(d)))(gfx(d, "tm-date"))
   and any(c["col"] and c["col"].get("temperature", 0) > 0 for c in mains(d)) and not any(c["col"] and c["col"].get("contrast", 0) == -0.2 for c in mains(d)) and len(plain(d)) == 1 and music_ok(d)],
 ["reply", 'replying to comment: comment bubble "how did you do this?" at the start, then text "here\'s how" on the first clip',
  'الرد على تعليق: فقاعة تعليق "كيف سويته؟" في البداية، ثم نص "هكذا" على المقطع الأول', True,
  lambda d: len(gfx(d, "so-comment")) == 1 and len(plain(d)) == 1 and near(plain(d)[0]["s"], mains(d)[0]["s"]) and near(plain(d)[0]["d"], mains(d)[0]["d"])],
 ["fit", 'fit check: mirror every clip, flash transition between the clips, add the music',
  'فحص الإطلالة: اعكس كل المقاطع أفقياً، انتقال ومضة بين المقاطع، أضف الموسيقى', True,
  lambda d: all(c["fh"] and not c["rev"] for c in mains(d)) and d["trans"].count("flash") == 2 and d["w"] > d["h"] and not any("mirror" in c["fx"] for c in mains(d)) and music_ok(d)],
 ["loop", 'loop video: make it loop seamlessly, crossfade at the end',
  'فيديو حلقة: اجعله يتكرر بسلاسة، تلاشي في النهاية', True,
  lambda d: (lambda ms: len(ms) == 4 and ms[-1]["n"] == "c0" and ms[-1]["d"] <= 0.81 and ms[-1]["fo"] == 0 and d["trans"].count("fade") >= 1)(mains(d))],
 ["eid", 'Eid greeting: title "Eid Mubarak", lanterns, warm look, add the music, end with "Happy Eid"',
  'تهنئة عيد: عنوان "عيدكم مبارك"، زينة وفوانيس، لون دافئ، أضف الموسيقى، اختم بـ "كل عام وأنتم بخير"', True,
  lambda d: (lambda L: len(L) == 1 and L[0]["s"] == 0 and near(L[0]["d"], end(d)))(gfx(d, "sh-lanterns")) and len(plain(d)) == 2 and music_ok(d)],
]
EXPORT = """async(o)=>{const S=window.__studio;const r=await S.engine.exportProject(S.editor.project,{preset:'youtube',format:'webm',res:'720p',fps:30,quality:'high',width:o.w,height:o.h});
  const v=document.createElement('video');v.muted=true;v.src=URL.createObjectURL(r.blob);await new Promise(x=>v.onloadedmetadata=x);if(!isFinite(v.duration)){v.currentTime=1e6;await new Promise(x=>v.ontimeupdate=x)}
  const c=document.createElement('canvas');c.width=o.w;c.height=o.h;const g=c.getContext('2d');const out=[];
  for(const t of o.ts){v.currentTime=t;await new Promise(x=>v.onseeked=x);g.drawImage(v,0,0,o.w,o.h);out.push(o.px.map(([x,y])=>[...g.getImageData(Math.floor(x*o.w),Math.floor(y*o.h),1,1).data].slice(0,3)))}
  return {dur:v.duration,out}}"""
def is_col(p, c):
    r, g, b = p; return {"red": r > 150 and g < 90 and b < 90, "blue": b > 150 and r < 90 and g < 90, "green": g > 90 and r < 90 and b < 90, "yellow": r > 150 and g > 150 and b < 100, "white": r > 200 and g > 200 and b > 200}[c]
async def run(b, w, lang):
    ctx = await b.new_context(viewport={"width": w, "height": 900 if w > 500 else 844}); pg = await ctx.new_page(); errs = []; E = pg.evaluate
    pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    await pg.add_init_script("window.__studio219=true")
    ok_all = 0
    for key, en, ar, tl, check in TRENDS:
        await fresh(pg, lang, timeline=tl)
        t0 = time.time(); cards, missed = await ask(pg, ar if lang == "ar" else en)
        await E("()=>(document.querySelector('[data-testid=mate-all]')||document.querySelector('[data-testid=mate-apply-0]')).click()")
        await pg.wait_for_function("(()=>{const c=[...document.querySelectorAll('.mate .mcard')];return c.length&&c.every(x=>x.classList.contains('done'))})()", timeout=60000); await pg.wait_for_timeout(1200)
        d = await E(DUMP); secs = time.time() - t0
        try: ok = bool(check(d))
        except Exception as e: ok = False; d["err"] = str(e)
        good = ok and not missed and len(cards) >= 2 and secs < 25
        ok_all += good
        chk(f"[{lang} {w}] {key}: one sentence → the whole edit ({len(cards)} steps, {secs:.1f}s)", good, {"cards": cards, "missed": missed, "d": d} if not good else None)
        if lang == "en" and key in ("fit", "reaction", "stopmotion", "loop") and good:   # the hard ones, checked in the exported video itself
            if key == "fit":
                x = await E(EXPORT, {"w": 160, "h": 90, "ts": [0.5], "px": [[0.2, 0.5], [0.8, 0.5]]})
                chk(f"[{lang}] fit: the exported picture is flipped (blue on the left, red on the right)", is_col(x["out"][0][0], "blue") and is_col(x["out"][0][1], "red"), x)
            if key == "reaction":
                x = await E(EXPORT, {"w": 160, "h": 90, "ts": [0.5], "px": [[0.79, 0.32], [0.25, 0.6]]})
                chk(f"[{lang}] reaction: the exported video shows clip 2 (green) in the top-right corner over clip 1", is_col(x["out"][0][0], "green") and is_col(x["out"][0][1], "red"), x)
            if key == "stopmotion":
                ts = [2 + i / 30 for i in range(1, 29)]
                x = await E("""async(o)=>{const S=window.__studio;const r=await S.engine.exportProject(S.editor.project,{preset:'youtube',format:'webm',res:'720p',fps:30,quality:'high',width:320,height:180});
                  const v=document.createElement('video');v.muted=true;v.src=URL.createObjectURL(r.blob);await new Promise(x=>v.onloadedmetadata=x);const c=document.createElement('canvas');c.width=320;c.height=180;const g=c.getContext('2d');const xs=[];
                  for(const t of o.ts){v.currentTime=t;await new Promise(x=>v.onseeked=x);g.drawImage(v,0,0,320,180);const d=g.getImageData(0,90,320,1).data;let at=-1;for(let i=0;i<320;i++){if(d[i*4]>200&&d[i*4+1]>200&&d[i*4+2]>200){at=i;break}}xs.push(at)}return xs}""", {"ts": ts})
                ch = sum(1 for a, b2 in zip(x, x[1:]) if abs(a - b2) > 2)
                chk(f"[{lang}] stop motion: the bar jumps about 8 times a second in the export, not 30 ({ch} changes in 0.93 s)", 4 <= ch <= 10, x)
            if key == "loop":
                x = await E(EXPORT, {"w": 160, "h": 90, "ts": [0.1, 6.55], "px": [[0.2, 0.5], [0.8, 0.5]]})
                chk(f"[{lang}] loop: the exported video ends on the picture it starts with", x["dur"] > 6.4 and all(is_col(a, c) for a, c in zip(x["out"][1], ["red", "blue"])) and all(is_col(a, c) for a, c in zip(x["out"][0], ["red", "blue"])), x)
    chk(f"[{lang} {w}] the gauntlet: all {len(TRENDS)} trends built from one sentence", ok_all == len(TRENDS), ok_all)
    if lang == "en":   # stress: 30 clips, four "every clip" steps in one sentence — all applied, fast
        await fresh(pg, lang, timeline=False)
        await E("""()=>{const S=window.__studio,p=S.editor.project;const as=Object.values(p.assets).filter(a=>a.kind!=='audio').sort((a,b)=>a.name<b.name?-1:1);let t=0;for(let i=0;i<30;i++){S.actions.addAsset(as[i%3],t);t+=2}S.editor.select([]);S.player.seek(0.5)}""")
        t0 = time.time(); cards, missed = await ask(pg, "film look on every clip, cross dissolve between the clips, a ding on every cut, slow zoom on every clip")
        await E("()=>document.querySelector('[data-testid=mate-all]').click()")
        await pg.wait_for_function("(()=>{const c=[...document.querySelectorAll('.mate .mcard')];return c.length&&c.every(x=>x.classList.contains('done'))})()", timeout=90000); await pg.wait_for_timeout(1500)
        d = await E(DUMP); secs = time.time() - t0; ms = mains(d)
        chk(f"[{lang}] stress: 30 clips — a look, a zoom on all 30, 29 dissolves, 29 dings, in {secs:.1f}s", len(ms) == 30 and all(c["col"] and c["kf"] for c in ms) and d["trans"].count("fade") == 29 and len(sfx(d, "ding")) == 29 and secs < 40 and not missed,
            {"n": len(ms), "trans": len(d["trans"]), "ding": len(sfx(d, "ding")), "secs": secs, "missed": missed})
    ov = await E("()=>({sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth})")
    chk(f"[{lang} {w}] nothing sticks out of the page", ov["sw"] <= ov["cw"] + 1, ov)
    chk(f"[{lang} {w}] no page errors", not errs, errs)
    await ctx.close()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); await run(b, 1440, "en"); await run(b, 390, "ar"); await b.close()
try:
    time.sleep(2.5); asyncio.run(main())
finally:
    srv.terminate()
print("PASS" if not fails else f"FAIL {len(fails)}: {fails}"); raise SystemExit(1 if fails else 0)
