// (v380) The player: the original plays (and is heard); the files of the edits run along with it, silent, only while they are near
// the playhead, and are drawn over it in their own seconds. Two canvases: the original and the result.
import { likeOf, shown, verOf } from "./data";
import type { Edit, Room } from "./data";
import type { Painter, RoomLike } from "./free";
type L = () => void; const srcPath = (u: string) => { try { return new URL(u, location.href).pathname; } catch { return u; } };
// (v381) drawn at the size it is seen on this screen — a sharp picture on a computer, no wasted work on a phone
const sharp381 = (c: HTMLCanvasElement) => { const l = Math.max(c.clientWidth, c.clientHeight) * Math.min(2, window.devicePixelRatio || 1); return l ? Math.max(640, Math.min(1920, Math.ceil(l / 16) * 16)) : 1280; };
export class Stage {
  t = 0; playing = false; muted = false; room: Room | null = null; private main: HTMLVideoElement; private vids = new Map<string, HTMLVideoElement>(); private box: HTMLElement; private ls = new Set<L>(); private raf = 0; private cv: { final?: HTMLCanvasElement; input?: HTMLCanvasElement } = {}; bad = false; private art: Painter | null = null; private like: RoomLike | null = null; private ask = 0; noArt = false;
  constructor() { this.box = document.createElement("div"); this.box.setAttribute("aria-hidden", "true"); this.box.style.cssText = "position:fixed;width:2px;height:2px;overflow:hidden;opacity:.01;pointer-events:none;inset:0 auto auto 0"; document.body.append(this.box); this.main = this.el(); this.main.onended = () => { this.pause(); }; this.main.onerror = () => { if (this.main.src) { this.bad = true; this.tell(); } }; const loop = () => { this.raf = requestAnimationFrame(loop); this.tick(); }; this.raf = requestAnimationFrame(loop); }
  private el() { const v = document.createElement("video"); v.playsInline = true; v.preload = "auto"; v.muted = true; v.onseeked = v.onloadeddata = () => this.draw(); this.box.append(v); return v; }
  on(f: L) { this.ls.add(f); return () => { this.ls.delete(f); }; }
  private tell() { this.ls.forEach((f) => f()); }
  canvas(k: "final" | "input", c: HTMLCanvasElement | null) { if (c) this.cv[k] = c; else delete this.cv[k]; this.draw(); }
  load(r: Room | null) {
    const was = this.room; this.room = r; if (!r) { this.pause(); return; }
    if (!was || was.src.url !== r.src.url || was.id !== r.id) { this.pause(); this.bad = false; this.t = 0; this.main.src = r.src.url; this.main.muted = this.muted; this.main.load(); for (const v of this.vids.values()) v.remove(); this.vids.clear(); }
    this.sync(); void this.plan(r); this.draw(); this.tell();
  }
  /** free edits are drawn by the editor's own engine, brought in the first time one is shown */
  private async plan(r: Room) { const n = ++this.ask, any = shown(r).some((e) => verOf(e)!.free); if (!any) { this.like = null; return; }
    try { const [l, m] = await Promise.all([likeOf(r), import("./free")]); if (n !== this.ask) return; if (!this.art && !this.noArt) this.art = new m.Painter(); this.like = l; this.draw(); } catch (e) { this.noArt = true; console.warn("free edits", e); this.tell(); } }
  /** the picture at the playhead as it is now, for the small samples of the choices */
  async frame(): Promise<ImageBitmap | null> { for (let i = 0; i < 40 && (this.main.readyState < 2 || this.main.seeking); i++) await new Promise((r) => setTimeout(r, 100)); try { return this.main.readyState >= 2 ? await createImageBitmap(this.main, { resizeWidth: 480, resizeHeight: Math.max(2, Math.round((480 * this.main.videoHeight) / this.main.videoWidth)) }) : null; } catch { return null; } }
  private near(): Edit[] { return this.room ? shown(this.room).filter((e) => verOf(e)!.url && this.t >= e.a - 1.5 && this.t < e.b + 0.1) : []; }
  private sync() {
    const need = new Set(this.near().map((e) => verOf(e)!.url!)); for (const [u, v] of this.vids) if (!need.has(u) && this.vids.size > 4) { v.pause(); v.removeAttribute("src"); v.load(); v.remove(); this.vids.delete(u); }
    for (const e of this.near()) { const u = verOf(e)!.url!; let v = this.vids.get(u); if (!v) { v = this.el(); v.src = u; this.vids.set(u, v); v.currentTime = Math.max(0, Math.max(this.t, e.a)); }
      const on = this.t >= e.a - 0.02, want = Math.max(this.t, e.a), off = v.currentTime - want;
      if (this.playing && on) { if (v.paused) { if (Math.abs(off) > 0.05 && !v.seeking) v.currentTime = want; void v.play().catch(() => undefined); } if (Math.abs(off) > 0.2) { if (!v.seeking) v.currentTime = want + 0.04; v.playbackRate = 1; } else v.playbackRate = Math.abs(off) > 0.02 ? (off > 0 ? 0.94 : 1.06) : 1; }
      else { if (!v.paused) v.pause(); if (Math.abs(off) > 0.015 && !v.seeking) v.currentTime = want; } }
    for (const [u, v] of this.vids) if (!need.has(u) && !v.paused) v.pause();
  }
  private tick() { if (!this.playing || !this.room) return; this.t = Math.min(this.room.dur, this.main.currentTime); this.sync(); this.draw(); this.tell(); }
  draw() {
    const r = this.room; if (!r) return; const put = (c: HTMLCanvasElement | undefined, f: (g: CanvasRenderingContext2D, w: number, h: number) => void) => { if (!c) return; const k = Math.min(1, sharp381(c) / Math.max(r.w, r.h)), w = Math.max(2, Math.round(r.w * k)), h = Math.max(2, Math.round(r.h * k)); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } const g = c.getContext("2d"); if (g) f(g, w, h); };
    const has = this.main.readyState >= 2; put(this.cv.input, (g, w, h) => { if (has) g.drawImage(this.main, 0, 0, w, h); });
    put(this.cv.final, (g, w, h) => {
      if (this.like && this.art) { const top = this.like.pieces.some((x) => x.free && this.t >= x.a && this.t < x.b); if (top) { const c = this.art.draw(this.like, this.t, w, h, (u) => { if (srcPath(u) === srcPath(r.src.url)) return this.main; for (const [k, v] of this.vids) if (srcPath(k) === srcPath(u)) return Math.abs(v.currentTime - this.t) > 0.35 ? null : v; return null; }); if (c) { g.drawImage(c, 0, 0, w, h); return; } } }
      if (has) g.drawImage(this.main, 0, 0, w, h); for (const e of shown(r)) { if (this.t < e.a - 0.001 || this.t >= e.b - 0.001) continue; const v = verOf(e)!.url && this.vids.get(verOf(e)!.url!); if (!v || v.readyState < 2) continue; if (Math.abs(v.currentTime - this.t) > 0.35) continue; let a = 1; if (e.o.soft) { const s = Math.min(0.4, (e.b - e.a) / 4); if (e.a > 0.05) a = Math.min(a, (this.t - e.a) / s); if (e.b < r.dur - 0.05) a = Math.min(a, (e.b - this.t) / s); } g.globalAlpha = Math.max(0, Math.min(1, a)); g.drawImage(v, 0, 0, w, h); g.globalAlpha = 1; } });
  }
  seek(t: number) { if (!this.room) return; this.t = Math.max(0, Math.min(this.room.dur - 0.02, t)); this.main.currentTime = this.t; this.sync(); this.draw(); this.tell(); }
  play() { if (!this.room) return; if (this.t >= this.room.dur - 0.08) this.seek(0); this.playing = true; this.main.muted = this.muted; this.main.play().catch(() => { this.main.muted = this.muted = true; return this.main.play(); }).catch(() => { this.playing = false; this.tell(); }); this.tell(); }
  pause() { this.playing = false; this.main.pause(); for (const v of this.vids.values()) v.pause(); this.tell(); }
  mute(m: boolean) { this.muted = m; this.main.muted = m; this.tell(); }
  end() { cancelAnimationFrame(this.raf); this.box.remove(); }
}
export const stage = new Stage();
(window as unknown as { __stage380?: Stage }).__stage380 = stage;
// ---- small pictures along a video (kept while the page is open), one video at a time
const strips = new Map<string, Promise<string[]>>(); let line: Promise<unknown> = Promise.resolve();
export function strip(url: string, a: number, b: number, n: number): Promise<string[]> {
  const k = `${url}|${a}|${b}|${n}`; let p = strips.get(k); if (p) return p;
  p = line.then(() => new Promise<string[]>((ok) => { const v = document.createElement("video"); v.muted = true; v.playsInline = true; v.preload = "auto"; const out: string[] = []; const c = document.createElement("canvas"), g = c.getContext("2d")!; let i = 0; const done = () => { clearTimeout(tm); v.removeAttribute("src"); v.load(); ok(out); }, tm = setTimeout(done, 15000), next = () => { if (i >= n) return done(); v.currentTime = Math.min((v.duration || b) - 0.05, a + ((b - a) * (i + 0.5)) / n); };
    v.onloadeddata = () => { c.height = 72; c.width = Math.max(24, Math.round((72 * v.videoWidth) / v.videoHeight)); next(); }; v.onseeked = () => { try { g.drawImage(v, 0, 0, c.width, c.height); out.push(c.toDataURL("image/jpeg", 0.6)); } catch { /* */ } i++; next(); }; v.onerror = done; v.src = url; }));
  line = p; strips.set(k, p); return p;
}
