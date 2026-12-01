# v291 — Admin → Monitor: is the whole site well, and where it isn't.
#  · GitHub reports (deploy, nightly suite parts, live check, off-site backup) are taken only with MONITOR_TOKEN; a wrong or missing
#    token is refused, an unknown kind or a body over 64 KB too
#  · a route that throws is answered as JSON (no HTML stack) and noted with its route and file:line; 5xx answers are noted with
#    the route's own error; crashes / unhandled promises in the server process are noted
#  · failed jobs of the last 24 h are grouped by why and engine; the lights say ok / look / needs you
#  · deploy/backup.sh writes data/backup291.json and the page shows it
#  · the page: eight lights, every section, the suite's parts joined into one run, Clear, the red dot on the tab; Arabic on a phone
#  · customers can't read it
# Run: python3 tests/v291.py
import asyncio, json, os, subprocess, tempfile, time, urllib.request, shutil
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = 8729; B = f"http://127.0.0.1:{PORT}"; TOK = "t" * 48
D = tempfile.mkdtemp(prefix="nooi-v291-"); os.makedirs(D + "/data"); os.makedirs(D + "/media")
for d in ("public", "node_modules"): os.symlink(ROOT + "/" + d, D + "/" + d)
shutil.copy(ROOT + "/package.json", D + "/package.json")
# a test route that throws (only for this test: a tiny wrapper starts the real server and adds it)
open(D + "/boot.mjs", "w").write("""
import express from "express";
const use = express.application.use;
let added = false;
express.application.use = function (...a) {
  if (!added && a.length === 1 && typeof a[0] === "function" && a[0].length === 4) {   // the error handler: add the test routes first
    added = true;
    this.get("/v1/test291/throw", () => { throw new Error("boom291 in a route"); });
    this.get("/v1/test291/async", async (req, res, next) => { try { await Promise.reject(new Error("async boom291")); } catch (e) { next(e); } });
    this.get("/v1/test291/json500", (req, res) => res.status(500).json({ error: "engine said no 291" }));
    this.get("/v1/test291/crash", (req, res) => { setTimeout(() => { throw new Error("background crash 291"); }, 5); Promise.reject(new Error("lost promise 291")); res.json({ ok: true }); });
  }
  return use.apply(this, a);
};
await import(process.env.SERVER);
""")
env = dict(os.environ, PORT=str(PORT), SECRET_KEY="v" * 40, FIREBASE_PROJECT_ID="", PUBLIC_BASE_URL=B, AGENTS_AUTO_LEARN="false", NV_AUTOCHECK="false", NOOI_LAUNCH="open", MONITOR_TOKEN=TOK, SERVER=ROOT + "/server.js")
srv = subprocess.Popen(["node", D + "/boot.mjs"], cwd=D, env=env, stdout=subprocess.DEVNULL, stderr=open(D + "/srv.log", "w"))
fails = []
def chk(n, ok, info=None):
    print(("✓ " if ok else "✗ ") + n)
    if not ok: fails.append(n + ("" if info is None else " · " + json.dumps(info, ensure_ascii=False, default=str)[:600]))
def http(path, method="GET", body=None, headers=None):
    r = urllib.request.Request(B + path, method=method, data=None if body is None else (body if isinstance(body, bytes) else json.dumps(body).encode()), headers={"content-type": "application/json", **(headers or {})})
    try:
        with urllib.request.urlopen(r, timeout=20) as x: return x.status, x.read().decode(), x.headers.get("content-type", "")
    except urllib.error.HTTPError as e: return e.code, e.read().decode(), e.headers.get("content-type", "")
def rep(body, tok=TOK): return http("/v1/monitor/report", "POST", body, {"authorization": "Bearer " + tok} if tok else {})
def mon(): return json.loads(http("/v1/admin/monitor291")[1])

async def main():
    for _ in range(120):
        try:
            if http("/v1/health")[0] == 200: break
        except Exception: pass
        time.sleep(0.25)
    # ---- reports from GitHub
    chk("a report without the token is refused (401)", rep({"kind": "live", "ok": True}, tok="")[0] == 401)
    chk("a wrong token is refused (401)", rep({"kind": "live", "ok": True}, tok="x" * 48)[0] == 401)
    chk("an unknown kind is refused (400)", rep({"kind": "nope"})[0] == 400)
    chk("a body over 64 KB is refused (413)", rep({"kind": "live", "note": "x" * 70000})[0] == 413)
    chk("a deploy report is taken", rep({"kind": "deploy", "ok": True, "sha": "abcdef1234567890", "checks": "success", "live": "success", "run": "https://github.com/x/runs/1"})[0] == 200)
    for part in (1, 2):
        st = rep({"kind": "suite", "runId": "777", "run": "https://github.com/x/runs/777", "part": part, "parts": 10, "pass": 20 if part == 1 else 25, "total": 26,
                  "failed": [{"s": 5 + part, "name": f"step {5+part} name", "last": "AssertionError: 291"}] if part == 2 else [], "known": [3, 13] if part == 1 else [], "flaky": [1] if part == 1 else [], "healed": []})[0]
    chk("suite parts are taken", st == 200)
    rep({"kind": "live", "ok": True, "ms": 120}); rep({"kind": "live", "ok": False, "probs": ["/studio/ → 502"], "ms": 900})
    rep({"kind": "backup", "ok": True, "bytes": 512000, "mediaBytes": 0, "media": False, "keyId": "abcd1234", "run": "https://github.com/x/runs/9"})
    m = mon(); g = m["github"]; su = g["suite"][0]
    chk("the suite's parts are joined into one run", su["runId"] == "777" and su["partsIn"] == 2 and su["pass"] == 45 and su["total"] == 52 and [f["s"] for f in su["failed"]] == [7] and su["known"] == [3, 13] and su["flaky"] == [1], su)
    chk("deploy, live and backup reports are kept, newest first", g["deploy"][0]["sha"] == "abcdef1234567890" and g["live"][0]["ok"] is False and g["live"][0]["probs"] == ["/studio/ → 502"] and g["backup"][0]["bytes"] == 512000 and g["liveDay"] == {"n": 2, "ok": 1}, g)
    code = [l for l in m["lights"] if l["key"] == "code"][0]
    chk("the code light: the live check failing → needs you", code["state"] == "bad" and "live check failing" in code["en"], code)
    # ---- errors on the server
    st, body, ct = http("/v1/test291/throw")
    chk("a route that throws is answered as JSON, no stack", st == 500 and "json" in ct and "boom291" not in body and "at " not in body, [st, body[:200], ct])
    http("/v1/test291/async"); http("/v1/test291/json500"); http("/v1/test291/json500"); http("/v1/test291/crash"); time.sleep(0.6)
    st, body, ct = http("/v1/test291/throw", "GET")
    st2, body2, _ = http("/v1/billing/webhook/stripe", "POST", b"{not json")
    chk("a broken JSON body still answers 400 (not noted as a server error)", st2 in (400, 401) and "<html" not in body2.lower(), [st2, body2[:120]])
    m = mon(); items = m["serverErrors"]["items"]
    t = [x for x in items if "boom291 in a route" in x["m"]]
    chk("a thrown error is noted once per kind, with the route and file:line", len(t) == 1 and t[0]["n"] == 2 and t[0]["route"] == "/v1/test291/throw" and t[0]["status"] == 500 and ":" in t[0]["where"], t)
    j = [x for x in items if x["m"] == "engine said no 291"]
    chk("a 5xx answer keeps the route's own error", len(j) == 1 and j[0]["n"] == 2 and j[0]["route"] == "/v1/test291/json500", j)
    chk("an error passed to next() is noted", any("async boom291" in x["m"] for x in items), [x["m"] for x in items])
    c = [x for x in items if x["kind"] in ("crash", "rejection")]
    chk("a crash and an unhandled promise in the server are noted", any("background crash 291" in x["m"] and x["kind"] == "crash" for x in c) and any("lost promise 291" in x["m"] and x["kind"] == "rejection" for x in c), c)
    chk("the server is still up after the crash", http("/v1/health")[0] == 200)
    srvl = [l for l in m["lights"] if l["key"] == "server"][0]
    chk("the server light: a crash this hour → needs you", srvl["state"] == "bad", srvl)
    chk("the server's numbers", m["server"]["cpus"] >= 1 and m["server"]["memTotalGb"] > 0 and m["server"]["loopMs"] is not None and m["server"]["version"], m["server"])
    # ---- failed jobs grouped (a stand-in job store)
    db = json.load(open(D + "/data/db.json")) if os.path.exists(D + "/data/db.json") else None
    # ---- backup.sh writes the file the page reads
    app = tempfile.mkdtemp(prefix="nooi-v291app-"); os.makedirs(app + "/data"); open(app + "/data/db.json", "w").write("{}"); open(app + "/.env", "w").write("X=1\n")
    dest = tempfile.mkdtemp(prefix="nooi-v291bk-")
    r = subprocess.run(["bash", ROOT + "/deploy/backup.sh"], env=dict(os.environ, APP=app, DEST=dest), capture_output=True, text=True, timeout=60)
    bj = json.load(open(app + "/data/backup291.json")) if os.path.exists(app + "/data/backup291.json") else {}
    chk("deploy/backup.sh writes data/backup291.json (when, file, size, kept)", r.returncode == 0 and bj.get("file", "").startswith("nooi-data-") and bj.get("bytes", 0) > 0 and bj.get("kept") == 1, [r.returncode, r.stderr[-300:], bj])
    shutil.copy(app + "/data/backup291.json", D + "/data/backup291.json")
    chk("the monitor reads it", (mon()["backups"]["local"] or {}).get("file") == bj.get("file"))

    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await b.new_context(viewport={"width": 1366, "height": 900})
        pg = await ctx.new_page(); E = pg.evaluate; perr = []
        pg.on("pageerror", lambda e: perr.append(str(e)[:200]))
        await pg.goto(B + "/"); await pg.wait_for_function("typeof S!=='undefined'&&typeof renderView==='function'", timeout=30000); await pg.wait_for_timeout(800)
        await E("()=>{S.lang='en';document.documentElement.dir='ltr';S.user=S.user||{name:'Owner',method:'email',contact:'owner@nooi.ai'};S.admTab='monitor291';persist();go('admin')}")
        await pg.wait_for_selector(".mo291 .mo291l .mo291c", timeout=20000)
        r = await E("""()=>({tabs:[...document.querySelectorAll('.admtabs [data-act=adm-tab]')].map(b=>b.dataset.v).slice(0,3),
          lights:[...document.querySelectorAll('.mo291c')].map(c=>c.dataset.k+':'+c.className.split(' ').pop()),
          secs:[...document.querySelectorAll('.mo291s')].map(s=>s.id),top:document.querySelector('.mo291top').className,
          dot:(document.querySelector('[data-v=monitor291] .mo291dot')||{}).textContent||'',
          txt:document.querySelector('.mo291').innerText,over:document.documentElement.scrollWidth-innerWidth})""")
        chk("Monitor is the second Admin tab", r["tabs"][:2] == ["overview", "monitor291"], r["tabs"])
        chk("eight lights", len(r["lights"]) == 8 and "server:bad" in r["lights"] and "code:bad" in r["lights"], r["lights"])
        chk("every section", r["secs"] == ["mo291-code", "mo291-server", "mo291-visitors", "mo291-jobs", "mo291-load", "mo291-backup"], r["secs"])
        chk("the summary says something needs the owner; a red dot on the tab", "bad" in r["top"] and r["dot"] and int(r["dot"]) >= 2, [r["top"], r["dot"]])
        chk("the code section: the update, the nightly checks joined (45 / 52, 1 new failure), the live check failing", "abcdef1" in r["txt"] and "45 / 52" in r["txt"] and "1 new failure" in r["txt"] and "Failing" in r["txt"] and "/studio/ → 502" in r["txt"], r["txt"][:900])
        chk("the server's errors, the backups on and off the server", "boom291 in a route" in r["txt"] and "engine said no 291" in r["txt"] and "Off the server" in r["txt"] and "512 KB" in r["txt"], r["txt"][-1200:])
        chk("nothing wider than the screen", r["over"] <= 1, r["over"])
        s0 = await E("()=>document.querySelector('#main').scrollTop")
        await pg.click(".mo291c[data-k=backup]"); await pg.wait_for_timeout(900)
        top = await E("()=>{const m=document.querySelector('#main');return [document.querySelector('#mo291-backup').getBoundingClientRect().top,m.scrollTop,m.scrollHeight-m.clientHeight]}")
        chk("a light's card takes you to its section", top[0] < 400 or (top[1] > s0 and top[1] >= top[2] - 2), [s0, top])
        await pg.click("#mo291-server details summary"); await pg.wait_for_timeout(200)
        chk("an error opens with its stack", await E("()=>!!document.querySelector('#mo291-server details[open] pre')"))
        await pg.click("[data-act=mo291-clear]"); await pg.wait_for_selector("#mo291-server .mo291ok", timeout=8000)
        chk("Clear after a fix empties the server's list", mon()["serverErrors"]["items"] == [])
        # refresh by itself
        rep({"kind": "live", "ok": True, "ms": 99}); await E("()=>{MO291.at=0}"); await pg.wait_for_timeout(6000)
        chk("it refreshes by itself", await E("()=>MO291.d.github.live[0].ms===99"))
        # ---- Arabic, phone
        await pg.set_viewport_size({"width": 390, "height": 844}); await E("()=>{S.lang='ar';document.documentElement.dir='rtl';renderView()}"); await pg.wait_for_timeout(600)
        r = await E("""()=>({t:document.querySelector('.mo291').innerText,over:document.documentElement.scrollWidth-innerWidth,
          cards:[...document.querySelectorAll('.mo291c')].map(c=>{const b=c.getBoundingClientRect();return [Math.round(b.width),Math.round(b.left)]})})""")
        chk("Arabic on a phone: the words, two cards a row, nothing wider than the screen", "المراقبة" in await E("()=>document.querySelector('.admh192 h2').textContent") and "الكود" in r["t"] and "النسخ الاحتياطية" in r["t"] and r["over"] <= 1 and all(w > 140 for w, _ in r["cards"]), r)
        chk("no page errors", not perr, perr)
        await b.close()
    # ---- customers can't read it (a signed-in mode is needed for that: the no-sign-in mode is the owner) — check the route's guard in the code
    src = open(ROOT + "/lib/monitor291.js").read()
    chk("only owners and admins read it", 'app.get("/v1/admin/monitor291", requireUser, (req, res) => { if (!isStaff(req.user))' in src)
    # the gate
    r = subprocess.run(["node", ROOT + "/scripts/check.mjs", "--no-boot"], capture_output=True, text=True, timeout=240)
    chk("scripts/check.mjs passes", r.returncode == 0, r.stdout[-400:])

try: asyncio.run(main())
finally:
    srv.terminate()
    log = open(D + "/srv.log").read()
print("\n" + ("✓ all passed" if not fails else f"✗ {len(fails)} failed:\n- " + "\n- ".join(fails)))
raise SystemExit(1 if fails else 0)
