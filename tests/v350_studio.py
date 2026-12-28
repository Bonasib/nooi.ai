#!/usr/bin/env python3
"""v350: the whole-site audit, part 2 — nooi Studio (/studio/). English on a computer and Arabic on a phone: every
rail section, every tab of it, every button in its panel; then a clip on the timeline and its settings — every tab,
every button; the top bar's menus. After each section: script errors (with the button that caused them), the app
wider than the screen, things cut off at the screen's edge, "undefined / NaN" shown, buttons with no name, text in
the other language. Port 8851. Prints a JSON report; exits 1 when anything is found."""
import os, sys, json, subprocess, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8851; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v350s-"); os.makedirs(D + "/data"); os.makedirs(D + "/media")
os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
CLIP = D + "/clip.webm"; PIC = D + "/pic.png"; SND = D + "/tone.wav"
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", "testsrc2=s=640x360:d=4:r=24", "-f", "lavfi", "-i", "sine=f=330:d=4", "-c:v", "libvpx-vp9", "-b:v", "300k", "-c:a", "libopus", "-shortest", CLIP], check=True)
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", "color=c=0x33aa66:s=600x600", "-frames:v", "1", PIC], check=True)
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", "sine=f=220:d=3", SND], check=True)
env = dict(os.environ, PORT=str(PORT), SECRET_KEY="v" * 40, FIREBASE_PROJECT_ID="", AGENTS_AUTO_LEARN="false", MIRROR_MEDIA="false", NV_AUTOCHECK="false", FREE_PERIOD="false")
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

JS = r"""
async ({scope, label, deep}) => {
  const W = ms => new Promise(r => setTimeout(r, ms));
  const A = window.__aud = window.__aud || {errs: []};
  const vis = el => { if (!el.isConnected) return false; const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false; if (r.bottom < 0 || r.top > innerHeight + 4000) return false; const s = getComputedStyle(el); return s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.02 };
  const risky = el => { const a = (el.dataset.testid || '') + ' ' + (el.getAttribute('aria-label') || '') + ' ' + (el.title || '') + ' ' + (el.textContent || '').slice(0, 40);
    return /delete|remove|sign out|log ?out|حذف|احذف|clear|امسح|pay|buy|ادفع|download|تنزيل|export|تصدير|record|سجّل|microphone|camera|الكاميرا|share|مشاركة|copy|نسخ|full ?screen|new project|مشروع جديد|language|اللغة|العربية|english|theme|المظهر|stabil|close|إغلاق|back to site|nooi\.ai/i.test(a) || el.closest('a[href]') || el.matches('input[type=file],label:has(input[type=file])') };
  const key = el => (el.dataset.testid || el.getAttribute('aria-label') || el.title || el.textContent.trim().slice(0, 28) || el.tagName);
  const root = () => document.querySelector(scope);
  const esc = () => { document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true})); };
  let clicks = 0;
  const tabsOf = () => { const R = root(); return R ? [...R.querySelectorAll('.subtabs [role=tab]')].filter(vis) : [] };
  // (v380) Stock & AI has its tabs in groups: each group, then each of its tabs
  const grs = () => { const R = root(); return R ? [...R.querySelectorAll('.stk380 button')] : [] };
  for (let gi = 0; gi < Math.max(1, grs().length); gi++) {
  const gp = () => { const g = grs()[gi]; if (g && g.getAttribute('aria-selected') !== 'true') g.click(); }; gp(); await W(150);
  const nt = Math.max(1, tabsOf().length);
  for (let ti = 0; ti < nt; ti++) {
  const pick = () => { gp(); const tb = tabsOf()[ti]; if (tb && tb.getAttribute('aria-selected') !== 'true') { tb.click(); clicks++ } };
  pick(); await W(150);
  for (let i = 0; i < 260; i++) {
    pick(); const R = root(); if (!R) break;
    const els = [...R.querySelectorAll('button,[role=button],[data-testid]:not(div):not(section)')].filter(el => vis(el) && !el.closest('.subtabs,.mode380,.stk380'));
    const el = els[i]; if (!el) break;
    if (el.disabled || risky(el)) continue;
    window.__cur = label + ':' + key(el);
    const before = document.querySelectorAll('[role=dialog],.modal,.sheet').length;
    try { el.click() } catch (e) { A.errs.push([window.__cur, String(e).slice(0, 200)]) } clicks++;
    await W(60);
    const dlg = [...document.querySelectorAll('[role=dialog],.modal')].filter(vis);
    if (deep && dlg.length > before) {
      for (let j = 0; j < 40; j++) { const d = [...document.querySelectorAll('[role=dialog],.modal')].filter(vis).pop(); if (!d) break;
        const ins = [...d.querySelectorAll('button,[role=tab]')].filter(vis); const e2 = ins[j]; if (!e2) break;
        if (e2.disabled || risky(e2)) continue; window.__cur = label + ':' + key(el) + ' › ' + key(e2); try { e2.click() } catch (e) { A.errs.push([window.__cur, String(e)]) } clicks++; await W(50); }
      esc(); await W(80); esc(); await W(60);
    }
  }
  }
  }
  await W(200);
  return {clicks, look: look()};
  function look() {
    const vw = innerWidth, out = {}, se = document.scrollingElement;
    out.wide = se.scrollWidth - vw;
    const scroller = el => { for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) { const s = getComputedStyle(p); if (/auto|scroll|hidden|clip/.test(s.overflowX)) return true } return false };
    out.off = [...document.querySelectorAll('#root *')].filter(e => { if (!vis(e) || e.closest('svg,canvas') || !e.textContent.trim() && !e.matches('button,input,select')) return false; const r = e.getBoundingClientRect(); return (r.right > vw + 2 || r.left < -2) && !scroller(e) }).slice(0, 4).map(e => (String(e.className || e.tagName)).slice(0, 40) + ' ' + e.textContent.trim().slice(0, 30));
    const tw = document.createTreeWalker(document.getElementById('root'), NodeFilter.SHOW_TEXT); const bad = [], wrong = []; const ar = document.documentElement.lang === 'ar';
    for (let n; n = tw.nextNode();) { const t = n.nodeValue.trim(), pe = n.parentElement; if (!t || !pe || !vis(pe) || pe.closest('script,style,code,[translate=no],textarea,option')) continue;
      if (/\bundefined\b|\bNaN\b|\[object Object\]/.test(t)) bad.push(t.slice(0, 60));
      if (ar) { const w = t.match(/[A-Za-z]{3,}/g) || []; if (w.length >= 3 && !/[؀-ۿ]/.test(t)) wrong.push(t.slice(0, 60)); }
      else if (/[؀-ۿ]{2,}/.test(t) && !pe.closest('[lang=ar],[dir=rtl],select,[data-lang]')) wrong.push(t.slice(0, 60)); }
    out.bad = [...new Set(bad)].slice(0, 5); out.wrong = [...new Set(wrong)].slice(0, 8);
    out.noname = [...document.querySelectorAll('#root button')].filter(e => vis(e) && !e.textContent.trim() && !e.getAttribute('aria-label') && !e.title).slice(0, 6).map(e => (e.dataset.testid || e.className || 'button').toString().slice(0, 40));
    return out;
  }
}
"""

def main():
    rep = {}; fails = 0
    try:
        for _ in range(80):
            try: urllib.request.urlopen(B + "/v1/health", timeout=1); break
            except Exception: time.sleep(0.25)
        with sync_playwright() as p:
            b = p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
            for w, lang in [(1440, "en"), (390, "ar")]:
                if os.environ.get("AUDIT_DEV") not in (None, "", lang): continue
                ctx = b.new_context(viewport={"width": w, "height": 900 if w > 800 else 844}, has_touch=w < 800, locale="ar-SA" if lang == "ar" else "en-US")
                pg = ctx.new_page()
                pg.route("**/v1/jobs**", lambda r: r.fulfill(status=200, content_type="application/json", body=json.dumps({"id": "j1", "status": "rendering"})) if r.request.method == "POST" else r.continue_())
                pg.route(lambda u: not u.startswith(B) and not u.startswith("data:") and not u.startswith("blob:"), lambda r: r.abort())
                pg.on("pageerror", lambda e: pg.evaluate("e=>{(window.__aud=window.__aud||{errs:[]}).errs.push([window.__cur||'?',e])}", str(e)[:220]))
                pg.on("console", lambda m: m.type == "error" and not any(x in m.text for x in ("Failed to load resource", "net::", "ERR_", "INFO: ", "404", "403", "401", "favicon")) and pg.evaluate("e=>{(window.__aud=window.__aud||{errs:[]}).errs.push([window.__cur||'?','console: '+e])}", m.text[:220]))
                pg.on("dialog", lambda d: d.dismiss()); pg.on("popup", lambda pp: pp.close())
                pg.goto(B + "/studio/?new=1&lang=" + lang)
                pg.wait_for_function("window.__studio&&document.querySelector('[data-testid=preview]')", timeout=30000)
                pg.evaluate("l=>{try{window.__studio.ui&&0}catch(e){};document.addEventListener('click',e=>{const a=e.target.closest('a[href]');if(a)e.preventDefault()},true);window.open=()=>null}", lang)
                lg = pg.evaluate("document.documentElement.lang")
                rails = ["rail-" + r for r in ["media", "stock", "templates", "titles", "transitions", "effects", "light", "audio", "stickers", "people", "auto"]]
                # a clip, a picture and a sound in the library and on the timeline
                try:
                    pg.evaluate("()=>window.__studio.ui.set({rail:'media',panelOpen:true})"); pg.wait_for_timeout(300); pg.set_input_files('[data-testid="file-input"]', [CLIP, PIC, SND])
                    pg.wait_for_function("Object.values(window.__studio.editor.project.assets).length>=3", timeout=40000); pg.wait_for_timeout(1500)
                    pg.evaluate("()=>{const s=window.__studio,as=Object.values(s.editor.project.assets);as.forEach(a=>{try{s.actions.addAsset(a)}catch(e){}});s.editor.select([])}"); pg.wait_for_timeout(600)
                except Exception as e: rep[lang + ":setup"] = {"crash": str(e)[:200]}; fails += 1
                todo = [(r, "[data-testid=panel],.panel,aside") for r in rails] + [("clip", None), ("top", "header,.topbar,.sitebar")]
                if "/" in os.environ.get("AUDIT_PART", ""): i, n = map(int, os.environ["AUDIT_PART"].split("/")); todo = todo[(i - 1) * len(todo) // n:i * len(todo) // n]   # (v387: 20 minutes were not enough on GitHub)
                for name, scope in todo:
                    lbl = f"{lang}:{name}"
                    try:
                        if name.startswith("rail-"):
                            pg.evaluate("t=>{const s=window.__studio;s.editor.select([]);const b=document.querySelector('[data-testid='+t+']');if(b&&b.getBoundingClientRect().width)b.click();else s.ui.set({rail:t.slice(5),panelOpen:true})}", name); pg.wait_for_timeout(300)
                            sc = pg.evaluate("()=>{for(const s of ['.panel']){if(document.querySelector(s))return s}return 'main'}")
                        elif name == "clip":
                            pg.evaluate("()=>{const s=window.__studio,c=s.editor.project.tracks.flatMap(t=>t.clips).find(c=>c.type!=='text');if(c)s.editor.select([c.id]);s.ui.set({panelOpen:false,inspectorOpen:true,sheet:'inspector'})}"); pg.wait_for_timeout(400)
                            sc = pg.evaluate("()=>{for(const s of ['.inspector']){if(document.querySelector(s))return s}return '#root'}")
                        else: sc = scope
                        r = pg.evaluate(JS, {"scope": sc, "label": lbl, "deep": True})
                    except Exception as e:
                        r = {"crash": str(e)[:300]}
                        try: pg.keyboard.press("Escape")
                        except Exception: pass
                    errs = pg.evaluate("()=>(window.__aud||{errs:[]}).errs.splice(0)")
                    found = {}
                    if r.get("crash"): found["crash"] = r["crash"]
                    if errs: found["errs"] = errs[:8]
                    L = r.get("look") or {}
                    for k in ("off", "bad", "wrong", "noname"):
                        if L.get(k): found[k] = L[k]
                    if (L.get("wide") or 0) > 1: found["wide"] = L["wide"]
                    rep[lbl] = {"clicks": r.get("clicks"), "scope": sc if 'sc' in dir() else None, **found}
                    if set(found) - {"wrong"}: fails += 1   # text in the other language is a list to review (engine and people names stay in Latin letters), not a failure
                    print(("  ✗ " if set(found) - {"wrong"} else "  · " if found else "  ✓ ") + lbl + f" [{lg}] " + (json.dumps(found, ensure_ascii=False)[:600] if found else f"({r.get('clicks')} taps)"), flush=True)
                ctx.close()
            b.close()
    finally:
        srv.terminate()
    print(json.dumps({"sections": len(rep), "with_findings": fails}, ensure_ascii=False))
    json.dump(rep, open("/tmp/v350_studio.json", "w"), ensure_ascii=False, indent=1)
    sys.exit(1 if fails else 0)
main()
