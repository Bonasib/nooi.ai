// WebGL2 compositor: draws a moment of the timeline into a canvas, layer by layer (bottom to top), on the user's device.
import { homography, invH } from "@nooi/editor-core";
import type { Quad } from "@nooi/editor-core";
import { BLENDS, FS_ACC, FS_COPY, FS_LAYER, FS_LAYER_LIGHT, FX, NFX, TRANS, VS, specialSrc, type Special } from "./shaders";
import { HUE_BANDS, fxUniforms, diffScreen, keyOf, rgbOf, screenOf } from "@nooi/editor-core";
import type { ColorAdjust, ColorMask, Effect, RigDraw, Transform } from "@nooi/editor-core";

export type Src = TexImageSource;
export interface LayerDraw {
  src: Src; w: number; h: number; key: string;     // key: one texture per source (a video, an image, a text canvas)
  transform: Transform; x: number; y: number; scale: number; rotation: number; opacity: number;
  blend: string; color?: ColorAdjust | null; effects?: Effect[]; lut?: { tex: WebGLTexture; size: number; amount: number } | null;
  trans?: { type: string; k: number; role: "a" | "b" } | null; fit?: "contain" | "cover" | "frame";
  dynamic?: boolean;                              // re-upload every frame (video)
  fid?: number;                                   // (v226) the frame it shows: the same frame is not uploaded again
  stacked?: boolean;                              // (v234) a cut-out: the picture on the top half, its mask below (h is the whole frame)
  // (v277) a texture this compositor made (no upload; GL rows run bottom → top; colours premultiplied), a track matte,
  // a colour mask and a 360° camera (radians)
  tex?: WebGLTexture; flipY?: boolean; premul?: boolean;
  matte?: { tex: WebGLTexture; mode: "alpha" | "luma"; invert: boolean; feather?: number } | null;
  flow?: { key: string; map: () => Uint8Array; n: number; amount: number; phase: number; hw: number } | null;   // (v393) the motion brush
  cmask?: ColorMask | null; pano?: { yaw: number; pitch: number; roll: number; fov: number } | null;
  pin?: [number, number][] | null;   // (v360) four corners (frame fractions, y down: TL TR BR BL) the layer's frame is warped onto in perspective
  aview?: boolean;                  // (v360) the alpha view: drawn white
  rig?: RigDraw | null;                           // (v355) studio lights
}

function compile(gl: WebGL2RenderingContext, vs: string, fs: string): WebGLProgram {
  const mk = (t: number, s: string) => { const sh = gl.createShader(t)!; gl.shaderSource(sh, s); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error("shader: " + gl.getShaderInfoLog(sh)); return sh; };
  const p = gl.createProgram()!; gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs)); gl.bindAttribLocation(p, 0, "aPos"); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error("program: " + gl.getProgramInfoLog(p)); return p;
}

const UNIFORMS = ["uAView", "uSrc", "uDst", "uLut", "uFrame", "uSrcSize", "uInv", "uCrop", "uOpacity", "uBlend", "uTime", "uC1", "uC2", "uHsl", "uLutAmt", "uLutSize", "uFxV", "uFxQ", "uFxQ2", "uFlow", "uFlowK", "uMatteF", "uCurve", "uCurveOn", "uFx278", "uWheelOn", "uLift", "uGamma", "uGain", "uBox", "uTr", "uTrK", "uTrRole", "uSrcFlipY", "uKey", "uKeyP", "uKeyQ", "uStack", "uTexH", "uPremul", "uMatte", "uMatteM", "uCm", "uCm2", "uCm3", "uPano", "uLn", "uAmb", "uHaze", "uLa", "uLb", "uLc"];
function uniformsOf(gl: WebGL2RenderingContext, p: WebGLProgram) { const u: Record<string, WebGLUniformLocation | null> = {}; for (const n of UNIFORMS) u[n] = gl.getUniformLocation(p, n); return u; }

export class Compositor {
  gl: WebGL2RenderingContext; canvas: HTMLCanvasElement | OffscreenCanvas; W = 2; H = 2;
  private layer: WebGLProgram; private light: WebGLProgram | null = null; private copy: WebGLProgram; private vao: WebGLVertexArrayObject;
  private fbo: { fb: WebGLFramebuffer; tex: WebGLTexture }[] = []; private cur = 0;
  private texs = new Map<string, { tex: WebGLTexture; w: number; h: number; stamp: number; fid?: number }>();
  private U: Record<string, WebGLUniformLocation | null> = {}; private UF: Record<string, WebGLUniformLocation | null> = {}; private UL: Record<string, WebGLUniformLocation | null> = {};
  private emptyLut: WebGLTexture; time = 0; lost = false;
  // (v277) layers drawn alone (motion blur, track matte): a scratch target, a sum, a matte, and a clear picture to draw onto
  private acc: WebGLProgram; private scr: { fb: WebGLFramebuffer; tex: WebGLTexture }[] = []; private clear1: WebGLTexture;
  fps = 30; blurN = 6;
  /** a shader of its own for each kind of layer (specialSrc) — for software rendering, where it is many times faster */
  special = false; private made = new Map<string, { p: WebGLProgram; u: Record<string, WebGLUniformLocation | null> } | null>();
  private own(L: LayerDraw) {
    const c = L.color, k = L.effects ? keyOf({ effects: L.effects }) : null;
    const s: Special = { fx: [...new Set((L.effects || []).filter((e) => e.enabled && +(e.params.amount ?? 0.5) > 0).map((e) => FX.indexOf(e.type)).filter((i) => i >= 0 && i < NFX))].sort((a, b) => a - b),
      tr: L.trans ? Math.max(0, TRANS.indexOf(L.trans.type)) : 0, role: L.trans ? (L.trans.role === "a" ? 0 : 1) : -1, blend: Math.max(0, BLENDS.indexOf(L.blend)), curves: !!c?.curves, wheels: !!c?.wheels, grade: !!c && [c.exposure, c.contrast, c.saturation, c.temperature, c.tint, c.highlights, c.shadows, c.vibrance].some((v) => !!v), hsl: !!c && HUE_BANDS.some((b) => c.hsl[b]?.some((v) => v !== 0)), lut: !!L.lut,
      key: !!k, stack: !!L.stacked, premul: !!L.premul, flipY: !!L.flipY, matte: L.matte ? (L.matte.mode === "luma" ? 2 : 1) : 0, matteInv: !!L.matte?.invert, flow: !!L.flow, cm: !!L.cmask?.on, pano: !!L.pano, lights: L.rig ? Array.from({ length: L.rig.n }, (_, i) => Math.round(L.rig!.C[i * 4])) : [], aview: !!L.aview };
    const id = JSON.stringify(s); let m = this.made.get(id);
    if (m === undefined) { try { const p = compile(this.gl, VS, specialSrc(s)); m = { p, u: uniformsOf(this.gl, p) }; } catch (e) { console.warn(e); m = null; } this.made.set(id, m); }
    return m;
  }
  preview = false;   // (v325) the editor's own preview (a key's "show the matte" is drawn only here, never exported)

  constructor(canvas: HTMLCanvasElement | OffscreenCanvas) {
    this.canvas = canvas;
    const gl = canvas.getContext("webgl2", { premultipliedAlpha: false, preserveDrawingBuffer: true, alpha: false, antialias: false }) as WebGL2RenderingContext | null;
    if (!gl) throw new Error("WebGL2 is not available on this device.");
    this.gl = gl;
    this.layer = compile(gl, VS, FS_LAYER); try { this.light = compile(gl, VS, FS_LAYER_LIGHT); } catch { this.light = null; } this.copy = compile(gl, VS, FS_COPY); this.acc = compile(gl, VS, FS_ACC);
    this.vao = gl.createVertexArray()!; gl.bindVertexArray(this.vao);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.UF = uniformsOf(gl, this.layer); if (this.light) this.UL = uniformsOf(gl, this.light);
    this.U = this.UF;
    this.emptyLut = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_3D, this.emptyLut); gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, 2, 2, 2, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(32));
    this.clear1 = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, this.clear1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); this.params();
    if ("addEventListener" in canvas) (canvas as HTMLCanvasElement).addEventListener("webglcontextlost", (e) => { e.preventDefault(); this.lost = true; });
  }
  resize(W: number, H: number) {
    W = Math.max(2, Math.round(W)); H = Math.max(2, Math.round(H)); if (W === this.W && H === this.H && this.fbo.length) return;
    this.W = W; this.H = H; this.canvas.width = W; this.canvas.height = H; const gl = this.gl;
    for (const f of [...this.fbo, ...this.scr]) { gl.deleteFramebuffer(f.fb); gl.deleteTexture(f.tex); } this.scr = [];
    this.fbo = [0, 1].map(() => { const tex = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); this.params(); const fb = gl.createFramebuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); return { fb, tex }; });
  }
  private params(filter = this.gl.LINEAR) { const gl = this.gl; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); }
  begin(bg = "#000000") {
    const gl = this.gl; const c = parseInt(bg.slice(1), 16) || 0;
    for (const f of this.fbo) { gl.bindFramebuffer(gl.FRAMEBUFFER, f.fb); gl.viewport(0, 0, this.W, this.H); gl.clearColor(((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255, 1); gl.clear(gl.COLOR_BUFFER_BIT); }
    this.cur = 0;
    // (v278) big projects: pictures not drawn for a while go back to the system (at most 64 kept on the GPU)
    if (this.texs.size > 64) { const old = [...this.texs.entries()].sort((a, b) => ((a[1] as { used?: number }).used || 0) - ((b[1] as { used?: number }).used || 0)); for (const [k] of old.slice(0, this.texs.size - 48)) this.forget(k); }
  }
  private useN = 0;
  texture(key: string, src: Src, w: number, h: number, dynamic: boolean, fid?: number): WebGLTexture {
    const gl = this.gl; let t = this.texs.get(key);
    if (!t) { t = { tex: gl.createTexture()!, w: 0, h: 0, stamp: -1 }; this.texs.set(key, t); }
    (t as { used?: number }).used = ++this.useN;
    gl.bindTexture(gl.TEXTURE_2D, t.tex);
    const same = dynamic && fid != null && t.fid === fid && t.w === w && t.h === h && t.stamp >= 0;
    if (!same && (dynamic || t.w !== w || t.h !== h || t.stamp < 0)) { t.fid = fid;
      try { gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); } catch { /* a frame not ready yet */ }
      this.params(); t.w = w; t.h = h; t.stamp = 1;
    }
    return t.tex;
  }
  /** (v278) the picture drawn so far (an adjustment layer reads it) */
  current(): WebGLTexture { if (!this.fbo.length) this.resize(this.W, this.H); return this.fbo[this.cur].tex; }
  forget(key: string) { const t = this.texs.get(key); if (t) { this.gl.deleteTexture(t.tex); this.texs.delete(key); } }
  forgetAll(prefix: string) { for (const k of [...this.texs.keys()]) if (k.startsWith(prefix)) this.forget(k); }
  draw(L: LayerDraw) {
    if (!this.fbo.length) this.resize(this.W, this.H);
    const from = this.fbo[this.cur], to = this.fbo[1 - this.cur];
    this.drawTo(L, to.fb, from.tex); this.cur = 1 - this.cur;
  }
  /** a scratch picture the size of the frame (0 drawn alone, 1 the sum, 2 the matte) */
  private scratch(i: number) {
    const gl = this.gl; while (this.scr.length <= i) { const tex = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, this.W, this.H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); this.params(); const fb = gl.createFramebuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); this.scr.push({ fb, tex }); }
    return this.scr[i];
  }
  private clearTo(fb: WebGLFramebuffer) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, this.W, this.H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
  /** (v277) a layer drawn alone on a clear picture (premultiplied) — the matte of the layer under it */
  alone(L: LayerDraw, slot = 2): WebGLTexture { if (!this.fbo.length) this.resize(this.W, this.H); const s = this.scratch(slot); this.clearTo(s.fb); this.drawTo({ ...L, matte: null }, s.fb, this.clear1); return s.tex; }
  /** (v277) motion blur: the same layer at several moments of the shutter, averaged, then laid on the picture once */
  blurred(samples: LayerDraw[], final: Omit<LayerDraw, "src" | "w" | "h" | "key" | "transform" | "x" | "y" | "scale" | "rotation">) {
    if (!this.fbo.length) this.resize(this.W, this.H);
    const gl = this.gl, one = this.scratch(0), sum = this.scratch(1); this.clearTo(sum.fb);
    for (const L of samples) {
      this.clearTo(one.fb); this.drawTo({ ...L, opacity: 1, blend: "normal", matte: null }, one.fb, this.clear1);
      gl.bindFramebuffer(gl.FRAMEBUFFER, sum.fb); gl.viewport(0, 0, this.W, this.H); gl.useProgram(this.acc); gl.bindVertexArray(this.vao);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, one.tex); gl.uniform1i(gl.getUniformLocation(this.acc, "uTex"), 0); gl.uniform1f(gl.getUniformLocation(this.acc, "uW"), 1 / samples.length);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.disable(gl.BLEND);
    }
    const id: Transform = { x: 0, y: 0, scale: 1, rotation: 0, flipH: false, flipV: false, crop: [0, 0, 0, 0] };
    this.draw({ ...final, src: null as unknown as Src, w: this.W, h: this.H, key: "", tex: sum.tex, flipY: true, premul: true, transform: id, x: 0, y: 0, scale: 1, rotation: 0, fit: "frame", color: null, effects: [], lut: null, trans: null, cmask: null, pano: null, stacked: false });
  }
  private flows = new Map<string, WebGLTexture>();
  private flowTex(f: NonNullable<LayerDraw["flow"]>): WebGLTexture {
    let t = this.flows.get(f.key); if (t) return t; const gl = this.gl; if (this.flows.size > 12) { for (const x of this.flows.values()) gl.deleteTexture(x); this.flows.clear(); }
    t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, f.n, f.n, 0, gl.RGBA, gl.UNSIGNED_BYTE, f.map()); this.params(); this.flows.set(f.key, t); return t;
  }
  /** (v393) a layer whose effects are applied one after another: the first pass places it, each next one reads the picture before it */
  passes(L: LayerDraw, list: Effect[][]) {
    if (list.length < 2) { this.draw(L); return; } if (!this.fbo.length) this.resize(this.W, this.H);
    const id: Transform = { x: 0, y: 0, scale: 1, rotation: 0, flipH: false, flipV: false, crop: [0, 0, 0, 0] };
    let tex = this.alone({ ...L, effects: list[0], opacity: 1, blend: "normal", trans: null }, 3);
    const next = (effects: Effect[]): LayerDraw => ({ src: null as unknown as Src, w: this.W, h: this.H, key: "", tex, flipY: true, premul: true, transform: id, x: 0, y: 0, scale: 1, rotation: 0, fit: "frame", opacity: 1, blend: "normal", effects });
    for (let i = 1; i < list.length - 1; i++) tex = this.alone(next(list[i]), i % 2 ? 4 : 3);
    this.draw({ ...next(list[list.length - 1]), opacity: L.opacity, blend: L.blend, trans: L.trans, matte: L.matte, aview: L.aview });
  }
  private drawTo(L: LayerDraw, toFb: WebGLFramebuffer, dstTex: WebGLTexture) {
    const gl = this.gl;
    const tex = L.tex || this.texture(L.key, L.src, L.w, L.h, !!L.dynamic, L.fid);
    const from = { tex: dstTex }, to = { fb: toFb };
    // (v278) the light shader unless the layer uses a new effect, a new transition, curves or wheels
    let full = !this.light || !!L.color?.curves || !!L.color?.wheels || (!!L.trans && TRANS.indexOf(L.trans.type) >= 34);
    if (!full) for (const e of L.effects || []) if (e.enabled && FX.indexOf(e.type) >= 24) { full = true; break; }
    const own = this.special ? this.own(L) : null; this.U = own ? own.u : full ? this.UF : this.UL;
    gl.bindFramebuffer(gl.FRAMEBUFFER, to.fb); gl.viewport(0, 0, this.W, this.H); gl.useProgram(own ? own.p : full ? this.layer : this.light!); gl.bindVertexArray(this.vao);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(this.U.uSrc, 0);
    // (v293) a layer that blurs reads a smaller mip level of its picture (a smooth blur of any size for a few taps)
    const soft = (L.effects || []).some((e) => e.enabled && (e.type === "blur" || e.type === "blurBox" || e.type === "tiltShift")) || L.trans?.type === "blur" || L.trans?.type === "dreamyT" || L.trans?.type === "focusPull";
    if (soft) { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); }
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, from.tex); gl.uniform1i(this.U.uDst, 1);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_3D, L.lut ? L.lut.tex : this.emptyLut); gl.uniform1i(this.U.uLut, 2);
    gl.uniform2f(this.U.uFrame, this.W, this.H);
    const fh = L.stacked ? L.h / 2 : L.h, cw = L.w * (1 - L.transform.crop[0] - L.transform.crop[2]), ch = fh * (1 - L.transform.crop[1] - L.transform.crop[3]);
    gl.uniform2f(this.U.uSrcSize, Math.max(1, cw), Math.max(1, ch));
    gl.uniformMatrix3fv(this.U.uInv, false, L.pin && L.pin.length === 4 ? pinned(this.W, this.H, inverse(this.W, this.H, cw, ch, L), L.pin) : inverse(this.W, this.H, cw, ch, L));
    gl.uniform1f(this.U.uAView, L.aview ? 1 : 0);
    gl.uniform4fv(this.U.uCrop, L.transform.crop); gl.uniform1f(this.U.uOpacity, Math.max(0, Math.min(1, L.opacity)));
    gl.uniform1i(this.U.uBlend, Math.max(0, BLENDS.indexOf(L.blend))); gl.uniform1f(this.U.uTime, this.time);
    const c = L.color;
    gl.uniform4f(this.U.uC1, c?.exposure || 0, c?.contrast || 0, c?.saturation || 0, c?.temperature || 0);
    gl.uniform4f(this.U.uC2, c?.tint || 0, c?.highlights || 0, c?.shadows || 0, c?.vibrance || 0);
    const hsl = new Float32Array(24); if (c) HUE_BANDS.forEach((b, i) => { const v = c.hsl[b] || [0, 0, 0]; hsl.set(v, i * 3); }); gl.uniform3fv(this.U.uHsl, hsl);
    gl.uniform1f(this.U.uLutAmt, L.lut ? L.lut.amount : 0); gl.uniform1f(this.U.uLutSize, L.lut ? L.lut.size : 2);
    const fx = new Float32Array(NFX); let box = [0.35, 0.35, 0.3, 0.3];
    for (const e of L.effects || []) { const i = FX.indexOf(e.type); if (i >= 0 && i < NFX && e.enabled && +(e.params.amount ?? 0.5) > 0) { fx[i] = Math.max(0.001, +(e.params.amount ?? 0.5));   /* (v294) a keyframed 0 is off */ if (i === 22 || i === 23) box = [+(e.params.x ?? 0.35), +(e.params.y ?? 0.35), +(e.params.w ?? 0.3), +(e.params.h ?? 0.3)]; } }
    gl.uniform4fv(this.U.uFxV, fx); let n78 = 0; for (let i = 24; i < NFX; i++) if (fx[i] > 0) { n78 = 1; break; } gl.uniform1i(this.U.uFx278, n78); gl.uniform4f(this.U.uBox, box[0], box[1], box[2], box[3]);
    const fq = fxUniforms(L.effects || []); gl.uniform4fv(this.U.uFxQ, fq.q); gl.uniform4fv(this.U.uFxQ2, fq.q2);
    gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, L.flow ? this.flowTex(L.flow) : this.clear1); gl.uniform1i(this.U.uFlow, 4); gl.uniform4f(this.U.uFlowK, L.flow ? L.flow.amount : 0, L.flow?.phase || 0, L.flow?.hw || 1, 0);
    // (v278) curves and colour wheels
    const cu = c?.curves, wh = c?.wheels; const cv = new Float32Array(20);
    (["l", "r", "g", "b"] as const).forEach((k, j) => { const pts = cu?.[k]; for (let i = 0; i < 5; i++) cv[j * 5 + i] = pts && pts.length === 5 ? +pts[i] : i / 4; });
    gl.uniform1fv(this.U.uCurve, cv); gl.uniform1i(this.U.uCurveOn, cu ? 1 : 0);
    const w3 = (v?: [number, number, number]) => v || [0, 0, 0];
    gl.uniform1i(this.U.uWheelOn, wh ? 1 : 0); gl.uniform3fv(this.U.uLift, w3(wh?.lift)); gl.uniform3fv(this.U.uGamma, w3(wh?.gamma)); gl.uniform3fv(this.U.uGain, w3(wh?.gain));
    gl.uniform1i(this.U.uTr, L.trans ? Math.max(0, TRANS.indexOf(L.trans.type)) : 0); gl.uniform1f(this.U.uTrK, L.trans ? L.trans.k : 0); gl.uniform1i(this.U.uTrRole, L.trans ? (L.trans.role === "a" ? 0 : 1) : -1);
    gl.uniform1i(this.U.uSrcFlipY, L.flipY ? 1 : 0); gl.uniform1i(this.U.uPremul, L.premul ? 1 : 0);
    const k = L.effects ? keyOf({ effects: L.effects }) : null; const kc = k ? rgbOf(k.color) : [0, 0, 0];
    const ds = k ? diffScreen(k) : 0;   // (v325) the colour-difference keyer for green / blue screens; the matte shown only in the preview
    gl.uniform4f(this.U.uKey, kc[0], kc[1], kc[2], k ? (k.show && this.preview ? 2 : 1) : 0); gl.uniform4f(this.U.uKeyP, k?.sim || 0, k?.soft || 0, k?.spill || 0, k ? (ds ? ds + 2 : screenOf(k.color)) : 0);
    gl.uniform4f(this.U.uKeyQ, k?.choke || 0, k?.edge || 0, k?.clipB || 0, k?.clipW ?? 1);
    gl.uniform1i(this.U.uStack, L.stacked ? 1 : 0); gl.uniform1f(this.U.uTexH, L.h);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, L.matte ? L.matte.tex : this.clear1); gl.uniform1i(this.U.uMatte, 3);
    gl.uniform1f(this.U.uMatteF, L.matte?.feather ? L.matte.feather * 0.12 : 0); gl.uniform2f(this.U.uMatteM, L.matte ? (L.matte.mode === "luma" ? 2 : 1) : 0, L.matte?.invert ? 1 : 0);
    const m = L.cmask && L.cmask.on ? L.cmask : null;
    gl.uniform4f(this.U.uCm, m ? m.hue : 0, m ? m.range : 0, m ? m.soft : 0, m ? 1 : 0);
    gl.uniform4f(this.U.uCm2, m ? m.hueShift : 0, m ? m.sat : 0, m ? m.exposure : 0, m?.invert ? 1 : 0);
    gl.uniform4f(this.U.uCm3, m?.show ? 1 : 0, m ? m.minSat : 0, 0, 0);
    const pn = L.pano; gl.uniform4f(this.U.uPano, pn ? pn.yaw : 0, pn ? pn.pitch : 0, pn ? pn.roll : 0, pn ? pn.fov : 0);
    const rg = L.rig; gl.uniform1i(this.U.uLn, rg ? rg.n : 0); gl.uniform1f(this.U.uAmb, rg ? rg.amb : 1); gl.uniform1f(this.U.uHaze, rg ? rg.haze : 0);
    if (rg) { gl.uniform4fv(this.U.uLa, rg.A); gl.uniform4fv(this.U.uLb, rg.B); gl.uniform4fv(this.U.uLc, rg.C); }
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (soft && L.tex) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, L.tex); this.params(); }   // (v393) a picture of ours is drawn over later: its small copies would be the old ones
  }
  /** show the result on the canvas */
  present() {
    if (this.special) return;   // (nobody looks at the canvas: the frame is read from the last picture)
    const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.W, this.H); gl.useProgram(this.copy); gl.bindVertexArray(this.vao);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.fbo[this.cur].tex); gl.uniform1i(gl.getUniformLocation(this.copy, "uTex"), 0); gl.uniform1i(gl.getUniformLocation(this.copy, "uFlipY"), 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  readPixels(into?: Uint8Array): Uint8Array { const gl = this.gl; const out = into || new Uint8Array(this.W * this.H * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo[this.cur].fb); gl.readPixels(0, 0, this.W, this.H, gl.RGBA, gl.UNSIGNED_BYTE, out); return out; }
  makeLut(data: Float32Array, size: number): WebGLTexture {
    const gl = this.gl; const t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_3D, t);
    const b = new Uint8Array(size * size * size * 4); for (let i = 0, j = 0; i < data.length; i += 3, j += 4) { b[j] = Math.round(Math.max(0, Math.min(1, data[i])) * 255); b[j + 1] = Math.round(Math.max(0, Math.min(1, data[i + 1])) * 255); b[j + 2] = Math.round(Math.max(0, Math.min(1, data[i + 2])) * 255); b[j + 3] = 255; }
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, size, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, b);
    for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, p, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); return t;
  }
  dispose() { for (const k of [...this.texs.keys()]) this.forget(k); for (const f of [...this.fbo, ...this.scr]) { this.gl.deleteFramebuffer(f.fb); this.gl.deleteTexture(f.tex); } this.fbo = []; }
}

// output pixel (centred) → source pixel (centred, after crop): the inverse of fit · scale · rotate · flip · move
/** (v360) the layer's own inverse followed by a corner pin: output px → (undo the pin) → the frame before the pin → (undo the
 *  layer's place) → source px. The pin maps the whole frame onto the four corners in perspective */
function pinned(W: number, H: number, inv: Float32Array, q: [number, number][]): Float32Array {
  const fr: Quad = [[-W / 2, H / 2], [W / 2, H / 2], [W / 2, -H / 2], [-W / 2, -H / 2]], to = q.map(([x, y]) => [(x - 0.5) * W, (0.5 - y) * H]) as Quad;
  const P = invH(homography(fr, to));   // output → before the pin (row-major)
  const M = [inv[0], inv[3], inv[6], inv[1], inv[4], inv[7], inv[2], inv[5], inv[8]];   // column-major → row-major
  const R = [0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => M[r * 3] * P[c] + M[r * 3 + 1] * P[3 + c] + M[r * 3 + 2] * P[6 + c]));
  return new Float32Array([R[0], R[3], R[6], R[1], R[4], R[7], R[2], R[5], R[8]]);
}
function inverse(W: number, H: number, sw: number, sh: number, L: LayerDraw): Float32Array {
  const base = L.fit === "frame" ? W / sw : L.fit === "cover" ? Math.max(W / sw, H / sh) : Math.min(W / sw, H / sh);
  const s = base * L.scale, a = (L.rotation * Math.PI) / 180, fx = L.transform.flipH ? -1 : 1, fy = L.transform.flipV ? -1 : 1;
  const tx = L.x * W, ty = -L.y * H;   // y up in GL, the model uses y down
  // forward: out = T · R(−a) · S · F · src (a positive angle turns clockwise on screen) → src = F · S⁻¹ · R(a) · (out − T)
  const c = Math.cos(a), n = Math.sin(a);
  // rows of the 3×3 (column-major for GL)
  const m00 = (c / s) * fx, m01 = (-n / s) * fx, m10 = (n / s) * fy, m11 = (c / s) * fy;
  const ox = -(m00 * tx + m01 * ty), oy = -(m10 * tx + m11 * ty);
  return new Float32Array([m00, m10, 0, m01, m11, 0, ox, oy, 1]);
}

// a .cube file → its table (size³ rgb, red fastest)
export function parseCube(text: string): { size: number; data: Float32Array } {
  let size = 0; const vals: number[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const l = raw.trim(); if (!l || l.startsWith("#")) continue;
    if (/^LUT_3D_SIZE/i.test(l)) { size = parseInt(l.split(/\s+/)[1], 10); continue; }
    if (/^(TITLE|DOMAIN_MIN|DOMAIN_MAX|LUT_1D_SIZE)/i.test(l)) continue;
    const p = l.split(/\s+/).map(Number); if (p.length === 3 && p.every((x) => isFinite(x))) vals.push(...p);
  }
  if (!size || vals.length !== size * size * size * 3) throw new Error("That isn't a 3D .cube LUT.");
  return { size, data: new Float32Array(vals) };
}
