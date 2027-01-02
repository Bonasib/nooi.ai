// A body in one piece: round shapes that melt into each other (distances), and the skin that lies over them as a mesh. Joints aren't
// balls between sticks any more: the same surface runs over them and follows the bones beneath it.
import * as T from "three";
/** (Math.hypot is many times slower, and this is asked millions of times) */
const len3 = (x: number, y: number, z = 0) => Math.sqrt(x * x + y * y + z * z);
export type Dist = (x: number, y: number, z: number) => number; export type P3 = readonly [number, number, number];
/** One soft shape. `b` = the bone that carries what lies on it. */
export interface Lump { d: Dist; b: number; k: number }
export const ball = (c: P3, r: number): Dist => (x, y, z) => len3(x - c[0], y - c[1], z - c[2]) - r;
/** an egg, turned (radians about x, then z) */
export function egg(c: P3, r: P3, tx = 0, tz = 0): Dist { const cx = Math.cos(-tx), sx = Math.sin(-tx), cz = Math.cos(-tz), sz = Math.sin(-tz); return (x, y, z) => { let X = x - c[0], Y = y - c[1], Z = z - c[2]; if (tz) { const q = X * cz - Y * sz; Y = X * sz + Y * cz; X = q; } if (tx) { const q = Y * cx - Z * sx; Z = Y * sx + Z * cx; Y = q; } const a = len3(X / r[0], Y / r[1], Z / r[2]), b = len3(X / (r[0] * r[0]), Y / (r[1] * r[1]), Z / (r[2] * r[2])); return b < 1e-9 ? -Math.min(r[0], r[1], r[2]) : (a * (a - 1)) / b; }; }
/** from one point to another, as thick as said at each end; `f` = pressed flat along z */
export function rod(a: P3, b: P3, r0: number, r1: number, f = 1): Dist { const dx = b[0] - a[0], dy = b[1] - a[1], dz = (b[2] - a[2]) / f, L = dx * dx + dy * dy + dz * dz || 1e-9; return (x, y, z) => { const X = x - a[0], Y = y - a[1], Z = (z - a[2]) / f, t = Math.max(0, Math.min(1, (X * dx + Y * dy + Z * dz) / L)); return (len3(X - dx * t, Y - dy * t, Z - dz * t) - (r0 + (r1 - r0) * t)) * Math.min(1, f); }; }
export const melt = (a: number, b: number, k: number): number => { const h = Math.max(0, k - Math.abs(a - b)) / k; return Math.min(a, b) - h * h * k * 0.25; };
/** the first without the second */
export const carve = (a: number, b: number, k: number): number => -melt(-a, b, k);
export const join = (L: Lump[], fat = 0): Dist => (x, y, z) => { let d = 1e9; for (const q of L) d = d > 1e8 ? q.d(x, y, z) : melt(d, q.d(x, y, z), q.k); return d - fat; };

export interface Skin { pos: Float32Array; nor: Float32Array; idx: number[]; n: number }
/** The surface where the distance is nothing, as a mesh of even quads (naive surface nets), its light taken from the distances themselves. */
export function skinOf(f: Dist, lo: P3, hi: P3, s: number): Skin {
  const nx = Math.ceil((hi[0] - lo[0]) / s) + 2, ny = Math.ceil((hi[1] - lo[1]) / s) + 2, nz = Math.ceil((hi[2] - lo[2]) / s) + 2, B = 4, V = new Float32Array(nx * ny * nz).fill(1), at = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  // only near the surface is every point asked
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) { const d = f(lo[0] + (i + B / 2) * s, lo[1] + (j + B / 2) * s, lo[2] + (k + B / 2) * s), far = Math.abs(d) > s * B * 2.1; for (let c = k; c < Math.min(nz, k + B); c++) for (let b = j; b < Math.min(ny, j + B); b++) for (let a = i; a < Math.min(nx, i + B); a++) V[at(a, b, c)] = far ? d : f(lo[0] + a * s, lo[1] + b * s, lo[2] + c * s); }
  const id = new Int32Array(nx * ny * nz).fill(-1), P: number[] = [], idx: number[] = []; let n = 0;
  const c = new Float64Array(8), U = nx * ny; for (let k = 0; k + 1 < nz; k++) for (let j = 0; j + 1 < ny; j++) for (let i = 0; i + 1 < nx; i++) { const o = at(i, j, k); c[0] = V[o]!; c[1] = V[o + 1]!; c[2] = V[o + nx]!; c[3] = V[o + nx + 1]!; c[4] = V[o + U]!; c[5] = V[o + U + 1]!; c[6] = V[o + U + nx]!; c[7] = V[o + U + nx + 1]!; let m = 0, cx = 0, cy = 0, cz = 0, e = 0; for (let q = 0; q < 8; q++) if (c[q]! < 0) m++; if (m === 0 || m === 8) continue;
    for (let q = 0; q < 8; q++) for (let b = 1; b < 8; b <<= 1) { if (q & b) continue; const u = c[q]!, v = c[q | b]!; if (u < 0 === v < 0) continue; const t = u / (u - v); cx += (q & 1) + (b === 1 ? t : 0); cy += ((q >> 1) & 1) + (b === 2 ? t : 0); cz += (q >> 2) + (b === 4 ? t : 0); e++; } id[o] = n++; P.push(lo[0] + (i + cx / e) * s, lo[1] + (j + cy / e) * s, lo[2] + (k + cz / e) * s); }
  const quad = (a: number, b: number, c: number, d: number, turn: boolean) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (turn) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d); };
  for (let k = 1; k + 1 < nz; k++) for (let j = 1; j + 1 < ny; j++) for (let i = 1; i + 1 < nx; i++) { const o = V[at(i, j, k)]! < 0; if (o !== V[at(i + 1, j, k)]! < 0) quad(id[at(i, j - 1, k - 1)]!, id[at(i, j, k - 1)]!, id[at(i, j, k)]!, id[at(i, j - 1, k)]!, !o); if (o !== V[at(i, j + 1, k)]! < 0) quad(id[at(i - 1, j, k - 1)]!, id[at(i - 1, j, k)]!, id[at(i, j, k)]!, id[at(i, j, k - 1)]!, !o); if (o !== V[at(i, j, k + 1)]! < 0) quad(id[at(i - 1, j - 1, k)]!, id[at(i, j - 1, k)]!, id[at(i, j, k)]!, id[at(i - 1, j, k)]!, !o); }
  // each point is brought onto the surface itself, and faces the way the distance grows
  const pos = new Float32Array(P), nor = new Float32Array(P.length), h = s * 0.35; for (let q = 0; q < n; q++) { let x = pos[q * 3]!, y = pos[q * 3 + 1]!, z = pos[q * 3 + 2]!, gx = 0, gy = 0, gz = 0; for (let r = 0; r < 2; r++) { const d = f(x, y, z); gx = f(x + h, y, z) - f(x - h, y, z); gy = f(x, y + h, z) - f(x, y - h, z); gz = f(x, y, z + h) - f(x, y, z - h); const g = len3(gx, gy, gz) || 1, m = Math.max(-s * 0.6, Math.min(s * 0.6, (d * 2 * h) / g)); gx /= g; gy /= g; gz /= g; if (!r) { x -= gx * m; y -= gy * m; z -= gz * m; } } pos.set([x, y, z], q * 3); nor.set([gx, gy, gz], q * 3); }
  return { pos, nor, idx, n };
}
export function geometryOf(k: Skin): T.BufferGeometry { const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(k.pos, 3)); g.setAttribute("normal", new T.BufferAttribute(k.nor, 3)); g.setIndex(k.idx); return g; }
/** Which bones carry a point, and how much: the nearest lumps', blended where they meet (`soft` = how far the blend reaches). */
export function carried(g: T.BufferGeometry, L: Lump[], soft: number): T.BufferGeometry { const p = g.getAttribute("position"), I = new Uint16Array(p.count * 4), W = new Float32Array(p.count * 4), best = new Map<number, number>(); for (let i = 0; i < p.count; i++) { best.clear(); let m = 1e9; for (const q of L) { const d = q.d(p.getX(i), p.getY(i), p.getZ(i)); if (d < (best.get(q.b) ?? 1e9)) best.set(q.b, d); m = Math.min(m, d); } const r = [...best].map(([b, d]) => [b, Math.exp(-(((d - m) / soft) ** 2) * 2.2)] as const).sort((a, b) => b[1] - a[1]).slice(0, 4), s = r.reduce((a, x) => a + x[1], 0); r.forEach(([b, w], j) => { I[i * 4 + j] = b; W[i * 4 + j] = w / s; }); } g.setAttribute("skinIndex", new T.BufferAttribute(I, 4)); g.setAttribute("skinWeight", new T.BufferAttribute(W, 4)); return g; }
