// The preview: a clock, a pool of media elements that follow it, the sound through Web Audio (volume, fades, keyframes,
// mute/solo, ducking), and the compositor drawing at the preview's size (a proxy size — smooth on ordinary devices, no GPU needed).
import { feltSlow, liteOf, mend, setLite, slow383 } from "../net383";
import { api } from "../api";
import { at } from "../site";
import { clipEnd, duckGain, duckOf, duration, findClip, gainAt, layersAt, soundsAt, sourceTime, srcLimit } from "@nooi/editor-core";
import { buildFx, fxKey, type FxChain } from "./audiofx";
import type { Asset, Editor, MediaClip, Project } from "@nooi/editor-core";
import { Compositor, parseCube } from "./compositor";
import { drawMoment, type Frame } from "./render";
import { fileOf, urlOf } from "../media/library";

type El = HTMLVideoElement | HTMLAudioElement;
export interface ClockState { t: number; playing: boolean; buffering: boolean; waitPic?: boolean }

export class Player {
  comp: Compositor; clock: ClockState = { t: 0, playing: false, buffering: false };
  private els = new Map<string, { el: El; asset: string; node?: MediaElementAudioSourceNode; gain?: GainNode; url?: string; fid?: number; cbAt?: number; fx?: FxChain; fxk?: string }>();
  private imgs = new Map<string, HTMLImageElement>();
  private luts = new Map<string, { tex: WebGLTexture; size: number } | "loading" | "bad">();
  private actx: AudioContext | null = null; private master: GainNode | null = null;
  private ls = new Set<() => void>(); private raf = 0; private last = 0; private drawnV = -1; private drawnT = -1; private settle = 0;
  private duckSpans: [number, number][] = []; private duckKey = "";
  volume = 1; loop = false; maxW = 1280;
  /** a look at something before it is added (an effect, a look): the project as it would be — drawn only, never saved */
  override: ((p: Project) => Project) | null = null;

  constructor(public editor: Editor, canvas: HTMLCanvasElement) {
    this.comp = new Compositor(canvas); this.comp.preview = true;
    this.resize(); this.tick = this.tick.bind(this); this.raf = requestAnimationFrame(this.tick);
    // (v292) a title's font arrived: draw again even when paused
    if (typeof window !== "undefined") window.addEventListener("nooi-font", () => { this.drawnV = -1; });
  }
  setOverride(f: ((p: Project) => Project) | null) { this.override = f; this.drawnV = -1; }
  onClock(f: () => void) { this.ls.add(f); return () => { this.ls.delete(f); }; }
  private emitClock() { this.ls.forEach((f) => f()); }
  get project(): Project { return this.editor.project; }
  // the drawing size: the project's frame scaled to fit `maxW` (the preview is a smaller copy; the export uses the full size)
  /** (v226) the size the preview is shown at (CSS px): the drawing is made at that size × the screen's density (at most ×2), never above 1280 */
  fitTo(cssW: number, cssH: number) { this.cssW = cssW; this.cssH = cssH; const dpr = Math.min(2, typeof devicePixelRatio === "number" ? devicePixelRatio : 1), m = Math.max(160, Math.min(1280, Math.round(Math.max(cssW, cssH) * dpr * this.quality / 16) * 16)); if (m !== this.maxW) { this.maxW = m; this.resize(); } }
  /** (v278) the preview's quality: 1 full, ½, ¼ — a smaller drawing keeps heavy edits smooth (the export is always full size) */
  quality = 1; private cssW = 640; private cssH = 360;
  setQuality(q: number) { this.quality = Math.max(0.25, Math.min(1, q)); this.fitTo(this.cssW, this.cssH); }
  /** draw again on the next tick (something the picture depends on arrived) */
  redraw() { this.drawnV = -1; }
  resize() { const p = this.project, k = Math.min(1, this.maxW / Math.max(p.width, p.height)); this.comp.resize(Math.round(p.width * k / 2) * 2, Math.round(p.height * k / 2) * 2); this.drawnV = -1; }

  async audio(): Promise<AudioContext | null> {
    if (!this.actx) { try { this.actx = new AudioContext({ latencyHint: "interactive" }); this.master = this.actx.createGain(); this.master.connect(this.actx.destination); } catch { return null; } }
    if (this.actx.state === "suspended") await this.actx.resume().catch(() => undefined);
    for (const e of this.els.values()) if (!e.node && this.master) { try { e.node = this.actx.createMediaElementSource(e.el); e.gain = this.actx.createGain(); e.node.connect(e.gain).connect(this.master); } catch { /* */ } }
    return this.actx;
  }
  async play() { if (this.clock.playing) return; await this.audio(); const d = duration(this.project); if (this.clock.t >= d - 0.02) this.clock.t = 0; this.clock.playing = true; this.last = performance.now(); this.stood = 0; this.lighten(); this.emitClock(); }
  pause() { if (!this.clock.playing) return; this.clock.playing = false; this.clock.buffering = false;   /* (v386) "Loading…" stayed on the picture for ever after a pause */ for (const e of this.els.values()) e.el.pause(); this.editor.playhead = this.clock.t; this.emitClock(); this.drawnT = -1; }
  toggle() { this.clock.playing ? this.pause() : void this.play(); }
  seek(t: number) { this.clock.t = Math.max(0, Math.min(duration(this.project) || 0, t)); this.editor.playhead = this.clock.t; this.settle = performance.now() + 600; this.emitClock(); }
  step(frames: number) { this.pause(); this.seek(this.clock.t + frames / this.project.fps); }

  private tick(now: number) {
    this.raf = requestAnimationFrame(this.tick);
    const p = this.project, d = duration(p);
    if (this.clock.playing) {
      const waiting = this.syncMedia(true);
      const dt = Math.min(0.1, (now - this.last) / 1000); this.last = now;
      this.clock.buffering = waiting;
      if (waiting) { this.stood += dt; if (this.stood > 1.2) { feltSlow(); this.lighten(); } } else this.stood = 0;
      if (!waiting) this.clock.t += dt;
      if (this.clock.t >= d) { if (this.loop && d > 0) this.clock.t = 0; else { this.clock.t = d; this.pause(); } }
      this.emitClock();
    } else this.syncMedia(false);
    const changed = this.editor.version !== this.drawnV || Math.abs(this.clock.t - this.drawnT) > 1e-6;
    // (v386) while the next clip arrives the last picture stays (it went black for seconds on a slow connection)
    if (this.clock.playing && !this.override && this.whole && this.visibleVideos(p, this.clock.t).some((l) => { const a = p.assets[(l.clip as MediaClip).asset], v = this.els.get(l.clip.id)?.el as HTMLVideoElement | undefined; return !!a && a.kind !== "image" && (!v || (v.readyState < 2 && !v.error)); })) { if (!this.clock.waitPic) { this.clock.waitPic = true; this.emitClock(); } return; }
    if (this.clock.playing || changed || now < this.settle || this.override) {
      this.drawnV = this.editor.version; this.drawnT = this.clock.t;
      const shown = this.override ? this.override(p) : p;
      this.comp.fps = shown.fps || 30; this.comp.blurN = 5;
      this.miss = 0;
      try { drawMoment(this.comp, shown, this.clock.t, (c, a, s) => this.frame(c, a, s), (id) => this.lut(id)); } catch (e) { console.warn("draw", e); }
      // (v292) a picture that hasn't arrived yet left the paused preview black with no word: keep drawing until it comes,
      // and say it is loading
      const wp = this.miss > 0; this.whole = !wp; if (wp) this.settle = Math.max(this.settle, now + 250);
      if (wp !== !!this.clock.waitPic) { this.clock.waitPic = wp; this.emitClock(); }
    }
  }
  // keep each media element at the clock; returns true while one is still loading (the clock waits)
  private syncMedia(playing: boolean): boolean {
    const p = this.project, t = this.clock.t; let waiting = false; const active = new Set<string>();
    const ducking = p.ducking.enabled ? this.spans(p) : null;
    for (const L of soundsAt(p, t).concat(this.visibleVideos(p, t))) {
      const c = L.clip as MediaClip; if (active.has(c.id)) continue; active.add(c.id);
      const a = p.assets[c.asset]; if (!a || a.kind === "image") continue;
      const e = this.element(c, a); if (!e) { waiting = playing; continue; }
      const el = e.el, src = sourceTime(c, L.local, srcLimit(p, c));
      const audible = !L.track.muted && soundsAt(p, t).some((x) => x.clip.id === c.id);
      let g = audible ? gainAt(c, Math.max(0, Math.min(c.dur, L.local))) : 0;
      if (ducking) { const amt = duckOf(p, L.track); if (amt > 0) g *= duckGain(ducking, t, amt); }
      // (v278) the clip's sound chain (EQ, voice, compressor, clean-up), rebuilt only when its settings change
      const fk = fxKey(c.afx, c.denoise);
      if (e.node && e.gain && this.actx && (e.fxk || "") !== fk) {
        try { e.node.disconnect(); e.fx?.stop(); e.fx?.output.disconnect(); e.fx = undefined;
          if (fk) { e.fx = buildFx(this.actx, c.afx, !!c.denoise); e.node.connect(e.fx.input); e.fx.output.connect(e.gain); } else e.node.connect(e.gain); } catch { /* */ }
        e.fxk = fk;
      }
      if (e.gain) e.gain.gain.value = Math.max(0, Math.min(4, g * this.volume)); else el.volume = Math.max(0, Math.min(1, g * this.volume));
      if (playing && !c.reverse && c.freeze == null) {
        const rate = Math.max(0.0625, Math.min(16, c.speed));
        if (Math.abs(el.playbackRate - rate) > 1e-3) el.playbackRate = rate;
        if (Math.abs(el.currentTime - src) > 0.25 || el.paused) { if (Math.abs(el.currentTime - src) > 0.05) el.currentTime = src; el.play().catch(() => undefined); }
        if (el.readyState < 3 && !el.ended) waiting = true;
      } else {
        if (!el.paused) el.pause();
        // (v360) a paused frame is asked a little after its own time (a quarter of a frame of the project): a WebM keeps whole
        // milliseconds, so frame 1 of a 24 fps file sits at 0.042 s and a seek to 0.041667 s showed frame 0 (one frame early)
        const at = src + 0.25 / p.fps;
        if (Math.abs(el.currentTime - at) > 0.5 / p.fps && !el.seeking) el.currentTime = at;
      }
    }
    for (const [id, e] of this.els) if (!active.has(id) && !e.el.paused) e.el.pause();
    if (playing) this.ahead(p, t, active);
    return waiting;
  }
  /** (v295) the clips that start in the next 2 s: their element made, loaded and parked on their first frame now, so a fast
   *  montage (eleven 1.3 s clips with transitions) doesn't stop the clock at every cut while the next video loads and seeks —
   *  measured on the live site: 3.6 s of a 13 s montage played in 13 s, each cut waiting for its video */
  private ahead(p: Project, t: number, active: Set<string>) {
    const seen = new Set<string>();
    for (const dt of [0.35, 0.9, 1.5, 2.1]) for (const L of soundsAt(p, t + dt).concat(this.visibleVideos(p, t + dt))) {
      const c = L.clip as MediaClip; if (active.has(c.id) || seen.has(c.id)) continue; seen.add(c.id);
      const a = p.assets[c.asset]; if (!a || a.kind === "image" || c.freeze != null) continue;
      const e = this.element(c, a); if (!e) continue; const el = e.el;
      const src = sourceTime(c, 0, srcLimit(p, c));
      if (!el.paused) el.pause();
      if (el.readyState >= 1 && !el.seeking && Math.abs(el.currentTime - src) > 0.08) { try { el.currentTime = src; } catch { /* */ } }
    }
  }
  private visibleVideos(p: Project, t: number) { return layersAt(p, t, ["video"]).filter((l) => l.clip.type === "media"); }
  /** (v386) on a slow connection the preview plays light copies (≈0.6 Mbit/s, made once on the server): the clips from the
   *  playhead on, the next ones first. Exports always read the originals. A clip changes to its copy only before it is on screen
   *  or while it stands still, and never between two frames of a picture that is moving. */
  private whole = false; private stood = 0; private asked = new Set<string>();
  private lightOf(a: Asset): string | null { return !a.proxy && a.kind === "video" && slow383() ? liteOf(a.src) : null; }
  private lighten() {
    const p = this.project, t = this.clock.t; if (!api.online || !api.me.signedIn || !slow383()) return; const more: string[] = [];
    const next = p.tracks.flatMap((k) => k.clips).filter((c): c is MediaClip => c.type === "media" && c.start + c.dur > t).sort((x, y) => x.start - y.start);
    for (const c of next.slice(0, 40)) { const a = p.assets[c.asset]; if (!a || a.kind !== "video" || a.proxy || this.asked.has(a.src) || !/\/media\/[^/?#]+$/.test(a.src || "")) continue; this.asked.add(a.src); more.push(a.src); }
    if (more.length) void this.copies(more);
  }
  /** asks for all of them (the server makes them one after another, in this order), then looks for the first one not there yet */
  private async copies(l: string[]) {
    const ask = async (src: string) => { try { const j = await api.req<{ url?: string; busy?: boolean }>("/v1/room380/light", { json: { src: "/media/" + src.split("/").pop() } }); if (j.url) { setLite(src, j.url); this.drawnT = -1; return "ok"; } return j.busy ? "busy" : "no"; } catch { return "no"; } };
    let left: string[] = []; for (const u of l) if (await ask(u) === "busy") left.push(u);
    for (let i = 0; i < 90 && left.length; i++) { await new Promise((r) => setTimeout(r, 4000)); const still: string[] = []; for (const u of left) { if (still.length) { still.push(u); continue; } if (await ask(u) === "busy") still.push(u); } left = still; }
  }
  private element(c: MediaClip, a: Asset) {
    let e = this.els.get(c.id);
    if (e && e.asset !== a.id) { e.el.pause(); this.els.delete(c.id); e = undefined; }
    if (e && e.url && (e as { px?: string }).px !== (a.proxy || this.lightOf(a) || (e as { px?: string }).px || "") && (a.proxy || e.el.paused || e.el.readyState < 3)) { const rec = e; const lt0 = this.lightOf(a); (rec as { px?: string }).px = a.proxy || lt0 || ""; const tt = rec.el.currentTime; (lt0 ? Promise.resolve(at(lt0)) : urlOf(a)).then((u) => { if (u && u !== rec.url) { rec.el.src = u; rec.url = u; try { rec.el.currentTime = tt; } catch { /* */ } } }); }
    if (!e) {
      const el = (a.kind === "audio" ? new Audio() : document.createElement("video")) as El;
      el.preload = "auto"; el.crossOrigin = "anonymous"; (el as HTMLVideoElement).playsInline = true; el.muted = false; mend(el);   // (v383) a download that breaks is started again where it was
      e = { el, asset: a.id }; this.els.set(c.id, e); const rec = e;
      // (v226) count the frames the video really shows, so an unchanged frame is not sent to the GPU again on the next draw
      const vv = el as HTMLVideoElement & { requestVideoFrameCallback?: (cb: () => void) => number };
      if (a.kind !== "audio" && typeof vv.requestVideoFrameCallback === "function") { rec.fid = 0; const cb = () => { rec.fid = (rec.fid || 0) + 1; rec.cbAt = performance.now(); this.drawnT = -1; vv.requestVideoFrameCallback!(cb); }; vv.requestVideoFrameCallback(cb); }
      const lt1 = this.lightOf(a); (rec as { px?: string }).px = a.proxy || lt1 || ""; (lt1 ? Promise.resolve(at(lt1)) : urlOf(a)).then((u) => { if (u) { el.src = u; rec.url = u; } });
      if (this.actx && this.master) { try { rec.node = this.actx.createMediaElementSource(el); rec.gain = this.actx.createGain(); rec.node.connect(rec.gain).connect(this.master); } catch { /* the element plays on its own */ } }
      el.addEventListener("seeked", () => { this.settle = performance.now() + 120; this.drawnT = -1; });
      el.addEventListener("loadeddata", () => { this.drawnT = -1; });
    }
    return e.el.src ? e : null;
  }
  private miss = 0;
  private held = new Map<string, { s: number; cv: HTMLCanvasElement }>();
  private frame(c: MediaClip, a: Asset, _s: number): Frame | null {
    // (v317) stop motion: the picture is copied once per step and held until the next one (the element keeps playing for the sound)
    if (c.choppy && c.choppy > 0 && a.kind !== "image") { const h = this.held.get(c.id); if (h && Math.abs(h.s - _s) < 1e-4) return { src: h.cv, w: h.cv.width, h: h.cv.height, key: "v:" + c.id, dynamic: true, fid: Math.round(_s * 1000) };
      const r0 = this.frame0(c, a); if (!r0) return h ? { src: h.cv, w: h.cv.width, h: h.cv.height, key: "v:" + c.id, dynamic: true, fid: Math.round(h.s * 1000) } : null;
      const cv = h?.cv || document.createElement("canvas"); if (cv.width !== r0.w || cv.height !== r0.h) { cv.width = r0.w; cv.height = r0.h; } cv.getContext("2d")!.drawImage(r0.src as CanvasImageSource, 0, 0);
      this.held.set(c.id, { s: _s, cv }); return { src: cv, w: cv.width, h: cv.height, key: "v:" + c.id, dynamic: true, fid: Math.round(_s * 1000) }; }
    const r = this.frame0(c, a); if (!r && !(this.els.get(c.id)?.el as HTMLMediaElement | undefined)?.error && !(a.kind === "image" && this.imgs.get(a.id)?.complete && !this.imgs.get(a.id)?.naturalWidth && this.imgs.get(a.id)?.src)) this.miss++; return r;
  }
  private frame0(c: MediaClip, a: Asset): Frame | null {
    if (a.kind === "image") {
      let im = this.imgs.get(a.id);
      if (!im) { im = new Image(); im.crossOrigin = "anonymous"; this.imgs.set(a.id, im); const I = im; urlOf(a).then((u) => { if (u) { I.onload = () => { this.drawnV = -1; }; I.src = u; } }); }
      return im.complete && im.naturalWidth ? { src: im, w: im.naturalWidth, h: im.naturalHeight, key: "i:" + a.id, dynamic: false } : null;
    }
    const e = this.els.get(c.id); const v = e?.el as HTMLVideoElement | undefined;
    if (!v || v.readyState < 2 || !v.videoWidth) { if (!e) this.element(c, a); return null; }
    return { src: v, w: v.videoWidth, h: v.videoHeight, key: "v:" + c.id, dynamic: true, fid: e!.cbAt && performance.now() - e!.cbAt < 400 ? e!.fid : undefined };   // (only while the browser reports frames)
  }
  private lut(id: string) {
    const L = this.luts.get(id); if (L && L !== "loading" && L !== "bad") return L; if (L) return null;
    const a = this.project.assets[id]; if (!a) return null; this.luts.set(id, "loading");
    fileOf(a).then(async (b) => { try { const { size, data } = parseCube(await b!.text()); this.luts.set(id, { tex: this.comp.makeLut(data, size), size }); this.drawnV = -1; } catch { this.luts.set(id, "bad"); } });
    return null;
  }
  // the voice tracks' speech spans on the timeline (from their waveforms) — the music is lowered under them
  private spans(p: Project): [number, number][] {
    const key = p.ducking.voiceTracks.join() + ":" + this.editor.version; if (key === this.duckKey) return this.duckSpans;
    const out: [number, number][] = [];
    for (const t of p.tracks) {
      if (!p.ducking.voiceTracks.includes(t.id)) continue;
      for (const c of t.clips) {
        if (c.type !== "media") continue; const a = p.assets[c.asset]; if (!a?.waveform || !a.duration) continue;
        const per = a.duration / a.waveform.length; let on = -1;
        for (let i = 0; i <= a.waveform.length; i++) {
          const loud = i < a.waveform.length && a.waveform[i] > 0.08, st = i * per;
          const tl = c.start + (st - c.in) / c.speed;
          if (loud && on < 0) on = tl; if (!loud && on >= 0) { if (tl > c.start && on < clipEnd(c)) out.push([Math.max(c.start, on), Math.min(clipEnd(c), tl)]); on = -1; }
        }
      }
    }
    this.duckKey = key; this.duckSpans = out; return out;
  }
  forgetClip(id: string) { const e = this.els.get(id); if (e) { e.el.pause(); e.el.removeAttribute("src"); this.els.delete(id); } }
  prune() { for (const id of [...this.els.keys()]) if (!findClip(this.project, id)) this.forgetClip(id); }
  dispose() { cancelAnimationFrame(this.raf); for (const id of [...this.els.keys()]) this.forgetClip(id); this.comp.dispose(); this.actx?.close().catch(() => undefined); }
}
