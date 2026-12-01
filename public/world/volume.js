// (v286) Volumetric light, fog and clouds for the 3D World — drawn on the visitor's device, nothing on the server.
// The engine draws the same scene with WebGPU or WebGL2, so everything here is made of ordinary three.js pieces both
// backends draw — soft textured quads with per-vertex colour and alpha — not a post-process shader written twice:
//  · ground fog — soft lumpy "puffs" lying on the land around you, lit by the sun when you look towards it (forward
//    scattering), thinning out as you walk into them (no hard edges), drifting with the wind;
//  · light shafts ("god rays") — long soft beams along the sun's direction, strongest when the sun is low and the air is
//    hazy or the trees break the light; indoors they come in through each window, with a patch of light where they land and
//    dust floating in them; under water they fall from the surface;
//  · 3D clouds — each cloud is a cluster of puffs: lit top, shaded base, a bright rim when the sun is behind it.
// Each kind is ONE mesh whose quads are rewritten every frame (camera-facing for puffs, sheets along the beams), so the whole
// effect costs at most five draw calls whatever the weather — a fixed number of quads around the camera that never grows
// with the size of the world.
// Levels: 0 = off (weak phones, software GPUs), 1 = phones/tablets with a real GPU, 2 = computers. Everything follows the
// time of day and the weather as they change.
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// seeded value noise that tiles over its square
function noiseField(cells, rnd) {
  const g = []; for (let i = 0; i < cells * cells; i++) g.push(rnd());
  const at = (x, y) => g[((y % cells) + cells) % cells * cells + (((x % cells) + cells) % cells)];
  return (u, v) => { const x = u * cells, y = v * cells, xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1); return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy; };
}
// a white texture whose alpha is painted per pixel (u, v in 0–1, v = 0 at the top of the picture)
function alphaTex(T, w, h, paint) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d"), img = x.createImageData(w, h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = (j * w + i) * 4; img.data[k] = img.data[k + 1] = img.data[k + 2] = 255; img.data[k + 3] = Math.round(clamp(paint((i + 0.5) / w, (j + 0.5) / h)) * 255); }
  x.putImageData(img, 0, 0); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
}
// fog puff: a round fall-off broken up by two octaves of noise
const puffTex = (T, rnd) => { const n1 = noiseField(6, rnd), n2 = noiseField(13, rnd);
  return alphaTex(T, 64, 64, (u, v) => { const d = Math.hypot(u - 0.5, v - 0.5) * 2; return (1 - smooth(0.2, 1, d)) * clamp(0.3 + (0.62 * n1(u, v) + 0.38 * n2(u, v)) * 0.95); }); };
// cloud puff: a firmer core, so a cluster reads as one body with lumpy edges
const cloudPuffTex = (T, rnd) => { const n1 = noiseField(5, rnd), n2 = noiseField(11, rnd);
  return alphaTex(T, 64, 64, (u, v) => { const d = Math.hypot(u - 0.5, v - 0.5) * 2; return (1 - smooth(0.3, 1, d)) * clamp(0.5 + (0.6 * n1(u, v) + 0.4 * n2(u, v)) * 0.8); }); };
// a light beam seen side-on: soft at the sides, fading in at its start and out at its end, faint streaks along it
const shaftTex = (T, rnd) => { const n = noiseField(9, rnd);
  return alphaTex(T, 32, 128, (u, v) => Math.exp(-Math.pow((u - 0.5) / 0.24, 2)) * smooth(0, 0.12, v) * (1 - smooth(0.55, 1, v)) * (0.6 + 0.4 * n(u, v * 0.2))); };
// the patch of light a window throws on the floor: a soft-edged rectangle
const patchTex = (T) => alphaTex(T, 64, 64, (u, v) => smooth(0, 0.22, u) * smooth(0, 0.22, 1 - u) * smooth(0, 0.22, v) * smooth(0, 0.22, 1 - v));
const dustTex = (T) => alphaTex(T, 16, 16, (u, v) => 1 - smooth(0, 1, Math.hypot(u - 0.5, v - 0.5) * 2));

// how hazy the air is (0–1) for the weather, the place and the hour
export function hazeOf(plan, wx, hour, night) {
  let f = { fog: 1, sandstorm: 0.9, storm: 0.55, rain: 0.45, snow: 0.4, cloudy: 0.2, clear: 0.12 }[wx] ?? 0.12;
  if (plan.place === "forest" || plan.place === "rainforest") f += 0.35; else if (plan.place === "lake" || plan.place === "mountain" || plan.place === "canyon" || plan.place === "coast") f += 0.15;
  const h = ((hour % 24) + 24) % 24; if ((h > 5 && h < 8.2) || (h > 17 && h < 19.8)) f += 0.25;   // morning and evening mist
  return clamp(f * (1 - night * 0.4));
}
// how much of the sky is cloud for a weather (the plan's own cloud amount wins when it's higher)
const cloudOf = (plan, wx) => Math.max(plan.sky.clouds || 0, { cloudy: 0.85, rain: 1, storm: 1, snow: 0.9, fog: 0.5, sandstorm: 0.3 }[wx] ?? 0.25);

// one mesh of n quads, rewritten every frame; colour and alpha per vertex (WebGL2 and WebGPU both multiply them in)
function quadBatch(T, n, map, { additive = false, fog = false, order = 0 } = {}) {
  const g = new T.BufferGeometry(), P = new Float32Array(n * 12), C = new Float32Array(n * 16), U = new Float32Array(n * 8), I = new Uint32Array(n * 6);
  for (let i = 0; i < n; i++) { U.set([0, 1, 1, 1, 1, 0, 0, 0], i * 8); I.set([0, 2, 1, 0, 3, 2].map((k) => k + i * 4), i * 6); }   // corners: top-left, top-right, bottom-right, bottom-left
  const pa = new T.BufferAttribute(P, 3), ca = new T.BufferAttribute(C, 4); pa.setUsage(T.DynamicDrawUsage); ca.setUsage(T.DynamicDrawUsage);
  g.setAttribute("position", pa); g.setAttribute("color", ca); g.setAttribute("uv", new T.BufferAttribute(U, 2)); g.setIndex(new T.BufferAttribute(I, 1)); g.setDrawRange(0, 0);
  const mesh = new T.Mesh(g, new T.MeshBasicMaterial({ map, vertexColors: true, transparent: true, depthWrite: false, side: T.DoubleSide, fog, blending: additive ? T.AdditiveBlending : T.NormalBlending }));
  mesh.frustumCulled = false; mesh.renderOrder = order;
  let k = 0;
  const put = (j, x, y, z) => { P[k * 12 + j * 3] = x; P[k * 12 + j * 3 + 1] = y; P[k * 12 + j * 3 + 2] = z; };
  const tint = (c, a) => { for (let j = 0; j < 4; j++) { const o = k * 16 + j * 4; C[o] = c.r; C[o + 1] = c.g; C[o + 2] = c.b; C[o + 3] = a; } };
  const CORNERS = [[-1, 1], [1, 1], [1, -1], [-1, -1]];
  return {
    mesh, get count() { return k; },
    begin() { k = 0; },
    // a camera-facing puff: centre, size, a turn so the puffs don't all look alike; R, Uv = the camera's right and up
    puff(cx, cy, cz, w, h, rot, R, Uv, c, a) {
      if (k >= n || a < 0.003) return; const co = Math.cos(rot), si = Math.sin(rot);
      for (let j = 0; j < 4; j++) { const [u, v] = CORNERS[j], ox = (u * co - v * si) * w * 0.5, oy = (u * si + v * co) * h * 0.5; put(j, cx + R.x * ox + Uv.x * oy, cy + R.y * ox + Uv.y * oy, cz + R.z * ox + Uv.z * oy); }
      tint(c, a); k++;
    },
    // a sheet: from its top edge (centre o, half-width A) along B (the top's centre to the bottom's centre)
    sheet(o, A, B, c, a) {
      if (k >= n || a < 0.003) return;
      put(0, o.x - A.x, o.y - A.y, o.z - A.z); put(1, o.x + A.x, o.y + A.y, o.z + A.z); put(2, o.x + A.x + B.x, o.y + A.y + B.y, o.z + A.z + B.z); put(3, o.x - A.x + B.x, o.y - A.y + B.y, o.z - A.z + B.z);
      tint(c, a); k++;
    },
    end() { g.setDrawRange(0, k * 6); pa.needsUpdate = true; ca.needsUpdate = true; },
    dispose() { g.dispose(); mesh.material.dispose(); }
  };
}

export function buildVolume(T, plan, tier, rnd, o = {}) {
  const group = new T.Group(); group.name = "nooi_volume";
  const level = o.level ?? tier.vol ?? 0, space = plan.place === "space", under = !!(plan.water && plan.water.kind === "deep"), indoor = !!o.indoor;
  const st = { level, haze: 0, active: false, drawn: { fog: 0, beams: 0, clouds: 0 } };
  if (level <= 0 || o.splat || space) return { group, level: 0, active: false, update() {}, setLevel: () => false, stats: () => ({ vol: 0 }), dispose() {} };
  st.active = true;
  const big = level >= 2, texs = [puffTex(T, rnd), cloudPuffTex(T, rnd), shaftTex(T, rnd), patchTex(T), dustTex(T)], [tPuff, tCloud, tShaft, tPatch, tDust] = texs;
  const groundY = (x, z) => (o.terrain && !indoor ? o.terrain.heightAt(x, z) : 0);
  const fwd = new T.Vector3(), dir = new T.Vector3(), tv = new T.Vector3(), R = new T.Vector3(), Up = new T.Vector3(), A = new T.Vector3(), Bv = new T.Vector3(), O = new T.Vector3(), p1 = new T.Vector3(), p2 = new T.Vector3();
  const white = new T.Color("#ffffff"), cA = new T.Color(), cB = new T.Color(), cC = new T.Color();
  const SAND = new T.Color("#c9a46a"), SEA = new T.Color("#2f8fb5"), BEAM = new T.Color("#fff1d2"), BEAM_SEA = new T.Color("#9fe6ff"), BEAM_IN = new T.Color("#fff0cf");
  const batches = [];
  const add = (b) => { batches.push(b); group.add(b.mesh); return b; };

  // ---- ground fog puffs (outdoors and under water): offsets from the camera, kept still in the world while you walk ----
  const fog = [], FR = big ? 70 : 52, nFog = indoor ? 0 : big ? 56 : 28;
  for (let i = 0; i < nFog; i++) { const a = rnd() * Math.PI * 2, d = 6 + Math.sqrt(rnd()) * (FR - 6), w = (big ? 12 : 10) + rnd() * 14;
    fog.push({ x: Math.cos(a) * d, z: Math.sin(a) * d, w, h: 0.2 + rnd() * 0.55, sp: 0.6 + rnd() * 0.8, ph: rnd() * 6.28, base: 0.55 + rnd() * 0.45, rot: rnd() * 6.28, py: 0, d: 0 }); }
  const fogB = nFog ? add(quadBatch(T, nFog, tPuff, { fog: true, order: 2 })) : null;
  // ---- light shafts ----
  const wins = o.wins || [], beams = [];
  if (indoor) for (const w of wins) beams.push({ win: w });
  else { const n = big ? 20 : 10; for (let i = 0; i < n; i++) { const a = rnd() * Math.PI * 2, d = 7 + Math.sqrt(rnd()) * 38; beams.push({ rx: Math.cos(a) * d, rz: Math.sin(a) * d, ph: rnd() * 6.28, w: 2.2 + rnd() * 3.5, len: 18 + rnd() * 14 }); } }
  const beamB = beams.length ? add(quadBatch(T, beams.length * 3, tShaft, { additive: true, order: 3 })) : null;
  const patchB = indoor && wins.length ? add(quadBatch(T, wins.length, tPatch, { additive: true, order: 2 })) : null;
  let dust = null;
  if (indoor && wins.length) {   // dust floating in the light
    const n = big ? 260 : 140, p = new Float32Array(n * 3), seeds = new Float32Array(n);
    for (let i = 0; i < n; i++) { const w = wins[i % wins.length], t = rnd() * 3.6, s = (rnd() - 0.5) * 1.4; p[i * 3] = w.x + w.nx * (0.3 + t) + w.nz * s; p[i * 3 + 1] = 0.3 + rnd() * 2.4; p[i * 3 + 2] = w.z + w.nz * (0.3 + t) - w.nx * s; seeds[i] = rnd() * 6.28; }
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(p, 3));
    dust = new T.Points(g, new T.PointsMaterial({ map: tDust, color: 0xfff3d6, size: 0.035, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, sizeAttenuation: true, fog: false }));
    dust.frustumCulled = false; dust.userData = { base: p.slice(), seeds }; group.add(dust);
  }
  // ---- 3D clouds: clusters of puffs around the camera, like the sky dome ----
  const clouds = [], CR = tier.far * 0.8, nCl = indoor || under ? 0 : Math.round((tier.clouds || 8) * 1.35), per = big ? 11 : 7;
  for (let i = 0; i < nCl; i++) {
    const a = rnd() * Math.PI * 2, d = CR * (0.2 + rnd() * 0.65), W = 40 + rnd() * 55, H = W * (0.32 + rnd() * 0.18), puffs = [];
    for (let k = 0; k < per; k++) { const hy = rnd() * rnd(), sz = W * (0.32 + rnd() * 0.3) * (1 - hy * 0.4); puffs.push({ x: (rnd() - 0.5) * W, y: hy * H - H * 0.15, z: (rnd() - 0.5) * W * 0.6, sz, hy, a: 0.62 + rnd() * 0.3, rot: rnd() * 6.28 }); }
    clouds.push({ x: Math.cos(a) * d, y: 80 + rnd() * 70, z: Math.sin(a) * d, puffs, d: 0, rim: 0 });
  }
  const cloudB = nCl ? add(quadBatch(T, nCl * per, tCloud, { order: -7 })) : null;
  const sortBuf = [];

  let ox = null, oz = null;
  function update(dt, cam, sky, wind, t) {
    if (!sky || !sky.colors || !group.visible) return;
    const c = sky.colors, sd = c.sunDir, night = sky.night, day = 1 - night, wx = sky.wx || plan.weather.kind, pano = !!sky.pano;
    const haze = st.haze = under ? 0.3 : hazeOf(plan, wx, sky.time, night);
    cam.updateMatrixWorld(); cam.getWorldDirection(fwd); R.setFromMatrixColumn(cam.matrixWorld, 0); Up.setFromMatrixColumn(cam.matrixWorld, 1);
    const fogC = sky.fog ? sky.fog.color : c.horizon, sunC = c.sun, cp = cam.position;
    if (ox === null) { ox = cp.x; oz = cp.z; }
    const dx = cp.x - ox, dz = cp.z - oz; ox = cp.x; oz = cp.z;
    // fog puffs, drawn far to near
    if (fogB) {
      sortBuf.length = 0;
      for (const u of fog) {
        u.x += -dx + wind.x * dt * 0.25 * u.sp; u.z += -dz + wind.z * dt * 0.25 * u.sp;
        if (Math.hypot(u.x, u.z) > FR) { u.x *= -0.95; u.z *= -0.95; }   // walked out of it: it comes back on the far side
        u.rot += dt * 0.01 * u.sp; const px = cp.x + u.x, pz = cp.z + u.z;
        u.py = under ? cp.y - 3 + u.h * 6 : groundY(px, pz) + u.w * 0.12 + u.h * (wx === "fog" ? 3 : 1.4);
        u.d = Math.hypot(u.x, u.z); sortBuf.push(u);
      }
      sortBuf.sort((a, b) => b.d - a.d); fogB.begin();
      for (const u of sortBuf) {
        tv.set(u.x, u.py - cp.y, u.z).normalize(); const scat = Math.pow(clamp(tv.dot(sd)), 4) * day;   // brighter when you look into the light
        const a = 0.32 * haze * u.base * smooth(2.5, 9, u.d) * (1 - smooth(FR * 0.7, FR, u.d)) * (1 + Math.sin(t * 0.25 * u.sp + u.ph) * 0.12);
        if (under) cA.copy(fogC).lerp(SEA, 0.6); else { cA.copy(fogC).lerp(white, 0.12 * day).lerp(sunC, scat * 0.55); if (wx === "sandstorm") cA.lerp(SAND, 0.5); }
        fogB.puff(cp.x + u.x, u.py, cp.z + u.z, u.w, u.w * 0.42, u.rot, R, Up, cA, a);
      }
      fogB.end(); st.drawn.fog = fogB.count;
    }
    // light shafts
    if (beamB) {
      beamB.begin();
      if (indoor) {
        const lit = day * smooth(-0.05, 0.25, sd.y) * ({ storm: 0.15, rain: 0.45, fog: 0.45, snow: 0.6, cloudy: 0.6 }[wx] ?? 1);
        patchB.begin(); cA.copy(BEAM_IN).lerp(sunC, 0.35);
        for (const b of beams) { const w = b.win;
          // a window facing the sun gets the strongest beam; every window lets some light in. Two sheets — one along the
          // window's width, one across it — run from the window down to the floor
          const facing = clamp(-(sd.x * w.nx + sd.z * w.nz) * 1.4), op = 0.32 * lit * (0.35 + 0.65 * facing);
          dir.set(w.nx * 0.8 - sd.x * 0.25, -0.45 - Math.max(0, sd.y) * 0.45, w.nz * 0.8 - sd.z * 0.25).normalize();
          const top = w.y + 0.25, len = top / Math.max(0.2, -dir.y);
          O.set(w.x + w.nx * 0.08, top, w.z + w.nz * 0.08); Bv.copy(dir).multiplyScalar(len);
          beamB.sheet(O, A.set(-w.nz * 0.75, 0, w.nx * 0.75), Bv, cA, op);
          A.set(-w.nz, 0, w.nx).cross(dir).normalize().multiplyScalar(0.7); beamB.sheet(O, A, Bv, cA, op);
          // where it lands: a soft patch of light on the floor, stretched the way the light runs
          const run = Math.hypot(dir.x, dir.z) / Math.max(0.2, -dir.y), hx = O.x + Bv.x - dir.x * 0.6, hz = O.z + Bv.z - dir.z * 0.6;
          tv.set(dir.x, 0, dir.z).normalize().multiplyScalar(0.7 * (0.6 + run * 0.5));   // half its length along the light
          O.set(hx - tv.x, 0.015, hz - tv.z); patchB.sheet(O, A.set(-w.nz * 0.75, 0, w.nx * 0.75), Bv.set(tv.x * 2, 0, tv.z * 2), cA, Math.min(1, op * 2.2));
        }
        patchB.end();
        if (dust) { const pos = dust.geometry.attributes.position, base = dust.userData.base, sds = dust.userData.seeds;
          for (let i = 0; i < pos.count; i++) { const s = sds[i]; pos.setXYZ(i, base[i * 3] + Math.sin(t * 0.21 + s) * 0.18, base[i * 3 + 1] + Math.sin(t * 0.13 + s * 1.7) * 0.25, base[i * 3 + 2] + Math.cos(t * 0.17 + s) * 0.18); }
          pos.needsUpdate = true; dust.material.opacity = 0.8 * lit; }
      } else {
        const low = under ? 1 : smooth(0.02, 0.12, sd.y) * (1 - smooth(0.55, 0.85, sd.y) * 0.6);   // strongest with a low sun
        const trees = plan.place === "forest" || plan.place === "rainforest" ? 1 : 0.55;           // something has to break the light
        const air = under ? 1 : ({ fog: 0.7, sandstorm: 0.6, cloudy: 0.75, clear: 0.5, snow: 0.4, rain: 0.3, storm: 0 }[wx] ?? 0.5);
        tv.set(sd.x, 0, sd.z).normalize(); const look = under ? 1 : 0.3 + 0.7 * Math.pow(clamp(fwd.x * tv.x + fwd.z * tv.z), 2);
        const amt = pano ? 0 : day * low * trees * air * (0.35 + haze * 0.65) * look;
        if (under) dir.set(Math.sin(t * 0.1) * 0.08, -1, Math.cos(t * 0.13) * 0.08).normalize(); else dir.set(-sd.x, -Math.max(0.12, sd.y), -sd.z).normalize();
        p1.set(0, 1, 0).cross(dir); if (p1.lengthSq() < 1e-4) p1.set(1, 0, 0); p1.normalize(); p2.crossVectors(dir, p1).normalize();
        if (under) cA.copy(BEAM_SEA); else cA.copy(BEAM).lerp(sunC, 0.5);
        for (const b of beams) {
          b.rx -= dx; b.rz -= dz; if (Math.hypot(b.rx, b.rz) > 46) { b.rx *= -0.9; b.rz *= -0.9; }
          const gx = cp.x + b.rx, gz = cp.z + b.rz, a = 0.2 * amt * smooth(3, 10, Math.hypot(b.rx, b.rz)) * (0.75 + 0.25 * Math.sin(t * 0.4 + b.ph));
          if (under) O.set(gx, cp.y + 10, gz); else O.set(gx - dir.x * b.len, groundY(gx, gz) - dir.y * b.len, gz - dir.z * b.len);   // the beam ends on the ground
          Bv.copy(dir).multiplyScalar(b.len);
          for (let k = 0; k < 3; k++) { const an = (k * Math.PI) / 3; A.copy(p1).multiplyScalar(Math.cos(an) * b.w * 0.5).addScaledVector(p2, Math.sin(an) * b.w * 0.5); beamB.sheet(O, A, Bv, cA, a); }
        }
      }
      beamB.end(); st.drawn.beams = beamB.count;
    }
    // 3D clouds, drawn far to near
    if (cloudB) {
      cloudB.begin();
      if (!pano) {
        const amt = cloudOf(plan, wx), shown = Math.round(clouds.length * (0.3 + amt) / 1.35);
        const dark = { storm: 0.2, rain: 0.4, snow: 0.8, cloudy: 0.8, sandstorm: 0.7 }[wx] ?? 1;   // (colours are linear: storm clouds sit well below the grey sky)
        cA.copy(white).lerp(sunC, 0.35 * day).multiplyScalar((0.12 + 0.88 * day) * dark);       // the lit top
        cB.copy(cA).multiplyScalar(dark < 1 ? 0.42 : 0.55).lerp(c.horizon, 0.2);                  // the shaded base
        sortBuf.length = 0;
        for (let i = 0; i < clouds.length; i++) { const cl = clouds[i];
          cl.x += wind.x * dt * 0.6; cl.z += wind.z * dt * 0.6; if (Math.hypot(cl.x, cl.z) > CR) { cl.x *= -0.95; cl.z *= -0.95; }
          if (i >= shown) continue;
          tv.set(cl.x, cl.y, cl.z); cl.d = tv.length(); cl.rim = Math.pow(clamp(tv.normalize().dot(sd)), 6) * day;   // the sun behind the cloud lights its edge
          sortBuf.push(cl); }
        sortBuf.sort((a, b) => b.d - a.d);
        const op = Math.min(1, 0.75 + amt * 0.4) * (wx === "fog" ? 0.5 : 1);
        for (const cl of sortBuf) for (const p of cl.puffs) {
          cC.copy(cB).lerp(cA, 0.35 + 0.65 * p.hy).lerp(sunC, cl.rim * 0.5);
          cloudB.puff(cp.x + cl.x + p.x, cp.y + cl.y + p.y, cp.z + cl.z + p.z, p.sz, p.sz * 0.78, p.rot, R, Up, cC, Math.min(1, p.a * op));
        }
      }
      cloudB.end(); st.drawn.clouds = cloudB.count;
    }
  }
  return {
    group, get level() { return st.level; }, get active() { return st.active; },
    update,
    setLevel(n) { st.level = n; st.active = n > 0; group.visible = st.active; return true; },
    stats: () => ({ vol: st.active ? st.level : 0, fogPuffs: fog.length, shafts: beams.length, clouds: clouds.length, haze: Math.round(st.haze * 100) / 100, drawn: { ...st.drawn }, meshes: batches.length + (dust ? 1 : 0) }),
    dispose() { for (const tx of texs) tx.dispose(); for (const b of batches) b.dispose(); if (dust) { dust.geometry.dispose(); dust.material.dispose(); } }
  };
}
