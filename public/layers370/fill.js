// (v370) What was behind an object, filled on the device from the rest of the picture: multi-scale patch matching (Wexler et al. /
// PatchMatch, written here). Coarse to fine: every hole patch looks for its best match outside the hole, the matches vote for the
// colours; the last scale copies real pixels, so paper, walls, sky and grass keep their own texture. Pure function, no model.
//   patchFill(rgba, w, h, hole) — hole: Uint8Array, 1 = to fill; `ban`: Uint8Array, 1 = never copy from here (other objects)
const R = 3;
let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
function half(L) {
  const w = Math.max(1, L.w >> 1), h = Math.max(1, L.h >> 1), c = new Float32Array(w * h * 3), m = new Uint8Array(w * h), b = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let n = 0, r = 0, g = 0, l = 0, bn = 0;
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const q = Math.min(L.h - 1, y * 2 + j) * L.w + Math.min(L.w - 1, x * 2 + i); if (L.b[q]) bn++; if (L.m[q]) continue; n++; r += L.c[q * 3]; g += L.c[q * 3 + 1]; l += L.c[q * 3 + 2]; }
    const o = y * w + x; if (n >= 2) { c[o * 3] = r / n; c[o * 3 + 1] = g / n; c[o * 3 + 2] = l / n; } else m[o] = 1; if (bn > 1) b[o] = 1; }
  return { w, h, c, m, b };
}
/** what lies within r pixels of the hole */
function around(m, w, h, r) { const t = new Uint8Array(w * h), o = new Uint8Array(w * h); for (let y = 0; y < h; y++) { let a = -1e9; for (let x = 0; x < w; x++) { if (m[y * w + x]) a = x; if (x - a <= r) t[y * w + x] = 1; } a = 1e9; for (let x = w - 1; x >= 0; x--) { if (m[y * w + x]) a = x; if (a - x <= r) t[y * w + x] = 1; } } for (let x = 0; x < w; x++) { let a = -1e9; for (let y = 0; y < h; y++) { if (t[y * w + x]) a = y; if (y - a <= r) o[y * w + x] = 1; } a = 1e9; for (let y = h - 1; y >= 0; y--) { if (t[y * w + x]) a = y; if (a - y <= r) o[y * w + x] = 1; } } return o; }
/** how common each pixel's colour is close to the hole (0…1): surroundings are made of common colours, single things of rare ones */
function common(L) {
  const { w, h, c, m, b } = L, near = around(m, w, h, Math.max(4, Math.round(Math.min(w, h) * 0.12))), H = new Float32Array(4096), k = (o) => ((c[o * 3] >> 4) << 8) | ((c[o * 3 + 1] >> 4) << 4) | (c[o * 3 + 2] >> 4), f = new Float32Array(w * h); for (let o = 0; o < w * h; o++) if (!m[o] && !b[o] && near[o]) H[k(o)]++;
  const S = new Float32Array(4096); let top = 1e-6; for (let r = 0; r < 16; r++) for (let g = 0; g < 16; g++) for (let l = 0; l < 16; l++) { let s = 0; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let q = -1; q <= 1; q++) { const R1 = r + i, G1 = g + j, B1 = l + q; if (R1 >= 0 && G1 >= 0 && B1 >= 0 && R1 < 16 && G1 < 16 && B1 < 16) s += H[(R1 << 8) | (G1 << 4) | B1]; } S[(r << 8) | (g << 4) | l] = s; if (s > top) top = s; }
  for (let o = 0; o < w * h; o++) if (!m[o]) f[o] = Math.min(1, Math.sqrt(S[k(o)] / top)); return f;
}
/** a start for the coarsest scale: the hole's colours spread in from its rim */
function spread(L) {
  const { w, h, c, m, b } = L, f = common(L), wt = new Float32Array(w * h), todo = Uint8Array.from(m); for (let o = 0; o < w * h; o++) if (!m[o]) wt[o] = (b[o] ? 0.01 : 0.06) + f[o] * f[o]; let left = 1;
  while (left) { left = 0; const now = Uint8Array.from(todo); let any = false;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = y * w + x; if (!now[o]) continue; let n = 0, k = 0, r = 0, g = 0, l = 0;
      for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const q = Y * w + X; if (now[q]) continue; const v = wt[q]; k++; n += v; r += c[q * 3] * v; g += c[q * 3 + 1] * v; l += c[q * 3 + 2] * v; }
      if (k) { c[o * 3] = r / n; c[o * 3 + 1] = g / n; c[o * 3 + 2] = l / n; wt[o] = n / k; todo[o] = 0; any = true; } else left++; }
    if (!any) break; }
}
function level(L, nnf0, iters, last) {
  const { w, h, c, m, b } = L, N = w * h, ok = new Uint8Array(N), fr = last ? null : common(L), rare = fr ? (q) => Math.max(0, 0.55 - fr[q]) * 9000 : () => 0;
  // patches that may be copied: wholly outside the hole (and the banned things) and inside the picture
  const S = new Int32Array((w + 1) * (h + 1)); for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { row += m[y * w + x] || b[y * w + x] ? 1 : 0; S[(y + 1) * (w + 1) + x + 1] = S[y * (w + 1) + x + 1] + row; } }
  const good = []; for (let y = R; y < h - R; y++) for (let x = R; x < w - R; x++) { const s = S[(y + R + 1) * (w + 1) + x + R + 1] - S[(y - R) * (w + 1) + x + R + 1] - S[(y + R + 1) * (w + 1) + x - R] + S[(y - R) * (w + 1) + x - R]; if (!s) { ok[y * w + x] = 1; good.push(y * w + x); } }
  if (good.length < 40 && b.some((v) => v)) return level({ ...L, b: new Uint8Array(N) }, nnf0, iters, last);   // nothing else to copy from: the other things may be copied after all
  if (!good.length) return null;
  // the patches that touch the hole
  const tgt = []; const near = new Uint8Array(N); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (m[y * w + x]) for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const X = x + i, Y = y + j; if (X >= 0 && Y >= 0 && X < w && Y < h) near[Y * w + X] = 1; }
  for (let o = 0; o < N; o++) if (near[o]) tgt.push(o);
  const nn = new Int32Array(N).fill(-1), D = new Float32Array(N).fill(Infinity);
  const dist = (o, q, cap) => { const ox = o % w, oy = (o / w) | 0, qx = q % w, qy = (q / w) | 0; let d = rare(q);
    for (let j = -R; j <= R; j++) { const Y = oy + j; if (Y < 0 || Y >= h) continue; let a = (Y * w + ox - R) * 3, e = ((qy + j) * w + qx - R) * 3;
      for (let i = -R; i <= R; i++, a += 3, e += 3) { const X = ox + i; if (X < 0 || X >= w) continue; const r = c[a] - c[e], g = c[a + 1] - c[e + 1], l = c[a + 2] - c[e + 2]; const k = m[Y * w + X] ? 1 : 2.2; d += k * (r * r + g * g + l * l); }
      if (d > cap) return d; }
    return d; };
  for (const o of tgt) { let q = -1; if (nnf0) { const x = o % w, y = (o / w) | 0, p = nnf0.nn[Math.min(nnf0.h - 1, y >> 1) * nnf0.w + Math.min(nnf0.w - 1, x >> 1)]; if (p >= 0) { const X = Math.min(w - 1 - R, Math.max(R, (p % nnf0.w) * 2 + (x & 1))), Y = Math.min(h - 1 - R, Math.max(R, ((p / nnf0.w) | 0) * 2 + (y & 1))); if (ok[Y * w + X]) q = Y * w + X; } } if (q < 0) q = good[(rnd() * good.length) | 0]; nn[o] = q; }
  for (let it = 0; it < iters; it++) {
    for (const o of tgt) D[o] = dist(o, nn[o], Infinity);
    for (let pass = 0; pass < (last ? 1 : 3); pass++) { const back = pass % 2, n = tgt.length;
      for (let t = 0; t < n; t++) { const o = tgt[back ? n - 1 - t : t], x = o % w, y = (o / w) | 0, s = back ? 1 : -1; let best = D[o], q = nn[o];
        for (const [X, Y] of [[x + s, y], [x, y + s]]) { if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const p = nn[Y * w + X]; if (p < 0) continue; const cx = (p % w) + (x - X), cy = ((p / w) | 0) + (y - Y); if (cx < R || cy < R || cx >= w - R || cy >= h - R) continue; const z = cy * w + cx; if (!ok[z] || z === q) continue; const d = dist(o, z, best); if (d < best) { best = d; q = z; } }
        for (let rad = last ? 6 : Math.max(w, h); rad >= 1; rad >>= 1) { const cx = Math.round((q % w) + (rnd() * 2 - 1) * rad), cy = Math.round(((q / w) | 0) + (rnd() * 2 - 1) * rad); if (cx < R || cy < R || cx >= w - R || cy >= h - R) continue; const z = cy * w + cx; if (!ok[z]) continue; const d = dist(o, z, best); if (d < best) { best = d; q = z; } }
        D[o] = best; nn[o] = q; } }
    // the vote: every patch lays its match over the hole, the better matches weigh more
    const ds = []; for (let t = 0; t < tgt.length; t += Math.max(1, (tgt.length / 500) | 0)) ds.push(D[tgt[t]]); ds.sort((a, z) => a - z); const sg = 2 * Math.max(1, ds[(ds.length * 0.6) | 0]);
    const acc = new Float32Array(N * 3), wt = new Float32Array(N), sharp = last && it === iters - 1;
    for (const o of tgt) { const x = o % w, y = (o / w) | 0, q = nn[o], qx = q % w, qy = (q / w) | 0, W = Math.exp(-D[o] / sg) + 1e-6;
      for (let j = -R; j <= R; j++) { const Y = y + j; if (Y < 0 || Y >= h) continue; for (let i = -R; i <= R; i++) { const X = x + i; if (X < 0 || X >= w) continue; const e = Y * w + X; if (!m[e]) continue; const k = sharp ? W * (i || j ? 0.04 / (Math.abs(i) + Math.abs(j)) : 1) : W, z = ((qy + j) * w + qx + i) * 3; acc[e * 3] += c[z] * k; acc[e * 3 + 1] += c[z + 1] * k; acc[e * 3 + 2] += c[z + 2] * k; wt[e] += k; } } }
    for (let e = 0; e < N; e++) if (m[e] && wt[e]) { c[e * 3] = acc[e * 3] / wt[e]; c[e * 3 + 1] = acc[e * 3 + 1] / wt[e]; c[e * 3 + 2] = acc[e * 3 + 2] / wt[e]; }
  }
  return { nn, w, h };
}
export function patchFill(rgba, w, h, hole, ban) {
  seed = 7; const c = new Float32Array(w * h * 3); for (let i = 0; i < w * h; i++) { c[i * 3] = rgba[i * 4]; c[i * 3 + 1] = rgba[i * 4 + 1]; c[i * 3 + 2] = rgba[i * 4 + 2]; }
  const P = [{ w, h, c, m: Uint8Array.from(hole, (v) => (v ? 1 : 0)), b: ban || new Uint8Array(w * h) }]; while (Math.min(P[P.length - 1].w, P[P.length - 1].h) > 36 && P.length < 7) P.push(half(P[P.length - 1]));
  const top = P[P.length - 1]; spread(top); let nn = level(top, null, 12, false);
  for (let k = P.length - 2; k >= 0; k--) { const L = P[k], U = P[k + 1];
    // the coarser answer, enlarged, is where this scale starts
    for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) { const o = y * L.w + x; if (!L.m[o]) continue; const fx = Math.min(U.w - 1, Math.max(0, x / 2 - 0.25)), fy = Math.min(U.h - 1, Math.max(0, y / 2 - 0.25)), X = fx | 0, Y = fy | 0, X1 = Math.min(U.w - 1, X + 1), Y1 = Math.min(U.h - 1, Y + 1), u = fx - X, v = fy - Y;
      for (let q = 0; q < 3; q++) L.c[o * 3 + q] = (U.c[(Y * U.w + X) * 3 + q] * (1 - u) + U.c[(Y * U.w + X1) * 3 + q] * u) * (1 - v) + (U.c[(Y1 * U.w + X) * 3 + q] * (1 - u) + U.c[(Y1 * U.w + X1) * 3 + q] * u) * v; }
    const r = level(L, nn, k === 0 ? 2 : k === 1 ? 3 : 6, k === 0); if (r) nn = r; }
  const out = new Uint8ClampedArray(rgba); for (let i = 0; i < w * h; i++) if (hole[i]) { out[i * 4] = c[i * 3]; out[i * 4 + 1] = c[i * 3 + 1]; out[i * 4 + 2] = c[i * 3 + 2]; out[i * 4 + 3] = 255; }
  return out;
}
