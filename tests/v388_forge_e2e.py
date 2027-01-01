"""v388: SceneForge whole, as a customer uses it: the site -> its signed door -> the real orchestrator -> a real MP4; and a phone as the
camera. Needs scene-forge-studio installed (pnpm install) and ffmpeg. Ports 8541 / 8542. Run: python3 tests/v388_forge_e2e.py"""
import json, os, signal, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); F = ROOT + "/scene-forge-studio"; bad = []
if not os.path.isdir(F + "/node_modules"): print("skipped: run `pnpm install` in scene-forge-studio first"); sys.exit(0)
def ok(c, w, d=""):
    print(("  ok   " if c else "  FAIL ") + w + ("" if c else f"  -> {d}"), flush=True)
    if not c: bad.append(w)
S = "p" * 40; D = tempfile.mkdtemp(prefix="nooi-forge2-"); B = "http://localhost:8541"
for x in ("public", "node_modules", "lib", "package.json"): os.symlink(f"{ROOT}/{x}", f"{D}/{x}")
clean = {k: v for k, v in os.environ.items() if not k.startswith(("FORGE_", "OLLAMA_", "LLM_", "AI_VFX", "DATABASE_URL", "FIREBASE_", "BLENDER_"))}
api = subprocess.Popen(["node", "--import", "tsx", "src/main.ts"], cwd=F + "/services/orchestrator", env=dict(clean, FORGE_PORT="8542", FORGE_VAR_DIR=D + "/var", FORGE_PROXY_SECRET=S, FORGE_PUBLIC_URL=B + "/forge-api", FORGE_PAGE_URL=B + "/forge"), stdout=open(D + "/api.log", "w"), stderr=subprocess.STDOUT, start_new_session=True)
site = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=dict(clean, PORT="8541", FORGE_API_URL="http://127.0.0.1:8542", FORGE_PROXY_SECRET=S, PUBLIC_BASE_URL=""), stdout=open(D + "/site.log", "w"), stderr=subprocess.STDOUT, start_new_session=True)
try:
    for u in ("http://127.0.0.1:8542/health", B + "/forge-api/health"):
        for _ in range(200):
            try: h = json.load(urllib.request.urlopen(u, timeout=3)); break
            except Exception: time.sleep(.3)
        else: raise SystemExit(f"{u} didn't answer\n" + open(D + "/api.log").read()[-1500:])
    ok(h["ok"] and h["ffmpeg"], "the studio's server answers through the site", h)
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]); c = b.new_context(viewport={"width": 1360, "height": 860}, accept_downloads=True); g = c.new_page(); errs = []; g.on("pageerror", lambda e: errs.append(str(e)))
        g.goto(B + "/forge/?edit&lang=en"); g.get_by_test_id("add-text").click(); g.get_by_test_id("add-shape").click(); g.get_by_test_id("shape-rect").click(); g.wait_for_function("__forge.get().server&&__forge.get().server.ok", timeout=15000)
        g.evaluate("""()=>{const f=__forge,t=structuredClone(f.get().timeline);t.comps[0].durationFrames=15;t.comps[0].layers.forEach(l=>{l.outFrame=15});f.set({timeline:t,picked:null})}""")
        g.get_by_test_id("export").click(); g.locator(".modal select").nth(0).select_option("server"); g.locator(".modal select").nth(1).select_option("0.5"); g.wait_for_function("document.querySelector('[data-testid=cost] b')", timeout=15000); ok(not g.get_by_test_id("go").is_disabled(), "the real server says the price of a project it has never seen", g.get_by_test_id("cost").inner_text()); g.get_by_test_id("go").click()
        g.wait_for_selector('[data-testid=made], .modal .err', timeout=150000); e = g.locator(".modal .err"); ok(e.count() == 0, "the export on the server ends", e.inner_text() if e.count() else "")
        if not e.count():
            href = g.locator(".made a").get_attribute("href"); f = D + "/a.mp4"; open(f, "wb").write(urllib.request.urlopen(href if href.startswith("http") else B + href, timeout=30).read())   # (no sign-in: the link's own signature)
            v = json.loads(subprocess.check_output(["ffprobe", "-v", "error", "-count_frames", "-show_streams", "-of", "json", f]))["streams"][0]; ok([v["codec_name"], v["width"], v["height"], v["nb_read_frames"]] == ["h264", 540, 960, "15"], "a real MP4: size and frames", v)
            try: urllib.request.urlopen((href if href.startswith("http") else B + href).replace("sig=", "sig=0"), timeout=10); ok(False, "a changed link is refused")
            except urllib.error.HTTPError as x: ok(x.code in (401, 403, 404), "a changed link is refused", x.code)
        g.locator(".modal header button").click()
        r = g.evaluate("async()=>{const a=await fetch('/forge-api/v1/credits').then(r=>r.json());const o=await fetch('/forge-api/v1/projects',{headers:{'x-dev-user':'eve'}}).then(r=>r.json());const m=await fetch('/forge-api/v1/projects').then(r=>r.json());return[a.account,a.ledger.length,o.projects.length,m.projects.length]}"); ok(r[0] == "site:local" and r[1] >= 2 and r[2] == 0 and r[3] >= 1, "the account is the site's; another customer sees nothing of it", r)
        g.get_by_test_id("tab-director").click(); g.get_by_test_id("prompt").fill("A 6 second launch film"); ok(g.get_by_test_id("direct").is_disabled() and g.locator(".hint.warn").count() > 0, "without a local language model the director says so instead of pretending")
        # a phone
        g.get_by_test_id("tab-scene").click(); g.get_by_role("button", name="Steer with a phone").click(); g.wait_for_selector(".qr svg"); code = g.locator(".code.big").inner_text().strip(); m = b.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True); q = m.new_page(); q.goto(f"{B}/forge/pair?code={code}&lang=en"); q.get_by_text("Connected").wait_for(timeout=10000)
        g.get_by_text("Connected: turn the phone").wait_for(timeout=10000) if g.get_by_text("Connected: turn the phone").count() else g.wait_for_timeout(600)
        for _ in range(3): q.get_by_role("button", name="left").click(); q.wait_for_timeout(80)
        g.get_by_role("button", name="Keep this direction").click(timeout=10000); rot = g.evaluate("__forge.get().scene.camera.transform.rotation"); ok(abs(rot[1] - 15) < .1, "three taps on the phone turned the camera 15 degrees", rot); m.close()
        ok(not errs, "no page errors", errs); b.close()
finally:
    for x in (site, api):
        try: os.killpg(x.pid, signal.SIGTERM); x.wait(20)
        except Exception: pass
if bad: print(open(D + "/api.log").read()[-1800:])
print("v388 forge whole:", "OK" if not bad else f"{len(bad)} FAILED"); sys.exit(1 if bad else 0)
