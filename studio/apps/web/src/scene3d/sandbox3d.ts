// (v372) Product shots in 3D run here: a worker inside a sealed frame (its own empty origin, no network — only the files the
// editor hands it). The code builds its scene once and returns the function that says how each moment is shot; the studio
// (engine.ts) draws it. Ready shots (shots.ts) are the same kind of code with fields.
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { Motion as M } from "@nooi/editor-core";
import { ENVS, Studio, type EnvSpec, type Shot } from "./engine";
import * as Kit from "./kit";
import { watch, type WatchOpt } from "./watch";
import { SHOTS } from "./shots";

type Req = { type?: string; req: number; code: string; tpl: string; p: Record<string, unknown>; W: number; H: number; frame: number; fps: number; dur: number; audio: number; bars: number[]; q: number };
const post = (o: unknown, t: Transferable[] = []) => (self as unknown as Worker).postMessage(o, t), g = self as unknown as Record<string, unknown>;
const addFont = (() => { const F = FontFace, S = (self as unknown as { fonts: FontFaceSet }).fonts; return async (n: string, w: string, b: ArrayBuffer) => { const f = new F(n, b, { weight: w }); await f.load(); S.add(f); }; })();
for (const k of ["XMLHttpRequest", "WebSocket", "EventSource", "importScripts", "indexedDB", "caches", "Worker", "SharedWorker", "WebTransport", "BroadcastChannel"]) { try { Object.defineProperty(g, k, { value: undefined, writable: false, configurable: false }); } catch { /* */ } }
let S: Studio | null = null; const models = new Map<string, T.Group>();
type Update = (m: Record<string, unknown>) => Shot | void;
interface Entry { scene: T.Scene; camera: T.PerspectiveCamera; radius: number; env: EnvSpec; up: Update }
const made = new Map<string, Entry>();
const free = (e: Entry) => e.scene.traverse((o) => { const m = o as T.Mesh; if (m.isMesh) { m.geometry.dispose(); for (const x of [m.material].flat()) { (x as T.MeshStandardMaterial).map?.dispose(); x.dispose(); } } });

function build(code: string, p: Record<string, unknown>, W: number, H: number): Entry {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(30, W / H, 0.05, 300), e: Entry = { scene, camera, radius: 3, env: ENVS.studio, up: () => ({}) }; S!.camera = camera; const V = (v: number[] | T.Vector3 | T.Object3D) => (Array.isArray(v) ? new T.Vector3(v[0], v[1], v[2]) : (v as T.Object3D).isObject3D ? (v as T.Object3D).getWorldPosition(new T.Vector3()) : (v as T.Vector3).clone());
  const K = {
    ...Kit, scene, camera, THREE: T, p, ENVS,
    add: (...o: T.Object3D[]) => { scene.add(...o); return o[0]; },
    watch: (o: WatchOpt = {}) => { const w = watch(o); scene.add(w.group); return w; },
    /** the light: studio, bright, dark, warm — or your own {sky, ground, cards: [{az, el, w, h, power, color, soft}]} */
    env: (x: string | EnvSpec) => { e.env = typeof x === "string" ? ENVS[x] || ENVS.studio : x; },
    /** how big the subject is (metres don't matter): shadows and contact shading follow it */
    size: (r: number) => { e.radius = r; },
    /** the camera: where it stands, what it looks at, its lens in millimetres (24 wide … 85 portrait … 135 long), roll in degrees */
    cam: (at: number[] | T.Vector3, to: number[] | T.Vector3 | T.Object3D, mm = 50, roll = 0) => { const a = V(at), b = V(to), W2 = S!.W, H2 = S!.H, long = 36 / mm / 2; camera.fov = (2 * Math.atan(W2 >= H2 ? (long * H2) / W2 : long * Math.min(1, (H2 / W2) * 0.72)) * 180) / Math.PI; camera.position.copy(a); camera.up.set(0, 1, 0); if (Math.abs(b.clone().sub(a).normalize().y) > 0.999) camera.up.set(0, 0, -1); camera.lookAt(b); if (roll) camera.rotateZ((roll * Math.PI) / 180); S!.key.target.position.copy(b).multiplyScalar(0.3); return a.distanceTo(b); },
    /** a smooth path through points: K.path([[x,y,z], …])(k) with k 0 … 1 */
    path: (pts: number[][]) => { const c = new T.CatmullRomCurve3(pts.map((q) => new T.Vector3(q[0], q[1], q[2])), false, "centripetal"); return (k: number) => c.getPoint(Math.min(1, Math.max(0, k))); },
    /** a 3D file (.glb) given with the clip, centred, its longest side = size */
    model: (name = "model", size = 4) => { const o = models.get(String(p["model:" + name] ?? name)) || [...models.values()][0]; if (!o) throw new Error(`There's no 3D file "${name}" with this clip`); const c = o.clone(true), b = new T.Box3().setFromObject(c), d = b.getSize(new T.Vector3()), k = size / Math.max(d.x, d.y, d.z, 1e-6), m = b.getCenter(new T.Vector3()); c.position.copy(m).multiplyScalar(-k); c.scale.multiplyScalar(k); const w = new T.Group(); w.add(c); scene.add(w); return w; },
    /** a line from a point of the object to words beside it, drawn on over the picture: in `over: (x, at) => K.callout(x, at(point), {...})` */
    callout: (x: OffscreenCanvasRenderingContext2D, a: [number, number, number], o: { text: string; dx?: number; dy?: number; k?: number; color?: string; font?: string; size?: number }) => {
      const u = Math.min(S!.W, S!.H), k = Math.min(1, Math.max(0, o.k ?? 1)), dx = (o.dx ?? 0.16) * u, dy = (o.dy ?? -0.14) * u, s = (o.size ?? 0.05) * u, col = o.color || "#ffffff"; if (k <= 0) return; x.save(); x.strokeStyle = x.fillStyle = col; x.lineWidth = Math.max(1, u * 0.0022); const k1 = Math.min(1, k * 2.5), k2 = Math.min(1, Math.max(0, k * 2.5 - 0.7)), k3 = Math.min(1, Math.max(0, k * 2 - 0.8)); x.font = o.font ? o.font.replace("SIZE", s + "px") : `700 ${s}px "Cairo", "Inter", sans-serif`; const w = x.measureText(o.text).width, dir = Math.sign(dx) || 1, pad = u * 0.05, X = Math.min(S!.W - pad - (dir > 0 ? w + s * 0.5 : 0), Math.max(pad + (dir < 0 ? w + s * 0.5 : 0), a[0] + dx)), Y = Math.min(S!.H - pad, Math.max(pad + s * 1.1, a[1] + dy));
      x.beginPath(); x.arc(a[0], a[1], u * 0.007 * k1, 0, 7); x.fill(); x.globalAlpha = 0.45; x.beginPath(); x.arc(a[0], a[1], u * (0.007 + 0.013 * k1), 0, 7); x.stroke(); x.globalAlpha = 1; x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(a[0] + (X - a[0]) * k1, a[1] + (Y - a[1]) * k1); if (k2) x.lineTo(X + dir * (w + s * 0.5) * k2, Y); x.stroke(); x.globalAlpha = k3; x.textAlign = dir > 0 ? "left" : "right"; x.textBaseline = "alphabetic"; x.shadowColor = "rgba(0,0,0,.6)"; x.shadowBlur = s * 0.5; x.beginPath(); x.rect(dir > 0 ? X : X - w - s, Y - s * 1.6, w + s, s * 1.6); x.clip(); x.fillText(o.text, X + dir * s * 0.25, Y - s * 0.34 + (1 - k3) * s * 0.7); x.restore(); },
  };
  const f = new Function("K", "T", "M", '"use strict";\n' + code) as (K: unknown, t: typeof T, m: typeof M) => Update; const up = f(K, T, M);
  if (typeof up !== "function") throw new Error("The code builds the scene and must end with: return (m) => { … return { look: \"real\" }; }"); e.up = up; return e;
}
const seen = (e: Entry) => { let n = 0; e.scene.traverse((o) => { if ((o as T.Mesh).isMesh) n++; }); return n; };
let two: OffscreenCanvas | null = null;
const resample = (b: number[], n: number) => Array.from({ length: Math.max(1, Math.round(n)) }, (_, i) => b[Math.min(b.length - 1, Math.floor((i / Math.max(1, n)) * b.length))] || 0);

self.onmessage = async (ev: MessageEvent<Req & { id?: string; buf?: ArrayBuffer; name?: string; weight?: string }>) => {
  const d = ev.data;
  if (d.type === "font") { try { await addFont(d.name!, d.weight!, d.buf!); post({ req: d.req, ok: 1 }); } catch (x) { post({ req: d.req, err: "font: " + String((x as Error).message || x) }); } return; }
  if (d.type === "model") { try { const o = await new GLTFLoader().parseAsync(d.buf!, ""); o.scene.traverse((x) => { const m = x as T.Mesh; if (!m.isMesh) return; m.castShadow = m.receiveShadow = true; let G = m.geometry; if (G.index) G = G.toNonIndexed(); if (!G.getAttribute("normal")) G.computeVertexNormals(); const n = G.getAttribute("position").count, b = new Float32Array(n * 3); for (let i = 0; i < n; i++) b[i * 3 + (i % 3)] = 1; G.setAttribute("bary", new T.BufferAttribute(b, 3)); if (!G.getAttribute("uv")) G.setAttribute("uv", new T.BufferAttribute(new Float32Array(n * 2), 2)); m.geometry = G; }); models.set(d.id!, o.scene); post({ req: d.req, ok: 1 }); } catch (x) { post({ req: d.req, err: "3D file: " + String((x as Error).message || x).slice(0, 200) }); } return; }
  try {
    if (!S) S = new Studio(); S.size(d.W, d.H); const ready = SHOTS[d.tpl] as (typeof SHOTS)[string] | undefined, code = d.code || "", key = ready ? d.tpl + JSON.stringify(d.p) : code + JSON.stringify(d.p); let e = made.get(key);
    if (!e) { if (ready) { e = build("return K.p.__run(K, T, M);", { ...d.p, __run: ready }, d.W, d.H); } else e = build(code, d.p, d.W, d.H); made.set(key, e); if (made.size > 4) { const f = made.keys().next().value!; free(made.get(f)!); made.delete(f); } if (!seen(e)) throw new Error("The scene is empty — add something with K.add(…) or K.watch(…)"); }
    S.apply(e.scene, e.camera, e.radius, e.env); const E = e, m = (sub: number) => { const fr = d.frame + sub; return { t: fr / d.fps, frame: fr, fps: d.fps, dur: d.dur, durF: Math.round(d.dur * d.fps), k: Math.min(1, fr / d.fps / d.dur), W: d.W, H: d.H, u: Math.min(d.W, d.H), wide: d.W >= d.H, p: d.p, audio: () => d.audio, bars: (n: number) => resample(d.bars, n) }; };
    const s = S.frame((sub) => { const x = E.up(m(sub)) || {}; S!.env = E.env; S!.radius = E.radius; return x; }, d.q || 1, d.frame); let bmp: ImageBitmap;
    if (s.over) { if (!two || two.width !== d.W || two.height !== d.H) two = new OffscreenCanvas(d.W, d.H); const x = two.getContext("2d")!; x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.clearRect(0, 0, d.W, d.H); x.drawImage(S.cv, 0, 0); E.camera.updateMatrixWorld(); const pm = E.camera.projectionMatrix.clone(); E.camera.updateProjectionMatrix(); s.over(x, (q) => { const v = (q as T.Object3D).isObject3D ? (q as T.Object3D).getWorldPosition(new T.Vector3()) : Array.isArray(q) ? new T.Vector3(...(q as unknown as [number, number, number])) : (q as T.Vector3).clone(); const z = -v.clone().applyMatrix4(E.camera.matrixWorldInverse).z; v.project(E.camera); return [(v.x * 0.5 + 0.5) * d.W, (0.5 - v.y * 0.5) * d.H, z]; }); E.camera.projectionMatrix.copy(pm); bmp = two.transferToImageBitmap(); }
    else bmp = S.cv.transferToImageBitmap();
    post({ req: d.req, bmp }, [bmp]);
  } catch (x) { made.delete((SHOTS[d.tpl] ? d.tpl : d.code || "") + JSON.stringify(d.p)); post({ req: d.req, err: String((x as Error)?.message || x).slice(0, 300) }); }
};
