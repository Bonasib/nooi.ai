// Motion code's host: one sealed frame (sandbox="allow-scripts", no same-origin) that starts the drawing worker and watches it.
// The preview shows the newest picture of each code clip (and asks for the next one); the export waits for every frame.
import type { Project, TextClip } from "@nooi/editor-core";
import { layersAt } from "@nooi/editor-core";
import runtimeUrl from "./sandbox.ts?worker&url";
import runtime3dUrl from "../scene3d/sandbox3d.ts?worker&url";
import { at as siteAt } from "../site";
import { gfont } from "../engine/fonthost";

export const CODE_EXAMPLE = `// m: frame, fps, t (seconds), dur, W, H, u (shorter side), p (props), audio(), bars(n), ctx (the canvas)
// M: nooi Motion — spring, interpolate, Easing, interpolateColors, noise2, random, shapes, toPath, evolve, loop, stagger
const x = m.ctx, s = M.spring({ frame: m.frame, fps: m.fps, config: { damping: 12 } });
const hue = M.interpolate(m.t, [0, m.dur], [170, 320]);
x.translate(m.W / 2, m.H / 2);
for (let i = 0; i < 12; i++) {
  const a = (i / 12) * Math.PI * 2 + m.t * 0.8, r = m.u * 0.28 * s;
  x.fillStyle = \`hsl(\${hue + i * 8} 90% 60%)\`;
  x.beginPath(); x.arc(Math.cos(a) * r, Math.sin(a) * r, m.u * (0.02 + 0.03 * m.audio()), 0, 7); x.fill();
}
x.fillStyle = "#fff"; x.font = \`800 \${m.u * 0.09}px Inter, Cairo, sans-serif\`; x.textAlign = "center"; x.textBaseline = "middle";
x.globalAlpha = M.interpolate(m.frame, [10, 25], [0, 1]); x.fillText("nooi", 0, 0);`;

/** (v372) two sealed frames: flat drawings (Canvas 2D) and product shots in 3D (scene3d/ — its own worker, more time for a frame) */
const bootOf = (ms: number, net: string) => `<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob:; worker-src blob:;${net}"><script>
let w = null, src = "", timers = new Map(), kept = [];
function mk() { w = new Worker(URL.createObjectURL(new Blob([src], { type: "text/javascript" })));
  w.onmessage = (e) => { const d = e.data; clearTimeout(timers.get(d.req)); timers.delete(d.req); parent.postMessage(d, "*", d.bmp ? [d.bmp] : []); };
  w.onerror = (e) => { e.preventDefault(); }; for (const k of kept) w.postMessage(k); }
function stop(why) { try { w.terminate(); } catch (x) {} for (const [r, tm] of timers) { clearTimeout(tm); parent.postMessage({ req: r, err: why }, "*"); } timers.clear(); mk(); }
addEventListener("message", (e) => { if (e.source !== parent) return; const d = e.data;
  if (d.type === "boot") { src = d.src; mk(); parent.postMessage({ type: "ready" }, "*"); return; }
  if (d.type === "font" || d.type === "model") { kept.push(d); w.postMessage(d); return; }
  if (d.type === "frame") { timers.set(d.req, setTimeout(() => stop("too slow (over ${ms / 1000} seconds for one frame)"), ${ms})); w.postMessage(d); } });
<\/script>`;

type Res = { bmp?: ImageBitmap; err?: string };
let seq = 0;
const pending = new Map<number, (r: Res) => void>();
const latest = new Map<string, { key: string; bmp: ImageBitmap }>();   // clip id → its newest picture
const asked = new Map<string, string>();                                // clip id → the frame being drawn
export const codeErrors = new Map<string, string>();
const ls = new Set<() => void>();
export const onCode = (f: () => void) => { ls.add(f); return () => void ls.delete(f); };
const tell = () => ls.forEach((f) => f());
/** a clip drawn by code in a sealed frame: flat ("code"), 3D written by hand ("scene3d") or a ready 3D shot ("p3-…") */
export const is3d = (tpl?: string) => !!tpl && (tpl === "scene3d" || tpl.startsWith("p3-"));
export const isCode = (tpl?: string) => tpl === "code" || is3d(tpl);
/** how many pictures one frame is averaged from: the export, and the preview when it rests on a frame (1 while it plays) */
export const QUALITY372 = { export: 6, rest: 4 };

class Host {
  frame: HTMLIFrameElement | null = null; booting: Promise<void> | null = null; have = new Map<string, Promise<string>>();
  constructor(private url: string, private html: string) {}
  boot(): Promise<void> {
    if (this.booting) return this.booting;
    this.booting = (async () => {
      const src = await fetch(new URL(this.url, location.href).href).then((r) => r.text());
      const host = (this.frame = Object.assign(document.createElement("iframe"), { title: "motion", srcdoc: this.html })); host.setAttribute("sandbox", "allow-scripts"); host.setAttribute("aria-hidden", "true");
      host.style.cssText = "position:fixed;width:1px;height:1px;left:-9px;top:-9px;opacity:0;pointer-events:none;border:0";
      const ready = new Promise<void>((ok) => {
        addEventListener("message", (e) => {
          if (e.source !== host.contentWindow) return; const d = e.data as Res & { req?: number; type?: string };
          if (d.type === "ready") { ok(); return; }
          const f = d.req != null ? pending.get(d.req) : undefined; if (f) { pending.delete(d.req!); f(d); }
        });
      });
      await new Promise<void>((ok) => { host.onload = () => ok(); document.body.appendChild(host); });
      host.contentWindow!.postMessage({ type: "boot", src }, "*"); await ready;
    })().catch((e) => { this.booting = null; throw e; });
    return this.booting;
  }
  /** a file the drawing needs (a font, a 3D model), handed over once — the frame itself can't fetch anything */
  give(key: string, get: () => Promise<Record<string, unknown> | null>): Promise<string> {
    let p = this.have.get(key); if (p) return p;
    p = (async () => { const d = await get(); if (!d) return "not found"; await this.boot(); const req = ++seq; const r = await new Promise<Res & { ok?: number }>((ok) => { pending.set(req, ok); this.frame!.contentWindow!.postMessage({ req, ...d }, "*"); }); return r.err || ""; })().catch((e) => String((e as Error).message || e));
    this.have.set(key, p); void p.then((e) => { if (e) this.have.delete(key); }); return p;
  }
}
const FLAT = new Host(runtimeUrl, bootOf(2000, "")), SOLID = new Host(runtime3dUrl, bootOf(90000, " connect-src blob: data:; img-src blob: data:"));
/** the fonts a drawing asks for ("Cairo 800"): Google's file with only the letters its words use */
async function font(host: Host, spec: string, words: string): Promise<string> {
  const m = /^\s*(.+?)(?:[\s:]+(\d{3}))?\s*$/.exec(spec); if (!m) return ""; const name = m[1].replace(/["'\\;{}]/g, "").slice(0, 60), weight = m[2] || "400", text = [...new Set(words)].sort().join("").slice(0, 600);
  return host.give("font|" + name + weight + text, async () => { const css = await fetch(gfont(`css2?family=${encodeURIComponent(name).replace(/%20/g, "+")}:wght@${weight}&text=${encodeURIComponent(text)}`)).then((r) => (r.ok ? r.text() : "")).catch(() => ""), u = /url\(["']?([^"')]+)/.exec(css)?.[1]; if (!u) return null; const b = await fetch(u).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null); return b && { type: "font", name, weight, buf: b }; });
}
const wordsIn = (code: string, p: Record<string, unknown>) => (code.match(/"[^"\n]*"|'[^'\n]*'|`[^`]*`/g) || []).join("") + Object.values(p).filter((v) => typeof v === "string" && (v as string).length < 200).join("") + "0123456789٠١٢٣٤٥٦٧٨٩ ,.%:";
const PRINT3D = ["Cinzel 600", "Cairo 500", "Cairo 700"];
async function bring(host: Host, tpl: string, code: string, p: Record<string, unknown>): Promise<string> {
  const fonts = (Array.isArray(p.fonts) ? (p.fonts as unknown[]).map(String).slice(0, 8) : []).concat(host === SOLID ? PRINT3D : []), w = wordsIn(code, p) + (host === SOLID ? "صُنعت باليدNOOI" : ""); const jobs = fonts.map((f) => font(host, f, w));
  const errs: string[] = []; if (host === SOLID) { const files: [string, string][] = Object.entries((p.models || {}) as Record<string, string>); if (typeof p.file === "string" && p.file) files.push(["file", p.file]); for (const [n, u] of files) jobs.push(host.give("model|" + u, async () => { const b = await fetch(/^(https?:)?\/\//.test(u) || u.startsWith("blob:") ? u : siteAt(u)).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null); return b && { type: "model", id: u, buf: b }; }).then((e) => { if (e) errs.push(e === "not found" ? `The 3D file "${n}" couldn't be opened` : e); return ""; })); }
  await Promise.all(jobs); return errs[0] || "";
}
async function ask(tpl: string, d: { code: string; p: Record<string, unknown> } & Record<string, unknown>): Promise<Res> {
  const host = is3d(tpl) ? SOLID : FLAT; const why = await bring(host, tpl, d.code, d.p); if (why) return { err: why };
  if (host === SOLID) { const q: Record<string, unknown> = { ...d.p }; for (const [n, u] of Object.entries((d.p.models || {}) as Record<string, string>)) q["model:" + n] = u; if (d.p.file) q["model:file"] = d.p.file; d = { ...d, p: q }; }
  try { await host.boot(); } catch (e) { return { err: "the sandbox did not start: " + String((e as Error).message || e) }; }
  const req = ++seq; return new Promise<Res>((ok) => { pending.set(req, ok); host.frame!.contentWindow!.postMessage({ type: "frame", req, tpl, ...d }, "*"); });
}
const keyOf = (code: string, props: Record<string, unknown>, frame: number, W: number, H: number, audio: number) => [code.length, hash(code), hash(JSON.stringify(props)), frame, W, H, Math.round(audio * 200)].join(":");
function hash(s: string) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
function store(id: string, key: string, r: Res) {
  if (r.bmp) { const old = latest.get(id); latest.set(id, { key, bmp: r.bmp }); if (old && old.bmp !== r.bmp) old.bmp.close(); if (codeErrors.delete(id)) tell(); }
  else if (r.err && codeErrors.get(id) !== r.err) { codeErrors.set(id, r.err); tell(); }
}

/** the newest picture of a code clip for this frame (asks for it when it is not drawn yet; `onCode` listeners hear when it is) */
const wanted = new Map<string, string>(); let rest = 0;
export function codeFrame(c: TextClip, props: Record<string, unknown>, frame: number, fps: number, dur: number, W: number, H: number, audio: number, bars: number[]) {
  const tpl = c.motion!.tpl, solid = is3d(tpl), code = String(props.code || ""), key = keyOf(tpl + code, props, frame, W, H, solid ? 0 : audio), have = latest.get(c.id);
  if (solid && wanted.get(c.id) !== key) {   // the preview rests on this frame: drawn again finely, as the export will have it
    wanted.set(c.id, key); clearTimeout(rest); rest = window.setTimeout(() => { if (wanted.get(c.id) !== key || asked.has(c.id)) return; asked.set(c.id, key + "+"); void ask(tpl, { code, p: props, W, H, frame, fps, dur, audio, bars, q: QUALITY372.rest }).then((r) => { asked.delete(c.id); if (wanted.get(c.id) === key) { store(c.id, key + "+", r); tell(); } else r.bmp?.close(); }); }, 450);
  }
  if (have && (have.key === key || have.key === key + "+")) return have;
  if (solid ? !asked.has(c.id) : asked.get(c.id) !== key) {   // (3D: one frame at a time — the next one asked for is the newest)
    asked.set(c.id, key);
    void ask(tpl, { code, p: props, W, H, frame, fps, dur, audio, bars, q: 1 }).then((r) => { if (asked.get(c.id) === key) asked.delete(c.id); store(c.id, key, r); tell(); });
  }
  return have || null;
}
/** one code clip drawn for the frame at `local` seconds (the export waits for it before that moment is put together) */
export async function codeReady(c: TextClip, p: Project, local: number, W: number, H: number, sound: (t: number) => [number, number[]], q = QUALITY372.export) {
  const tpl = c.motion!.tpl, props = propsOf372(c), frame = Math.floor(Math.max(0, Math.min(c.dur, local)) * p.fps + 1e-6);
  const [audio, bars] = sound(c.start + frame / p.fps), code = String(props.code || ""), key = keyOf(tpl + code, props, frame, W, H, is3d(tpl) ? 0 : audio) + (is3d(tpl) ? "x" + q : "");
  if (latest.get(c.id)?.key === key) return;
  store(c.id, key, await ask(tpl, { code, p: props, W, H, frame, fps: p.fps, dur: c.dur, audio, bars, q }));
}
/** a clip's values with the ones left out filled in (set by motion/render.ts, which knows the templates) */
let propsOf372 = (c: TextClip): Record<string, unknown> => ({ code: "", ...(c.motion!.props as Record<string, unknown>) });
export const setProps372 = (f: typeof propsOf372) => { propsOf372 = f; };
/** the export: every code clip showing at `t` drawn for that exact frame before the moment is put together */
export async function prepareCode(p: Project, t: number, W: number, H: number, sound: (t: number) => [number, number[]], q?: number) {
  for (const L of layersAt(p, t)) { const c = L.clip; if (c.type === "text" && isCode(c.motion?.tpl)) await codeReady(c, p, L.local, W, H, sound, q); }
}
/** run code once (the inspector's Run): resolves to an error message or "" */
export async function tryCode(code: string, props: Record<string, unknown> = {}, tpl = "code"): Promise<string> {
  const r = await ask(tpl, { code, p: { ...props, code }, W: 320, H: 180, frame: 15, fps: 30, dur: 5, audio: 0.4, bars: Array(64).fill(0.4), q: 1 });
  r.bmp?.close(); return r.err || "";
}
/** a still of some code (the gallery's example) */
export async function codePicture(code: string, W: number, H: number, frame = 30, tpl = "code", p: Record<string, unknown> = {}, dur = 5, q = 2): Promise<ImageBitmap | null> {
  const r = await ask(tpl, { code, p: { ...p, code }, W, H, frame, fps: 30, dur, audio: 0.45, bars: Array.from({ length: 64 }, (_, i) => 0.7 - i / 120), q }); return r.bmp || null;
}
