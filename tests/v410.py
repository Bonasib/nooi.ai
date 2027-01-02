"""v410: the whole film from the motion studio's box: pictures and videos are cut and placed, a client's own script is followed, what is missing is made
by engines (price first), voices, work that goes on after the page is closed. Everything outside is a stand-in: nothing is spent.
Port 8410. Run: python3 tests/v410.py (ONLY=en|ar, SHOTS=dir)"""
import functools, http.server, json, os, subprocess, sys, tempfile, threading
from playwright.sync_api import sync_playwright
PORT = int(os.environ.get("PORT", "8410")); R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); bad = []; TMP = tempfile.mkdtemp(prefix="nooi-410-")
def ok(c, w, d=""):
    print(("  ok   " if c else "  FAIL ") + w + ("" if c else f"  -> {d}"), flush=True)
    if not c: bad.append(w)
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(H, directory=R + "/public")); threading.Thread(target=srv.serve_forever, daemon=True).start()
def ff(*a): subprocess.run(["ffmpeg", "-v", "error", "-y", *a], check=True)
# 6 s: 2 s of a moving test picture, 2 s nearly black, 2 s of another; somebody "speaks" at 0.5–2 and 4–5.5
CLIP = f"{TMP}/shop.webm"; ff("-f", "lavfi", "-i", "testsrc2=s=320x180:r=12:d=2", "-f", "lavfi", "-i", "color=0x030303:s=320x180:r=12:d=2", "-f", "lavfi", "-i", "mandelbrot=s=320x180:r=12:start_scale=2", "-f", "lavfi", "-i", "sine=f=300:d=6",
  "-filter_complex", "[2]trim=duration=2,setpts=PTS-STARTPTS[m];[0][1][m]concat=n=3:v=1[v];[3]volume='8*(between(t,0.5,2)+between(t,4,5.5))':eval=frame[a]", "-map", "[v]", "-map", "[a]", "-c:v", "libvpx", "-b:v", "600k", "-c:a", "libopus", CLIP)
PIC = f"{TMP}/cup.png"; ff("-f", "lavfi", "-i", "gradients=s=400x300:d=1:c0=0x8a5a3c:c1=0xf0c080", "-frames:v", "1", PIC); MADE = f"{TMP}/made.webm"; ff("-f", "lavfi", "-i", "testsrc=s=320x568:r=12:d=5", "-c:v", "libvpx", "-b:v", "400k", MADE); SAID = f"{TMP}/say.wav"; ff("-f", "lavfi", "-i", "sine=f=220:d=1.4", SAID); LONG = f"{TMP}/note.txt"; open(LONG, "w").write("no")
SCRIPT = {"en": "Scene 1 (2s): a cup of coffee, steam rising\nText: Your morning starts here\nScene 2 (3s): the door of the shop opens\nText: Come in\nScene 3 (2s): the name\nText: Sukoon", "ar": "مشهد ١ (٢ ثانية): كوب قهوة يتصاعد منه البخار\nالنص: صباحك يبدأ هنا\nمشهد ٢ (٣ ثوان): باب المقهى يُفتح\nالنص: أهلاً بك\nمشهد ٣ (٢ ثانية): الاسم\nالنص: سكون"}
C = "__forge.get().timeline.comps.find(c=>c.id===__forge.get().timeline.main)"
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    for lang, size in (("en", (1280, 800)), ("ar", (390, 844))):
        if os.environ.get("ONLY", lang) != lang: continue
        T = lang; ctx = b.new_context(viewport={"width": size[0], "height": size[1]}); errs = []; asked = {"llm": [], "quote": [], "jobs": [], "up": 0, "say": []}; state = {"live": "rendering", "llm": None}
        def site(r):
            u = r.request.url.split("/v1/")[1]; m = r.request.method; j = (lambda o, s=200: r.fulfill(status=s, json=o))
            if u.startswith("config"): return j({"llm": {"on": True}, "registry": {"seedance20": {"kind": "video", "name": "Seedance 2.0"}, "nano": {"kind": "image", "name": "Nano Banana"}}})
            if u == "llm/json": asked["llm"].append(r.request.post_data_json); return j(state["llm"]) if state["llm"] else j({"error": "off"}, 503)
            if u == "jobs/quote": asked["quote"].append(r.request.post_data_json); return j({"cost": 40})
            if u == "uploads": asked["up"] += 1; return j({"url": "/media/given.png"})
            if u == "jobs" and m == "POST":
                q = r.request.post_data_json; asked["jobs"].append(q); return j({"error": "The engine is resting."}, 503) if "refuse" in q["prompt"] else j({"id": f"job{len(asked['jobs'])}", "status": "queued"})
            if u.startswith("jobs/live"): return j({"jobs": {i: {"id": i, "status": state["live"], "progress": 40, "url": "/media/made.webm" if state["live"] == "done" else None} for i in u.split("ids=")[1].split(",")}})
            if u == "voice/natural": return j({"ready": True, "per900": 10, "staff": False}) if m == "GET" else (asked["say"].append(r.request.post_data_json), j({"url": "/media/say.wav"}))[1]
            return j({}, 404)
        ctx.route("**/v1/**", site); ctx.route("**/media/**", lambda r: r.fulfill(path=SAID if r.request.url.endswith("wav") else MADE, content_type="audio/wav" if r.request.url.endswith("wav") else "video/webm"))
        def page():
            g = ctx.new_page(); g.set_default_timeout(45000); g.on("pageerror", lambda e: errs.append(str(e))); g.goto(f"http://127.0.0.1:{PORT}/forge/index.html?lang={lang}"); g.wait_for_function("window.__forge"); return g
        shot = lambda g, n: os.environ.get("SHOTS") and g.screenshot(path=f"{os.environ['SHOTS']}/{lang}-{n}.png", full_page=False)
        fits = lambda g: g.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
        # 1 — their own files, the text AI places them, nothing is paid for
        g = page(); g.get_by_test_id("home-files").set_input_files([CLIP, PIC, LONG]); g.wait_for_function("document.querySelectorAll('[data-testid=home-media] figure').length===2 && !document.querySelector('[data-testid=home-media] progress')"); ok(True, T + ": a video and a picture are taken, a text file isn't"); shot(g, "home"); ok(fits(g), T + ": the first page fits")
        state["llm"] = {"headline": "Sukoon" if lang == "en" else "سكون", "cta": "Order today" if lang == "en" else "اطلب اليوم", "preset": "luxury", "music": "luxury", "look": "Warm light.", "scenes": [{"title": "Your morning" if lang == "en" else "صباحك", "use": "m1 a", "seconds": 3, "shot": "x"}, {"title": "Slowly" if lang == "en" else "على مهل", "use": "m2", "seconds": 3, "shot": "y"}, {"title": "Sukoon" if lang == "en" else "سكون", "use": "draw", "seconds": 3, "shot": "z"}]}
        g.get_by_test_id("home-prompt").fill("An ad for my coffee shop “Sukoon”. Order today" if lang == "en" else "إعلان لمقهاي «سكون». اطلب اليوم"); g.get_by_test_id("home-make").click(); g.get_by_test_id("scene-3").wait_for(); q = asked["llm"][-1]
        ok(len(q.get("images", [])) == 1 and "m1: video" in q["prompt"] and "make video" not in q["prompt"], T + ": the AI sees a sheet of the files, and may not make anything", q["prompt"][:200]); ok(not asked["jobs"] and g.get_by_test_id("story-make").count() == 0, T + ": nothing to pay for"); g.wait_for_timeout(900); shot(g, "scenes"); ok(fits(g), T + ": the scenes fit")
        m = g.evaluate("__forge.get().story.media[0]"); ok(all(not (x["from"] < 1.9 and x["to"] > 2.2) for x in m["moments"]) and min(m["moments"], key=lambda x: x["score"])["from"] >= 1.9 and min(m["moments"], key=lambda x: x["score"])["to"] <= 4.2, T + ": the video is cut where it was cut, its dark part comes last", m["moments"]); ok(len(m["talk"]) == 2 and m["talk"][0]["from"] < .6, T + ": and where somebody speaks is found", m["talk"])
        g.get_by_test_id("title-2").fill("Changed" if lang == "en" else "معدّل"); g.get_by_test_id("story-build").click(); g.wait_for_function(f"__forge.get().tab==='motion' && {C}.layers.some(l=>l.type==='video')"); g.wait_for_function("__forge.get().timeline.audio.some(a=>a.asset.startsWith('mus_'))")
        l = g.evaluate(f"{C}.layers.map(l=>[l.type,l.text||l.asset||''])"); ok(["text", "Changed" if lang == "en" else "معدّل"] in l and sum(x[0] == "image" for x in l) > 1 and not any(x[0] == "code" for x in l), T + ": the film has the files and the changed words; words without a picture stand on one of the client's own (v425)", l); g.wait_for_timeout(1500); shot(g, "film")
        # 2 — speech without its silences, from the words alone; without the text AI
        state["llm"] = None; g.close(); g = page(); g.get_by_test_id("home-files").set_input_files(CLIP); g.wait_for_function("document.querySelectorAll('[data-testid=home-media] figure').length===1 && !document.querySelector('[data-testid=home-media] progress')"); g.get_by_test_id("home-prompt").fill("Remove the silences" if lang == "en" else "احذف الصمت من الفيديو"); g.get_by_test_id("home-make").click(); g.get_by_test_id("scene-2").wait_for(); s = g.evaluate("__forge.get().story.story"); ok(len(s["scenes"]) == 2 and all(x["sound"] for x in s["scenes"]) and s["by"] == "rules", T + ": the silences are gone, the speech is kept, without any AI", s); g.get_by_test_id("story-build").click(); g.wait_for_function("__forge.get().timeline.audio.filter(a=>a.id.startsWith('own_')).length===2"); ok(True, T + ": with its own sound")
        # 3 — a script of their own, engines for what is missing
        g.close(); g = page(); g.get_by_test_id("home-prompt").fill(SCRIPT[lang]); g.get_by_test_id("how-make").click(); g.get_by_test_id("home-files").set_input_files(PIC); g.wait_for_function("document.querySelectorAll('[data-testid=home-media] figure').length===1 && !document.querySelector('[data-testid=home-media] progress')"); state["llm"] = {"headline": "", "look": "Warm light.", "scenes": [{"title": "NOT THIS", "use": "animate m1", "prompt": "steam rises from the cup"}, {"title": "NOR THIS", "use": "make video", "prompt": "a shop door opens"}, {"use": "draw"}]}
        g.get_by_test_id("home-make").click(); g.get_by_test_id("scene-3").wait_for(); s = g.evaluate("__forge.get().story.story"); ok([x["seconds"] for x in s["scenes"]] == [2, 3, 2] and s["own"] and "NOT" not in s["scenes"][0]["title"] and s["scenes"][0]["title"], T + ": the client's script word for word, with its times", s["scenes"]); g.wait_for_function("/80/.test(document.querySelector('[data-testid=story-make]')?.textContent||'')"); ok(len(asked["jobs"]) == 0, T + ": the price is shown, nothing is sent"); shot(g, "make")
        g.get_by_test_id("story-make").click(); g.wait_for_function("Object.keys(__forge.get().story.jobs).length===2"); a = asked["jobs"]; ok(asked["up"] == 1 and a[0]["inputs"] == {"startImage": "/media/given.png"} and "inputs" not in a[1] and a[1]["prompt"].startswith("a shop door opens. Warm light.") and a[0]["meta"]["audio"] is False and a[0]["cid"] != a[1]["cid"], T + ": each request says what to make; only the picture to animate is sent", a)
        # the page is closed while they are being made
        g.wait_for_timeout(700); g.close(); n = len(asked["jobs"]); state["live"] = "done"; g = page(); g.get_by_test_id("home-edit").click(); g.get_by_test_id("tab-story").click(); g.wait_for_function("__forge.get().story.story.scenes.filter(s=>s.use.id).length===2"); ok(len(asked["jobs"]) == n, T + ": opened again, they are fetched and not paid for twice"); g.wait_for_timeout(600); shot(g, "made"); g.get_by_test_id("story-build").click(); g.wait_for_function(f"{C}.layers.filter(l=>l.type==='video').length===2"); ok(True, T + ": both are in the film")
        # 4 — one that fails says why, and the film can still be made
        g.get_by_test_id("tab-story").click(); g.evaluate("(()=>{const d=structuredClone(__forge.get().story);d.ask.voice=true;d.story.scenes[2].say='Welcome home';d.story.scenes[2].use={kind:'make',what:'image',prompt:'please refuse'};__forge.set({story:d})})()"); g.wait_for_function("/4[1-9]|5\\d/.test(document.querySelector('[data-testid=story-make]')?.textContent||'')"); g.get_by_test_id("story-make").click(); g.locator("[data-testid=scene-3] .bad").wait_for(); ok("resting" in g.locator("[data-testid=scene-3] .bad").inner_text() and len(asked["say"]) == 1 and g.evaluate("!!__forge.get().story.story.scenes[2].voice"), T + ": a refusal says why; the voice is made once", g.locator("[data-testid=scene-3] .bad").inner_text()); g.get_by_test_id("story-build").click(); g.wait_for_function("__forge.get().timeline.audio.some(a=>a.id.startsWith('voice_'))"); ok(fits(g), T + ": the film is there with its voice")
        ok(not errs, T + ": no errors", errs[:3]); ctx.close()
    b.close()
print("FAILED: " + ", ".join(bad) if bad else "all ok"); sys.exit(bool(bad))
