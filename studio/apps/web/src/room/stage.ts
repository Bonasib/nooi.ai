// (v380) The player: the original plays (and is heard); the files of the edits run along with it, silent, only while they are near
// the playhead, and are drawn over it in their own seconds. Two canvases: the original and the result.
import { likeOf, shown, verOf } from "./data";
import type { Edit, Room } from "./data";
import { askLite, feltSlow, liteOf, liteSoon, mend, setLite, slow383 } from "../net383";
import { api } from "../api";
import type { Painter, RoomLike } from "./free";
type L = () => void; const srcPath = (u: string) => { try { return new URL(u, location.href).pathname; } catch { return u; } };
// (v381) drawn at the size it is seen on this screen — a sharp picture on a computer, no wasted work on a phone
const sharp381 = (c: HTMLCanvasElement) => { const l = Math.max(c.clientWidth, c.clientHeight) * Math.min(2, window.devicePixelRatio || 1); return l ? Math.max(640, Math.min(1920, Math.ceil(l / 16) * 16)) : 1280; };
export class Stage {
  t = 0; playing = false; muted = false; room: Room | null = null; private main: HTMLVideoElement; private vids = new Map<string, HTMLVideoElement>(); private box: HTMLElement; private ls = new Set<L>(); private raf = 0; private cv: { final?: HTMLCanvasElement; input?: HTMLCanvasElement } = {}; bad = false; private art: Painter | null = null; private like: RoomLike | null = null; private ask = 0; noArt = false;
  // (v383) `wait`: it is meant to play but the picture stands still (shown as loading, never as playing); `lite`: the light copy is on
  wait = false; lite = false; cant = false; private seen = 0; private seenAt = 0; private pend: number | null = null; private tries = 0; private again = 0;
  constructor() { this.box = document.createElement("div"); this.box.setAttribute("aria-hidden", "true"); this.box.style.cssText = "position:fixed;width:2px;height:2px;overflow:hidden;opacity:.01;pointer-events:none;inset:0 auto auto 0"; document.body.append(this.box); this.main = this.el(); this.main.onended = () => { this.pause(); }; this.main.onerror = () => { if (this.main.getAttribute("src")) this.retry(); }; this.main.addEventListener("loadedmetadata", () => { if (this.pend != null) this.main.currentTime = this.pend; }); this.main.addEventListener("seeked", () => { this.pend = null; }); const loop = () => { this.raf = requestAnimationFrame(loop); this.tick(); }; this.raf = requestAnimationFrame(loop); }
  private el() { const v = document.createElement("video"); v.playsInline = true; v.preload = "auto"; v.muted = true; v.onseeked = v.onloadeddata = () => this.draw(); this.box.append(v); return v; }
  on(f: L) { this.ls.add(f); return () => { this.ls.delete(f); }; }
  private tell() { this.ls.forEach((f) => f()); }
  canvas(k: "final" | "input", c: HTMLCanvasElement | null) { if (c) this.cv[k] = c; else delete this.cv[k]; this.draw(); }
  load(r: Room | null) {
    const was = this.room; this.room = r; if (!r) { this.pause(); return; }
    if (!was || was.src.url !== r.src.url || was.id !== r.id) { this.pause(); this.bad = this.cant = false; this.t = 0; this.tries = 0; this.pend = null; setLite(r.src.url, r.src.lite); this.lite = slow383() && !!liteOf(r.src.url); this.still(r); this.main.src = this.file(r.src.url); this.main.muted = this.muted; this.main.load(); if (slow383() && !this.lite) void this.lighten(); for (const v of this.vids.values()) v.remove(); this.vids.clear(); }
    this.sync(); void this.plan(r); this.draw(); this.tell();
  }
  /** (v386) another video was opened: its own still at once, never the last video's picture while the new one arrives */
  private cover: HTMLImageElement | null = null;
  private still(r: Room) { for (const c of [this.cv.final, this.cv.input]) c?.getContext("2d")?.clearRect(0, 0, c.width, c.height); this.cover = null; if (!r.poster) return; const im = new Image(); im.onload = () => { if (this.cover === im) this.draw(); }; this.cover = im; im.src = r.poster; }
  private file(u: string) { return (this.lite || slow383()) && liteOf(u) || u; }
  /** (v383) the light copy: the example's own, or one made of the customer's video; the player moves to it where it is */
  private async lighten() { const r = this.room; if (!r) return; const u = r.src.url; if (!liteOf(u)) { if (r.example || !api.me.signedIn) return; await askLite(u, () => api.req("/v1/room380/light", { json: { job: r.src.job, src: r.src.src, url: u } })); }
    if (this.room?.src.url !== u || !liteOf(u) || this.lite) return; this.lite = true; this.reopen(); }
  /** (v383) the same moment again from the file (after a broken download, or from the light copy) */
  private reopen() { const r = this.room; if (!r) return; clearTimeout(this.again); this.pend = this.t; this.seenAt = performance.now(); this.main.src = this.file(r.src.url); this.main.load(); this.main.muted = this.muted; if (this.playing) void this.main.play().catch(() => undefined); this.tell(); }
  private retry() { if (this.tries >= 6) { this.bad = true; this.wait = false; this.playing = false; this.tell(); return; } if (this.playing) this.wait = true; const n = this.tries++, code = this.main.error?.code, src = this.main.getAttribute("src");
    // (a file that is there but can't be read by this browser: said at once, not tried for half a minute)
    if (n === 1 && (code === 3 || code === 4) && src) void fetch(src, { headers: { Range: "bytes=0-99" } }).then((q) => { if (q.ok && this.main.getAttribute("src") === src && this.main.readyState < 1) { clearTimeout(this.again); this.tries = 9; this.cant = true; this.bad = true; this.wait = this.playing = false; this.tell(); } }).catch(() => undefined); if (n > 0) { feltSlow(); if (liteOf(this.room?.src.url || "")) this.lite = true; } clearTimeout(this.again); this.again = window.setTimeout(() => this.reopen(), [400, 1200, 3000, 6000, 10000, 15000][n]); this.tell(); }
  /** the "Try again" button */
  redo() { this.bad = this.cant = false; this.tries = 0; this.reopen(); this.play(); }
  /** how much of what comes next is here already (0–1), while it waits */
  get ahead() { const b = this.main.buffered; for (let i = 0; i < b.length; i++) if (b.start(i) <= this.t + 0.1 && b.end(i) >= this.t) return Math.min(1, (b.end(i) - this.t) / Math.min(3, Math.max(0.3, (this.room?.dur || 3) - this.t))); return 0; }
  /** free edits are drawn by the editor's own engine, brought in the first time one is shown */
  private async plan(r: Room) { const n = ++this.ask, any = shown(r).some((e) => verOf(e)!.free); if (!any) { this.like = null; return; }
    try { const [l, m] = await Promise.all([likeOf(r), import("./free")]); if (n !== this.ask) return; if (!this.art && !this.noArt) this.art = new m.Painter(); this.like = l; this.draw(); } catch (e) { this.noArt = true; console.warn("free edits", e); this.tell(); } }
  /** the picture at the playhead as it is now, for the small samples of the choices */
  async frame(): Promise<ImageBitmap | null> { for (let i = 0; i < 40 && (this.main.readyState < 2 || this.main.seeking); i++) await new Promise((r) => setTimeout(r, 100)); try { return this.main.readyState >= 2 ? await createImageBitmap(this.main, { resizeWidth: 480, resizeHeight: Math.max(2, Math.round((480 * this.main.videoHeight) / this.main.videoWidth)) }) : null; } catch { return null; } }
  private near(): Edit[] { return this.room ? shown(this.room).filter((e) => verOf(e)!.url && this.t >= e.a - 1.5 && this.t < e.b + 0.1) : []; }
  private sync() {
    const need = new Set(this.near().map((e) => verOf(e)!.url!)); for (const [u, v] of this.vids) if (!need.has(u) && this.vids.size > 4) { v.pause(); v.removeAttribute("src"); v.load(); v.remove(); this.vids.delete(u); }
    for (const e of this.near()) { const u = verOf(e)!.url!; let v = this.vids.get(u); if (!v) { v = this.el(); mend(v); v.src = this.file(u); this.vids.set(u, v); v.currentTime = Math.max(0, Math.max(this.t, e.a)); }
      const on = this.t >= e.a - 0.02, want = Math.max(this.t, e.a), off = v.currentTime - want;
      if (this.playing && on) { if (v.paused) { if (Math.abs(off) > 0.05 && !v.seeking) v.currentTime = want; void v.play().catch(() => undefined); } if (Math.abs(off) > 0.2) { if (!v.seeking) v.currentTime = want + 0.04; v.playbackRate = 1; } else v.playbackRate = Math.abs(off) > 0.02 ? (off > 0 ? 0.94 : 1.06) : 1; }
      else { if (!v.paused) v.pause(); if (Math.abs(off) > 0.015 && !v.seeking) v.currentTime = want; } }
    for (const [u, v] of this.vids) if (!need.has(u) && !v.paused) v.pause();
  }
  private tick() { if (!this.playing || !this.room) return; const now = performance.now(), m = this.main; if (this.pend == null && m.readyState >= 1) this.t = Math.min(this.room.dur, m.currentTime);
    // (v383) does the picture really move?
    if (this.t !== this.seen) { this.seen = this.t; this.seenAt = now; if (this.wait) this.wait = false; if (this.tries && m.readyState >= 3) this.tries = 0; } else if (now - this.seenAt > 350 && !m.ended) { this.wait = true; const w = now - this.seenAt; if (w > 1500 && !this.lite) { feltSlow(); void this.lighten(); } if (w > 12000 && !m.error) { this.seenAt = now; this.retry(); } else if (m.paused && !m.error && m.readyState >= 3) void m.play().catch(() => undefined); }
    this.sync(); this.draw(); this.tell(); }
  draw() {
    const r = this.room; if (!r) return; const put = (c: HTMLCanvasElement | undefined, f: (g: CanvasRenderingContext2D, w: number, h: number) => void) => { if (!c) return; const k = Math.min(1, sharp381(c) / Math.max(r.w, r.h)), w = Math.max(2, Math.round(r.w * k)), h = Math.max(2, Math.round(r.h * k)); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } const g = c.getContext("2d"); if (g) f(g, w, h); };
    const has = this.main.readyState >= 2, cov = !has && this.t < 0.05 && this.cover?.complete && this.cover.naturalWidth ? this.cover : null; if (has) this.cover = null; const under = (g: CanvasRenderingContext2D, w: number, h: number) => { if (has) g.drawImage(this.main, 0, 0, w, h); else if (cov) { const k = Math.max(w / cov.naturalWidth, h / cov.naturalHeight); g.drawImage(cov, (w - cov.naturalWidth * k) / 2, (h - cov.naturalHeight * k) / 2, cov.naturalWidth * k, cov.naturalHeight * k); } }; put(this.cv.input, under);
    put(this.cv.final, (g, w, h) => {
      if (this.like && this.art) { const top = this.like.pieces.some((x) => x.free && this.t >= x.a && this.t < x.b); if (top) { const c = this.art.draw(this.like, this.t, w, h, (u) => { if (srcPath(u) === srcPath(r.src.url)) return this.main; for (const [k, v] of this.vids) if (srcPath(k) === srcPath(u)) return Math.abs(v.currentTime - this.t) > 0.35 ? null : v; return null; }); if (c) { g.drawImage(c, 0, 0, w, h); return; } } }
      under(g, w, h); for (const e of shown(r)) { if (this.t < e.a - 0.001 || this.t >= e.b - 0.001) continue; const v = verOf(e)!.url && this.vids.get(verOf(e)!.url!); if (!v || v.readyState < 2) continue; if (Math.abs(v.currentTime - this.t) > 0.35) continue; let a = 1; if (e.o.soft) { const s = Math.min(0.4, (e.b - e.a) / 4); if (e.a > 0.05) a = Math.min(a, (this.t - e.a) / s); if (e.b < r.dur - 0.05) a = Math.min(a, (e.b - this.t) / s); } g.globalAlpha = Math.max(0, Math.min(1, a)); g.drawImage(v, 0, 0, w, h); g.globalAlpha = 1; } });
  }
  seek(t: number) { if (!this.room) return; this.t = Math.max(0, Math.min(this.room.dur - 0.02, t)); if (this.main.readyState < 1) this.pend = this.t; else { this.pend = null; this.main.currentTime = this.t; } this.sync(); this.draw(); this.tell(); }
  play() { if (!this.room) return; if (this.t >= this.room.dur - 0.08) this.seek(0); this.playing = true; this.seen = this.t; this.seenAt = performance.now(); if (this.bad || this.main.error) { this.bad = false; this.tries = 0; this.reopen(); } this.main.muted = this.muted; this.main.play().catch(() => { this.main.muted = this.muted = true; return this.main.play(); }).catch((e) => { if ((e as Error)?.name !== "NotAllowedError") return; /* (v383) a download that breaks isn't a refusal: it is tried again */ this.playing = false; this.wait = false; this.tell(); }); this.tell(); }
  pause() { this.playing = false; this.wait = false; this.main.pause(); for (const v of this.vids.values()) v.pause(); this.tell(); }
  mute(m: boolean) { this.muted = m; this.main.muted = m; this.tell(); }
  end() { cancelAnimationFrame(this.raf); this.box.remove(); }
}
export const stage = new Stage();
(window as unknown as { __stage380?: Stage }).__stage380 = stage;
// ---- small pictures along a video (kept while the page is open), one video at a time
const strips = new Map<string, Promise<string[]>>(); let line: Promise<unknown> = Promise.resolve();
export function strip(url0: string, a: number, b: number, n: number): Promise<string[]> {
  const k = `${url0}|${a}|${b}|${n}`; let p = strips.get(k); if (p) return p;
  p = line.then(async () => slow383() && await liteSoon(url0) || url0).then((url) => new Promise<string[]>((ok) => { const v = document.createElement("video"); v.muted = true; v.playsInline = true; v.preload = "auto"; const out: string[] = []; const c = document.createElement("canvas"), g = c.getContext("2d")!; let i = 0; const done = () => { clearTimeout(tm); v.removeAttribute("src"); v.load(); ok(out); }, tm = setTimeout(done, 15000), next = () => { if (i >= n) return done(); v.currentTime = Math.min((v.duration || b) - 0.05, a + ((b - a) * (i + 0.5)) / n); };
    v.onloadeddata = () => { const h = Math.min(v.videoHeight || 72, 72 * Math.min(2, Math.ceil(devicePixelRatio || 1))); c.height = h; c.width = Math.max(24, Math.round((h * v.videoWidth) / v.videoHeight)); g.imageSmoothingQuality = "high"; next(); }; v.onseeked = () => { try { g.drawImage(v, 0, 0, c.width, c.height); out.push(c.toDataURL("image/jpeg", 0.72)); } catch { /* */ } i++; next(); }; v.onerror = done; v.src = url; }));
  line = p; strips.set(k, p); return p;
}
