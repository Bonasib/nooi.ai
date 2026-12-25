// (v372) What scenes are built with: shapes with clean edges and their own drawing grid, the materials of real products
// (polished and brushed metal, sunburst lacquer, sapphire glass, leather, rubber), cut stones, print, gears and screws.
import * as T from "three";
import { gemMaterial } from "./engine";

const TAU = Math.PI * 2;
export type V2 = [number, number];
const grid = <G extends T.BufferGeometry>(g: G, a: number, b: number) => { g.userData.grid = [a, b]; return g; };
/** turned on a lathe: a profile of [radius, height] points; corners sharper than ~25° stay crisp */
export function lathe(pts: V2[], seg = 96, o: { from?: number; arc?: number; grid?: [number, number]; closed?: boolean } = {}) {
  const P = o.closed ? [...pts, pts[0]] : pts, n = P.length, len = [0]; for (let i = 1; i < n; i++) len.push(len[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); const L = len[n - 1] || 1;
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [], seN = (i: number) => { const dx = P[i + 1][0] - P[i][0], dy = P[i + 1][1] - P[i][1], l = Math.hypot(dx, dy) || 1; return [dy / l, -dx / l]; };
  for (let i = 0; i < n - 1; i++) {
    if (len[i + 1] - len[i] < 1e-7) continue; const N = seN(i), soft = (j: number): number[] => { const k = j < 0 ? (o.closed ? n - 2 : -1) : j >= n - 1 ? (o.closed ? 0 : -1) : j; if (k < 0) return N; const M = seN(k); if (M[0] * N[0] + M[1] * N[1] < 0.9) return N; const x = M[0] + N[0], y = M[1] + N[1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; }, a = soft(i - 1), b = soft(i + 1), base = pos.length / 3;
    for (let s = 0; s <= seg; s++) { const q = (o.from || 0) + ((o.arc ?? TAU) * s) / seg, c = Math.cos(q), d = Math.sin(q); for (const [p, m, w] of [[P[i], a, len[i]], [P[i + 1], b, len[i + 1]]] as [V2, number[], number][]) { pos.push(p[0] * c, p[1], -p[0] * d); nor.push(m[0] * c, m[1], -m[0] * d); uv.push(s / seg, w / L); } }
    for (let s = 0; s < seg; s++) { const k = base + s * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  }
  const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new T.Float32BufferAttribute(nor, 3)); g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); const [ga, gb] = o.grid || [Math.max(8, Math.round(seg / 3)), Math.max(3, Math.min(14, n * 2))]; return grid(g, ga, gb);
}
export const ring = (r0: number, r1: number, y0: number, y1: number, bev = 0.02, seg = 128, g?: [number, number]) => lathe([[r0 + bev, y0], [r1 - bev, y0], [r1, y0 + bev], [r1, y1 - bev], [r1 - bev, y1], [r0 + bev, y1], [r0, y1 - bev], [r0, y0 + bev]], seg, { closed: true, grid: g });
export const disc = (r: number, y0: number, y1: number, bev = 0.01, seg = 128, g?: [number, number]) => lathe([[0.0001, y0], [r - bev, y0], [r, y0 + bev], [r, y1 - bev], [r - bev, y1], [0.0001, y1]], seg, { grid: g });
/** a flat round face, uv = [angle, radius] — for sunburst finishes and prints */
export function face(r: number, y: number, seg = 160, r0 = 0.0001) { return lathe([[r, y], [r0, y]], seg, { grid: [48, 8] }); }
export function planarUV(g: T.BufferGeometry, w: number, h: number) { const p = g.getAttribute("position"), uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i) / w + 0.5; uv[i * 2 + 1] = 0.5 - p.getZ(i) / h; } g.setAttribute("uv", new T.BufferAttribute(uv, 2)); return g; }
export type Path = T.Shape;
export function shape(pts: V2[]) { return new T.Shape(pts.map((p) => new T.Vector2(p[0], p[1]))); }
export function circle(s: T.Shape | T.Path, x: number, y: number, r: number) { s.absarc(x, y, r, 0, TAU, false); return s; }
export const hole = (x: number, y: number, r: number) => circle(new T.Path(), x, y, r) as T.Path;
/** a flat outline given thickness, lying on the ground (its top at y = depth), with a bevelled edge */
export function plate(s: T.Shape, depth: number, bev = 0.01, curve = 24, cell = 0.12) {
  const g = new T.ExtrudeGeometry(s, { depth: Math.max(0.0005, depth - bev * 2), bevelEnabled: bev > 0, bevelThickness: bev, bevelSize: bev, bevelOffset: -bev, bevelSegments: 2, curveSegments: curve }); g.translate(0, 0, bev); g.rotateX(-Math.PI / 2); return grid(g, 1 / cell, 1 / cell);
}
export function box(w: number, h: number, d: number, bev = 0.02, cell = 0.14) { const s = new T.Shape(), x = w / 2 - bev, z = d / 2 - bev, r = Math.min(bev, 0.4 * Math.min(w, d)); s.moveTo(-x, -d / 2); s.lineTo(x, -d / 2); s.absarc(x, -z, r, -Math.PI / 2, 0, false); s.lineTo(w / 2, z); s.absarc(x, z, r, 0, Math.PI / 2, false); s.lineTo(-x, d / 2); s.absarc(-x, z, r, Math.PI / 2, Math.PI, false); s.lineTo(-w / 2, -z); s.absarc(-x, -z, r, Math.PI, Math.PI * 1.5, false); return plate(s, h, Math.min(bev * 0.7, h * 0.3), 5, cell); }
export function gear(r: number, teeth: number, o: { depth?: number; tooth?: number; spokes?: number; hub?: number; rim?: number; bev?: number } = {}) {
  const h = o.tooth ?? r * 0.09, s = new T.Shape(), p: V2[] = []; for (let i = 0; i < teeth; i++) for (const [f, q] of [[0.02, 0], [0.2, 0.62], [0.32, 1], [0.48, 1], [0.6, 0.62], [0.78, 0]] as V2[]) { const a = ((i + f) / teeth) * TAU, R = r - h + h * q; p.push([Math.cos(a) * R, Math.sin(a) * R]); } p.forEach((q, i) => (i ? s.lineTo(q[0], q[1]) : s.moveTo(q[0], q[1]))); s.closePath();
  const rim = r * (o.rim ?? 0.76), hub = r * (o.hub ?? 0.24), n = o.spokes ?? 5; if (n) for (let i = 0; i < n; i++) { const w = 0.16, a0 = (i / n) * TAU, a1 = ((i + 1) / n) * TAU, q = new T.Path(), k = (w * r) / 2; const A = (R: number, e: number, sgn: number) => e + sgn * Math.asin(Math.min(0.9, k / R)); q.absarc(0, 0, rim, A(rim, a0, 1), A(rim, a1, -1), false); q.absarc(0, 0, hub, A(hub, a1, -1), A(hub, a0, 1), true); q.closePath(); s.holes.push(q); } s.holes.push(hole(0, 0, r * 0.06));
  return plate(s, o.depth ?? r * 0.12, o.bev ?? r * 0.012, 14, r * 0.16);
}
export function screw(r: number, len: number) { const g = new T.Group(), hd = new T.Mesh(lathe([[r * 0.45, -len], [r * 0.52, -len + r * 0.12], [r * 0.52, 0], [r, 0], [r, r * 0.42], [r * 0.86, r * 0.56], [0.0001, r * 0.56]], 40, { grid: [14, 12] }), metal("#cfd4da", 0.16)); const sl = new T.Mesh(box(r * 1.7, r * 0.1, r * 0.24, r * 0.02), new T.MeshStandardMaterial({ color: "#050506", roughness: 0.9 })); sl.position.y = r * 0.485; const th = new T.Mesh(lathe(Array.from({ length: 21 }, (_, i) => [r * (i % 2 ? 0.6 : 0.5), -len + r * 0.15 + (i / 20) * (len - r * 0.25)] as V2), 28, { grid: [8, 10] }), metal("#aeb4bb", 0.3)); g.add(hd, sl, th); return g; }

/* ------------------------------------------------------------ materials */
export const metal = (color = "#d9dce0", rough = 0.12, o: T.MeshPhysicalMaterialParameters = {}) => new T.MeshPhysicalMaterial({ color, metalness: 1, roughness: rough, ...o });
export const brushed = (color = "#b4b8bd", rough = 0.34, o: T.MeshPhysicalMaterialParameters = {}) => grainOn(metal(color, rough, { anisotropy: 0.75, ...o }), 0.09);
export const gold = (rough = 0.14) => metal("#f0c274", rough); export const rose = (rough = 0.14) => metal("#eab196", rough); export const brass = (rough = 0.2) => metal("#d9ad5c", rough);
export const lacquer = (color: string, rough = 0.3) => new T.MeshPhysicalMaterial({ color, metalness: 0, roughness: rough, clearcoat: 1, clearcoatRoughness: 0.03 });
export const matte = (color: string, rough = 0.85) => new T.MeshStandardMaterial({ color, roughness: rough, metalness: 0 });
export const ruby = () => new T.MeshPhysicalMaterial({ color: "#b3062f", roughness: 0.04, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.02, emissive: "#4a0014", emissiveIntensity: 0.7 });
export const glass = () => { const m = new T.MeshPhysicalMaterial({ color: "#ffffff", metalness: 0, roughness: 0.015, transparent: true, opacity: 0.06, specularIntensity: 1, envMapIntensity: 1, clearcoat: 0, depthWrite: false }); return m; };
/** fine lines along the second direction of the surface (brushing), a little uneven */
export function grainOn<M extends T.MeshStandardMaterial>(m: M, k = 0.1, freq = 420): M { m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vGr;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvGr = uv;"); s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec2 vGr; float gh(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); } float gv(vec2 p){ vec2 i = floor(p), f = fract(p); return mix(mix(gh(i), gh(i + vec2(1, 0)), f.x), mix(gh(i + vec2(0, 1)), gh(i + vec2(1, 1)), f.x), f.y); }`).replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>\nfloat gg = gv(vGr * vec2(6., ${freq.toFixed(1)})) - .5; roughnessFactor = clamp(roughnessFactor + gg * ${(k * 1.6).toFixed(3)}, .04, 1.); diffuseColor.rgb *= 1. + gg * ${k.toFixed(3)};`); }; m.customProgramCacheKey = () => "grain" + k + "," + freq; return m; }
/** a watch dial's sunburst: thousands of fine lines from the middle that throw the light in a turning fan */
export function sunburst(color: string, o: { rough?: number; edge?: number } = {}) {
  const m = new T.MeshPhysicalMaterial({ color, metalness: 0.92, roughness: o.rough ?? 0.36, clearcoat: 0.9, clearcoatRoughness: 0.05 });
  m.onBeforeCompile = (s) => { s.uniforms.uEdge = { value: o.edge ?? 0.55 }; s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vRad; varying vec2 vSb;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvSb = uv; vRad = normalMatrix * vec3(position.x, 0., position.z);");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vRad; varying vec2 vSb; uniform float uEdge; float sh(float p){ return fract(sin(p * 127.1) * 43758.5453); }").replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
      { float a = vSb.x; float g = (sh(floor(a * 2400.)) - .5) * .5 + (sh(floor(a * 700.) + 9.) - .5) * .3; vec3 rd = normalize(vRad), tg = normalize(cross(normal, rd)); vec3 V = normalize(vViewPosition); normal = normalize(normal + tg * (dot(V, tg) * -.35 + g * .3)); }`).replace("#include <color_fragment>", "#include <color_fragment>\n{ float r = 1. - vSb.y; diffuseColor.rgb *= mix(1.12, uEdge, smoothstep(.35, 1.02, r)); }"); }; m.customProgramCacheKey = () => "sunburst"; return m;
}
/** words or a drawing printed on a surface: draw(ctx, size) on a square canvas, laid flat on the ground plane */
export function print(size: number, y: number, draw: (x: OffscreenCanvasRenderingContext2D, n: number) => void, o: { px?: number; metal?: boolean; rough?: number } = {}) {
  const n = o.px || 1024, c = new OffscreenCanvas(n, n), x = c.getContext("2d")!; draw(x, n); const t = new T.CanvasTexture(c as unknown as HTMLCanvasElement); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; const g = new T.PlaneGeometry(size, size); g.rotateX(-Math.PI / 2); g.translate(0, y, 0); grid(g, 0.001, 0.001);
  const m = new T.Mesh(g, new T.MeshStandardMaterial({ map: t, transparent: true, metalness: o.metal ? 1 : 0, roughness: o.rough ?? 0.45, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); m.userData.plain = true; m.userData.glass = true; return m;
}

/* ------------------------------------------------------------ cut stones */
/** the solid inside a set of planes (each: direction and distance), and those planes for the light to bounce on */
export function solid(pl: T.Vector4[]) {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [];
  for (let i = 0; i < pl.length; i++) { const n = new T.Vector3(pl[i].x, pl[i].y, pl[i].z), a = (Math.abs(n.y) < 0.9 ? new T.Vector3(0, 1, 0) : new T.Vector3(1, 0, 0)).cross(n).normalize(), b = n.clone().cross(a), c = n.clone().multiplyScalar(pl[i].w); let P = [[-9, -9], [9, -9], [9, 9], [-9, 9]].map(([u, v]) => c.clone().addScaledVector(a, u).addScaledVector(b, v));
    for (let j = 0; j < pl.length && P.length; j++) { if (j === i) continue; const m = new T.Vector3(pl[j].x, pl[j].y, pl[j].z), w = pl[j].w, Q: T.Vector3[] = []; for (let k = 0; k < P.length; k++) { const p = P[k], q = P[(k + 1) % P.length], dp = m.dot(p) - w, dq = m.dot(q) - w; if (dp <= 1e-9) Q.push(p); if (dp * dq < -1e-14 && Math.abs(dp - dq) > 1e-9) Q.push(p.clone().lerp(q, dp / (dp - dq))); } P = Q; }
    if (P.length < 3) continue; const m = P.reduce((s, p) => s.add(p), new T.Vector3()).multiplyScalar(1 / P.length); for (let k = 0; k < P.length; k++) for (const [p, e, f] of [[m, 0.5, 0.5], [P[k], 0, 0], [P[(k + 1) % P.length], 1, 0]] as [T.Vector3, number, number][]) { pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); uv.push(e, f); } }
  const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new T.Float32BufferAttribute(nor, 3)); g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2)); return grid(g, 1, 1);
}
const pn = (az: number, tilt: number, d: number) => { const s = Math.sin(tilt), c = Math.cos(tilt); return new T.Vector4(Math.cos(az) * s, c, Math.sin(az) * s, d); }, deg = Math.PI / 180;
const thru = (az: number, tilt: number, x: number, y: number) => pn(az, tilt, Math.sin(tilt) * x + Math.cos(tilt) * y);   // passes through radius x at height y
export const CUTS = {
  /** round brilliant, radius 1, girdle at y = 0 */
  round() { const p: T.Vector4[] = [new T.Vector4(0, 1, 0, 0.33)]; for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, b = a + TAU / 16; p.push(thru(a, 34.5 * deg, 1, 0.02)); p.push(thru(b, 22 * deg, 0.56, 0.32)); p.push(thru(a, 180 * deg - 41 * deg, 1, -0.02)); } for (let i = 0; i < 16; i++) { const a = ((i + 0.5) / 16) * TAU; p.push(thru(a, 42 * deg, 0.985, 0.02)); p.push(thru(a, 180 * deg - 43 * deg, 0.985, -0.02)); p.push(pn(a, 90 * deg, 0.985)); } return p; },
  /** step cut (emerald / baguette): half sizes a × b, cut corners */
  step(a = 1.5, b = 1, c = 0.28) { const p: T.Vector4[] = [new T.Vector4(0, 1, 0, 0.34)], sd: [number, number][] = [[0, a], [90, b], [180, a], [270, b]], k = (a + b - c * 1.0) / Math.SQRT2; for (const [d, r] of [...sd, [45, k], [135, k], [225, k], [315, k]] as [number, number][]) { const q = d * deg; p.push(pn(q, 90 * deg, r)); for (const [t, y, e] of [[50, 0.03, 0], [36, 0.16, 0.11], [24, 0.26, 0.25]]) p.push(thru(q, t * deg, r - e, y)); for (const [t, y, e] of [[60, -0.03, 0], [50, -0.3, 0.155], [40, -0.55, 0.365]]) p.push(thru(q, (180 - t) * deg, r - e, y)); } p.push(new T.Vector4(0, -1, 0, 0.82)); return p; },
};
const gemG = new Map<string, { g: T.BufferGeometry; p: T.Vector4[] }>();
export function gem(cut: "round" | "step" = "round", o: { color?: string; a?: number; b?: number; ior?: number; fire?: number; depth?: number } = {}) { const k = cut + (o.a ?? "") + "," + (o.b ?? ""); let e = gemG.get(k); if (!e) { const p = cut === "round" ? CUTS.round() : CUTS.step(o.a, o.b); e = { g: solid(p), p }; gemG.set(k, e); } return new T.Mesh(e.g, gemMaterial({ planes: e.p, color: o.color, ior: o.ior ?? (cut === "round" ? 2.42 : 1.78), fire: o.fire ?? (cut === "round" ? 0.05 : 0.022), depth: o.depth })); }

export const mesh = (g: T.BufferGeometry, m: T.Material, o: { order?: number; grid?: [number, number]; shadow?: boolean } = {}) => { const x = new T.Mesh(g, m); x.castShadow = x.receiveShadow = o.shadow !== false; if (o.order != null) x.userData.order = o.order; if (o.grid) x.userData.grid = o.grid; return x; };
export const group = (...o: T.Object3D[]) => { const g = new T.Group(); g.add(...o); return g; };
export const setOrder = (o: T.Object3D, n: number) => o.traverse((x) => { x.userData.order = n; });
export function rand(seed: number | string) { let h = 2166136261; for (const c of String(seed)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; }; }
