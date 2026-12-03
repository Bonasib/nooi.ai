// (v337) nooi Motion "ad films" — whole commercials as one motion graphic, made after the owner's reference ads (their timing,
// camera moves, focus pulls and type), with nooi's own UI, words and logo. Each is drawn here (our own code) on the film toolkit.
import { T, type MCtx, type Template } from "./kit";
import {
  C, Cam, CamKeys, Film, applyCam, blink, lin, bookmark, camAt, camShift, chevron, ei, eio, eio3, eo, face, flame, heart, hexA, kf, kinetic, layer, lerp, nooiMark,
  noShadow, play, rr, sendArrow, shadow, sparkle, spr, thumb, tilt, tw, tx, win, type Word,
} from "./film337";

const LIME = "#C1FF72", INK = "#0b0d08";
const pfx = (p: Record<string, unknown>, k: string, d: string) => String(p[k] ?? d);

// ============ film 1 · "friends live" — a social feature in a dark app (11.2 s, 16:9) ============
// timeline: the library (0–1.2) → the Friends chip is picked (1.0) → "friends are creating" card grows (1.2–1.6) → the camera
// pans down the list with motion blur (2.0–2.6) → Kai's row opens into a card (3.15–3.55) → a comment types itself (3.55–5.35)
// while the camera dives onto the send button (4.6–4.95) → send pressed, it glows (5.45) → the card turns away (5.75–6.05) →
// kinetic words: "See what your ●●● are creating." → "And react to it" → "In real-time" → the nooi mark and name.
const ROW_Y = [358, 464, 570, 676], RECENT_Y = 806, RH = 96;
const PEOPLE = [["Alex", "Midnight drive", "Kling 3.0 · 10 s"], ["Julia", "Neon drift", "Seedance 2.0 · Reels"], ["Dan", "Desert city", "Veo 3.1 · 4K"], ["Kai", "Coffee pour", "nooi Auto · 8 s"]];
// (camera framings read from the reference at the same moments: what is where on screen, and how big)
const CAM1: CamKeys = [
  [0, 498, 174, 1.8], [0.3, 494, 169, 1.87, 0, eio3], [0.7, 527, 152, 1.9, 0, eio3], [1.2, 531, 142, 2.6, 0, eio3], [1.6, 608, 206, 1.85, 0, eio3], [2.0, 627, 248, 1.7, 0, eio3],
  [2.9, 631, 700, 1.4, 0, eio], [3.4, 631, 790, 1.36, 0, eio3], [3.9, 640, 862, 1.3, 0, eio3], [4.6, 640, 880, 1.26, 0, eio3],
  [5.05, 876, 1031, 3.9, 0, eio], [5.62, 884, 1031, 3.8, 0, eio3], [6.05, 860, 1010, 3.2, 0.05, ei]];
function bg1(x: CanvasRenderingContext2D, t: number, glowK: number) {
  x.fillStyle = "#040504"; x.fillRect(0, 0, 1280, 720);
  const blobs: [number, number, number, string, number][] = [[60 + 60 * Math.sin(t * 0.4), 120 + 60 * Math.cos(t * 0.3), 620, "#178a1c", 0.55], [1240 + 40 * Math.cos(t * 0.35), 700, 560, "#11701a", 0.4], [700, 980, 600, "#0d5a14", 0.3]];
  for (const [bx, by, r, c, a] of blobs) { const g = x.createRadialGradient(bx, by, 0, bx, by, r); g.addColorStop(0, hexA(c, a * glowK)); g.addColorStop(1, hexA(c, 0)); x.fillStyle = g; x.fillRect(0, 0, 1280, 720); }
  const v = x.createRadialGradient(640, 360, 200, 640, 360, 820); v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(0,0,0,.55)"); x.fillStyle = v; x.fillRect(0, 0, 1280, 720);
}
function pill(x: CanvasRenderingContext2D, X: number, Y: number, s: string, on: number, outline: number, px = 17) {
  const w = tw(x, s, px, 600) + 34, h = 40; x.save();
  if (on > 0.02) { shadow(x, 22 * on, 0, hexA(LIME, 0.55 * on)); }
  rr(x, X, Y - h / 2, w, h, h / 2); x.fillStyle = on > 0.5 ? LIME : "#2a2c2a"; x.globalAlpha = 1; x.fill(); noShadow(x);
  if (on > 0 && on < 1) { rr(x, X, Y - h / 2, w, h, h / 2); x.fillStyle = hexA(LIME, on); x.fill(); }
  if (outline > 0) { rr(x, X + 1, Y - h / 2 + 1, w - 2, h - 2, h / 2); x.strokeStyle = `rgba(190,200,190,${0.75 * outline})`; x.lineWidth = 2; x.stroke(); }
  tx(x, s, X + w / 2, Y + 1, px, { w: 600, c: on > 0.5 ? INK : "#f2f3f0", al: "center" }); x.restore(); return w;
}
function libCard(x: CanvasRenderingContext2D, X: number, Y: number, label: string, kind: number) {
  rr(x, X, Y, 262, 64, 6); x.fillStyle = "#1c1e1c"; x.fill();
  x.save(); rr(x, X, Y, 64, 64, 6); x.clip();
  if (kind === 0) { const g = x.createLinearGradient(X, Y, X + 64, Y + 64); g.addColorStop(0, "#4a2cff"); g.addColorStop(1, "#b9e5ff"); x.fillStyle = g; x.fillRect(X, Y, 64, 64); heart(x, X + 32, Y + 33, 14, "#fff"); }
  else if (kind === 1) { x.fillStyle = "#2f7a0e"; x.fillRect(X, Y, 64, 64); bookmark(x, X + 32, Y + 32, 13, LIME); }
  else thumb(x, X, Y, 64, 64, kind, 0);
  x.restore(); tx(x, label, X + 80, Y + 33, 17, { w: 600, c: "#f1f2ef" });
}
function row(x: CanvasRenderingContext2D, Y: number, i: number, P: string[], open: number) {
  const X = 360, W = 560; rr(x, X, Y, W, RH, 12); x.fillStyle = "#1a1c1a"; x.fill();
  face(x, X + 48, Y + 48, 31, i, LIME, LIME);
  tx(x, P[0], X + 96, Y + 25, 21, { w: 700 }); tx(x, P[1], X + 96, Y + 49, 16, { w: 500, c: "#e7e9e4" }); tx(x, P[2], X + 96, Y + 71, 14.5, { w: 500, c: "#8c918a" });
  chevron(x, X + W - 38, Y + 48, 9, open, "#d8dbd5", 2.6);
}
function friendsCard(x: CanvasRenderingContext2D, t: number) {
  const k = win(t, 1.2, 1.62, eo); if (k <= 0) return; const X = 360, Y = 178, W = 560, H = 102 * k;
  layer(x, (1 - k) * 9, C(k * 1.4), (y) => {
    y.save(); shadow(y, 30, 10, "rgba(0,0,0,.5)"); rr(y, X, Y, W, H, 14); const g = y.createLinearGradient(X, Y, X + W, Y + H); g.addColorStop(0, "#27561a"); g.addColorStop(1, "#14330c"); y.fillStyle = g; y.fill(); noShadow(y);
    rr(y, X + 0.5, Y + 0.5, W - 1, H - 1, 14); y.strokeStyle = hexA(LIME, 0.28); y.lineWidth = 1; y.stroke(); y.beginPath(); y.rect(X, Y, W, H); y.clip();
    y.fillStyle = LIME; y.beginPath(); y.arc(X + 26, Y + 30, 4.5, 0, 7); y.fill(); tx(y, "FRIENDS ARE CREATING", X + 40, Y + 30, 13, { w: 700, c: LIME, ls: 0.6 });
    for (let i = 0; i < 4; i++) { const a = spr(t - 1.36 - i * 0.07); if (a > 0) { y.save(); y.translate(X + 40 + i * 30, Y + 68); y.scale(a, a); face(y, 0, 0, 17, [0, 2, 1, 3][i], "#1d3a12"); y.restore(); } }
    const a5 = spr(t - 1.66); if (a5 > 0) { y.save(); y.translate(X + 160, Y + 68); y.scale(a5, a5); y.fillStyle = "#2b3a26"; y.beginPath(); y.arc(0, 0, 15, 0, 7); y.fill(); tx(y, "+3", 0, 1, 12, { w: 600, c: "#cfd6c8", al: "center" }); y.restore(); }
    const o = win(t, 1.5, 1.8, eo); if (o > 0) { y.save(); y.globalAlpha = o; rr(y, X + W - 132, Y + 22, 110, 36, 18); y.fillStyle = "rgba(0,0,0,.28)"; y.fill(); y.strokeStyle = "rgba(255,255,255,.12)"; y.stroke();
      y.fillStyle = LIME; y.beginPath(); y.arc(X + W - 112, Y + 40, 4.5, 0, 7); y.fill(); tx(y, "4 online", X + W - 100, Y + 41, 15, { w: 600, c: "#f0f2ec" }); y.restore(); }
    y.restore();
  });
}
function kaiCard(x: CanvasRenderingContext2D, t: number, comment: string, tf: number) {
  const k = win(t, 3.42, 3.8, eio3), X = 360, W = 560, Y = ROW_Y[3], H = lerp(RH, 404, k);
  const press = t > 5.45 ? Math.exp(-(t - 5.45) * 7) * Math.sin(Math.min(Math.PI, (t - 5.45) * 18)) : 0, glowK = t > 5.48 ? C((t - 5.48) / 0.18) : 0;
  x.save(); shadow(x, 30 * k, 12 * k, "rgba(0,0,0,.55)"); rr(x, X, Y, W, H, 12); x.fillStyle = "#1b1d1b"; x.fill(); noShadow(x);
  if (glowK > 0) { const g = x.createLinearGradient(X, Y, X, Y + H); g.addColorStop(0, "rgba(193,255,114,0)"); g.addColorStop(1, hexA(LIME, 0.14 * glowK)); x.fillStyle = g; rr(x, X, Y, W, H, 12); x.fill();
    rr(x, X + 0.5, Y + 0.5, W - 1, H - 1, 12); x.strokeStyle = hexA(LIME, 0.6 * glowK); x.lineWidth = 1.4; x.stroke(); }
  x.beginPath(); x.rect(X, Y, W, H); x.clip();
  face(x, X + 48, Y + 48, 31, 3, LIME, LIME); tx(x, "Kai", X + 96, Y + 25, 21, { w: 700 }); tx(x, "Coffee pour", X + 96, Y + 49, 16, { w: 500, c: "#e7e9e4" }); tx(x, "nooi Auto · 8 s", X + 96, Y + 71, 14.5, { w: 500, c: "#8c918a" });
  chevron(x, X + W - 38, Y + 48, 9, 1 - k, "#d8dbd5", 2.6);
  const c = win(t, 3.6, 3.9, eo); if (c > 0) {
    x.globalAlpha = c; const yy = Y + 118;
    tx(x, "Reactions", X + 24, yy, 17, { w: 600, c: "#e9ebe6" });
    const pills: [number, string][] = [[0, "9"], [1, "7"], [2, "3"]]; let px = X + 24;
    pills.forEach(([kind, n], i) => { const a = spr(t - 3.7 - i * 0.06); x.save(); x.translate(px + 29, yy + 36); x.scale(a, a); rr(x, -29, -17, 58, 34, 17); x.fillStyle = i === 0 ? "#2d5a17" : "#262826"; x.fill(); if (i === 0) { x.strokeStyle = hexA(LIME, 0.7); x.lineWidth = 1.2; x.stroke(); }
      if (kind === 0) heart(x, -10, 0, 8, "#ff4d5e"); else if (kind === 1) flame(x, -10, 0, 8); else heart(x, -10, 0, 8, "#c9223a"); tx(x, n, 6, 1, 16, { w: 700, c: "#eef0ea" }); x.restore(); px += 68; });
    x.fillStyle = "rgba(255,255,255,.08)"; x.fillRect(X, yy + 70, W, 1);
    tx(x, "Comments", X + 24, yy + 96, 17, { w: 600, c: "#e9ebe6" });
    face(x, X + 38, yy + 136, 14, 1); tx(x, "Julia", X + 62, yy + 127, 12.5, { w: 600, c: "#cfd3cb" }); tx(x, "1m ago", X + 98, yy + 127, 11, { w: 500, c: "#7d827b" }); tx(x, "This shot is perfect, no notes", X + 62, yy + 146, 15, { w: 600, c: "#f2f3ef" });
    face(x, X + 38, yy + 184, 14, 5); tx(x, "Mark", X + 62, yy + 175, 12.5, { w: 600, c: "#cfd3cb" }); tx(x, "just now", X + 100, yy + 175, 11, { w: 500, c: "#7d827b" }); const mw = tx(x, "Veo 3.1 era? ok ok", X + 62, yy + 194, 15, { w: 600, c: "#f2f3ef" }); flame(x, X + 71 + mw, yy + 193, 7);
    // the comment box
    const iy = Y + 362; face(x, X + 32, iy, 15, 6); rr(x, X + 56, iy - 19, W - 118, 38, 19); x.fillStyle = "#262826"; x.fill();
    const n = Math.round(C((tf - 3.85) / 1.2) ** 0.9 * comment.length), typed = comment.slice(0, n);
    x.save(); x.beginPath(); x.rect(X + 68, iy - 19, W - 142, 38); x.clip(); x.textBaseline = "middle"; const full = tw(x, typed, 14, 500), off = Math.max(0, full - (W - 156));
    const tw2 = tx(x, typed || "Add a comment…", X + 70 - off, iy + 1, 14, { w: 500, c: typed ? "#f3f4f0" : "#80857e" }); if (typed && blink(tf) && tf < 5.5) { x.fillStyle = "#f3f4f0"; x.fillRect(X + 71 - off + tw2, iy - 9, 1.4, 18); } x.restore();
    const bx = X + W - 34, by = iy, br = 17 * (1 - press * 0.16);
    if (glowK > 0) { const gr = x.createRadialGradient(bx, by, br * 0.6, bx, by, br * (2.6 + glowK)); gr.addColorStop(0, hexA(LIME, 0.55 * glowK)); gr.addColorStop(1, hexA(LIME, 0)); x.fillStyle = gr; x.beginPath(); x.arc(bx, by, br * 4, 0, 7); x.fill(); }
    x.fillStyle = LIME; x.beginPath(); x.arc(bx, by, br, 0, 7); x.fill(); sendArrow(x, bx, by - 0.5, br * 0.48, INK);
  }
  x.restore();
}
function world1(x: CanvasRenderingContext2D, t: number, comment: string, tf: number) {
  // the header row: you, then All · Friends · Projects (Friends slides in, then is picked)
  const fr = win(t, 0.32, 0.8, eo), pick = win(t, 0.98, 1.18, eio3);
  x.save(); face(x, 380, 120, 21, 7); let px = 412; px += pill(x, px, 120, "All", 1 - pick, 0) + 10;
  if (fr > 0) { const w = tw(x, "Friends", 17, 600) + 34, room = (w + 10) * fr, sc = lerp(0.4, 1, fr); x.save(); x.globalAlpha = C(fr * 1.5); x.translate(px + room / 2 - 5, 120); x.scale(sc, sc); pill(x, -w / 2, 0, "Friends", pick, 1 - pick); x.restore(); px += room; }
  pill(x, px, 120, "Projects", 0, 0); x.restore();
  // the library cards: fall away (and blur) once Friends is picked
  const out = win(t, 0.95, 1.42, eio3);
  layer(x, out * 10 + win(t, 0, 0.4, ei) * 0, 1 - out, (y) => { y.save(); y.translate(0, out * 90);
    libCard(y, 360, 165, "Liked videos", 0); libCard(y, 638, 165, "Your drafts", 1); libCard(y, 360, 239, "Desert city", 2); libCard(y, 638, 239, "Neon drift", 1 + 0 * 3);
    y.restore(); });
  friendsCard(x, t);
  // the list (the camera pans down to it)
  const l = win(t, 2.02, 2.36, eo); if (l <= 0) return;
  const open = win(t, 3.42, 3.8, eio3), fade = open;
  layer(x, fade * 8, l * (1 - fade * 0.92), (y) => {
    tx(y, "Creating now", 360, 318, 24, { w: 700 }); tx(y, "See all", 920, 318, 15, { w: 600, c: "#a4a9a1", al: "right" });
    for (let i = 0; i < 3; i++) row(y, ROW_Y[i], i, PEOPLE[i], 0);
    tx(y, "Recently", 360, RECENT_Y + lerp(0, 330, open), 24, { w: 700 });
  });
  layer(x, fade * 10, l * (1 - fade), (y) => {
    const R: [string, string, string, string][] = [["Maya", "Golden hour", "Nano Banana · 4 pictures", "14m ago"], ["Mark", "Rainy window", "Seedance 2.0 · 6 s", "27m ago"]];
    R.forEach((r, i) => { const Y = RECENT_Y + 34 + i * 106 + open * 330; rr(y, 360, Y, 560, RH, 12); y.fillStyle = "#181a18"; y.fill(); thumb(y, 378, Y + 17, 62, 62, 3 + i, 31);
      tx(y, r[0], 456, Y + 25, 21, { w: 700, c: "#e9ebe6" }); tx(y, r[1], 456, Y + 49, 16, { w: 500, c: "#c7cbc3" }); tx(y, r[2], 456, Y + 71, 14.5, { w: 500, c: "#7f847d" }); tx(y, r[3], 900, Y + 48, 14, { w: 500, c: "#7f847d", al: "right" }); });
  });
  if (l > 0) kaiCard(x, t, comment, tf);
}
function scene1(p: Record<string, unknown>) {
  const comment = pfx(p, "comment", "Need this look in every ad this year, an absolute masterpiece!"), w1 = pfx(p, "line1", "See what your"), hot = pfx(p, "hot", "creating."), l2 = pfx(p, "line2", "And react to it"), l3 = pfx(p, "line3", "In real-time"), brand = pfx(p, "brand", "nooi"), foot = pfx(p, "foot", "Made in nooi Studio · nooi.ai");
  return (x: CanvasRenderingContext2D, t: number, tf: number) => {
    const ui = t < 6.02, glowK = ui ? 1 : 0.65 + 0.15 * Math.sin(t);
    bg1(x, t, glowK);
    if (ui) {
      const c = camAt(CAM1, t), inK = win(t, 0, 0.4, eo), outK = win(t, 5.86, 6.02, ei);
      layer(x, (1 - inK) * 10 + outK * 6, inK * (1 - outK), (y) => { y.save(); applyCam(y, c, 1280, 720); world1(y, t, comment, tf); y.restore(); });
      return;
    }
    // ---- the words
    const ws = (s: string, t0: number, step: number, hl?: string): Word[] => s.split(/\s+/).filter(Boolean).map((w, i) => ({ s: w, t0: t0 + i * step, c: hl && w.replace(/[.,!]/g, "") === hl.replace(/[.,!]/g, "") ? LIME : undefined }));
    x.save(); const push = 1 + (t - 6) * 0.012; x.translate(640, 360); x.scale(push, push); x.translate(-640, -360);
    if (t < 7.9) {
      const W1 = ws(w1, 5.96, 0.16), faces: Word = { s: "", t0: 5.96 + W1.length * 0.16, w: 96, draw: (y, X, Y, k) => { for (let i = 0; i < 3; i++) { const a = spr((k * 0.55) - i * 0.06); y.save(); y.translate(X + 19 + i * 29, Y); y.scale(a, a); face(y, 0, 0, 18, [1, 2, 3][i], "#0b0d08"); y.restore(); } } };
      const tail = ws("are " + hot, faces.t0 + 0.14, 0.15, hot);
      kinetic(x, [...W1, faces, ...tail], t, 640, 360, 46, { out: [7.6, 7.9], spread: 0.6, dur: 0.55 });
    } else if (t < 8.7) kinetic(x, ws(l2, 7.9, 0.08, l2.split(/\s+/)[1]), t, 640, 360, 38, { out: [8.45, 8.7], spread: 0.5 });
    else if (t < 9.98) {
      const sh = win(t, 9.35, 9.7, eio3), sc = lerp(1, 0.62, sh) * (1 + (t - 8.7) * 0.03); x.save(); x.translate(640, 360); x.scale(sc, sc); x.translate(-640, -360);
      const words = ws(l3, 8.62, 0.06).map((w) => ({ ...w, c: sh > 0.5 ? LIME : undefined })); kinetic(x, words, t, 640, 360, 54, { out: [9.7, 9.98], spread: 0.45 }); x.restore();
    } else {
      // the nooi mark draws on, then the name slides out beside it
      const a = spr(t - 10.0, 9, 6), slide = win(t, 10.35, 10.75, eio3), nameW = tw(x, brand, 84, 700), mw = 150, gap = 18, total = mw + gap + nameW;
      const mx = lerp(640, 640 - total / 2 + mw / 2, slide); x.save(); x.translate(mx, 352); x.scale(0.6 + 0.4 * a, 0.6 + 0.4 * a); nooiMark(x, 0, 0, mw, LIME, win(t, 10.0, 10.45, eo)); x.restore();
      if (slide > 0) { x.save(); x.beginPath(); x.rect(mx + mw / 2 + 4, 280, nameW + gap + 30, 140); x.clip(); tx(x, brand, mx + mw / 2 + gap - (1 - slide) * (nameW * 0.6), 346, 84, { w: 700, c: "#f4f6f0" }); x.restore(); }
      x.globalAlpha = win(t, 10.0, 10.35, eo); tx(x, foot, 640, 545, 13, { w: 500, c: "#8d9389", al: "center" });
    }
    x.restore();
  };
}
function shift1(t: number, dt: number) { if (t >= 6.02) return 0; return camShift(camAt(CAM1, t - dt / 2), camAt(CAM1, t + dt / 2), 1280, 720); }


// ============ film 2 · "build it from a prompt" — a warm, cream product film (14.8 s, 16:9) ============
// photos burst out around the mark (0–1.35) → a glass prompt box over a sunset types itself, the camera pulls back over the
// landscape and the cursor sends it (1.35–3.55) → "Building…" with steps that tick (3.55–5.85) → the dashboard flies in, three
// collaborators' cursors move, cards swap (5.85–10.45) → one button alone: clicked, it turns into the finished state (10.45–14.8).
const CREAM = "#f7f1ea", ORANGE = "#e2462a", TEAL = "#1f6e6a", AMBER = "#e9a23b";
/** a flower photograph drawn as paint: a coloured ground, big soft petals, a centre, a little grain */
const FLOW: [string, string, string, string][] = [["#f4b26a", "#e8572a", "#ffd9a0", "#6b3a12"], ["#7fb6d9", "#ef5a2a", "#f9a03a", "#4a2a10"], ["#2f4a3f", "#f2f0e6", "#ffffff", "#e8c34a"], ["#f2c94c", "#f08a24", "#ffd77a", "#7a3b0a"],
  ["#d9c7b8", "#f28da0", "#ffd6de", "#8a3a4a"], ["#3e5a4a", "#f39a3c", "#ffcf7a", "#5a2a08"], ["#e7dccf", "#d9532b", "#f5a04a", "#5a1e0a"], ["#9ec6c2", "#f7e6c8", "#ffffff", "#c98a2a"]];
function flowerPic(x: CanvasRenderingContext2D, X: number, Y: number, w: number, h: number, i: number) {
  const [g0, p0, p1, c0] = FLOW[i % FLOW.length]; x.save(); x.beginPath(); x.rect(X, Y, w, h); x.clip();
  const g = x.createLinearGradient(X, Y, X + w, Y + h); g.addColorStop(0, g0); g.addColorStop(1, hexA(p0, 0.35)); x.fillStyle = g; x.fillRect(X, Y, w, h);
  const n = 2 + (i % 3);
  for (let f = 0; f < n; f++) {
    const fx = X + w * (0.25 + ((i * 37 + f * 53) % 60) / 100), fy = Y + h * (0.25 + ((i * 29 + f * 41) % 60) / 100), R = Math.min(w, h) * (0.22 + ((i + f) % 3) * 0.08), petals = 5 + ((i + f) % 4);
    for (let k = 0; k < petals; k++) { const a = (k / petals) * Math.PI * 2 + i + f; x.save(); x.translate(fx, fy); x.rotate(a);
      const pg = x.createRadialGradient(R * 0.55, 0, 0, R * 0.55, 0, R * 0.6); pg.addColorStop(0, p1); pg.addColorStop(1, p0); x.fillStyle = pg; x.beginPath(); x.ellipse(R * 0.55, 0, R * 0.55, R * 0.32, 0, 0, 7); x.fill(); x.restore(); }
    x.fillStyle = c0; x.beginPath(); x.arc(fx, fy, R * 0.16, 0, 7); x.fill();
  }
  const v = x.createRadialGradient(X + w / 2, Y + h / 2, Math.min(w, h) * 0.2, X + w / 2, Y + h / 2, Math.max(w, h) * 0.75); v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(40,20,0,.25)"); x.fillStyle = v; x.fillRect(X, Y, w, h);
  x.restore();
}
/** a glowing sunset over hazy mountains, a pale moon, a field of pink flowers */
function sunset(x: CanvasRenderingContext2D, t: number, moon: number) {
  const g = x.createLinearGradient(0, 0, 0, 720); g.addColorStop(0, "#c98a82"); g.addColorStop(0.35, "#f2a36a"); g.addColorStop(0.62, "#ffc489"); g.addColorStop(1, "#e7843d"); x.fillStyle = g; x.fillRect(-200, -200, 1680, 1120);
  const sun = x.createRadialGradient(1230, 470, 0, 1230, 470, 520); sun.addColorStop(0, "rgba(255,246,210,1)"); sun.addColorStop(0.2, "rgba(255,214,150,.7)"); sun.addColorStop(1, "rgba(255,190,120,0)"); x.fillStyle = sun; x.fillRect(-200, -200, 1680, 1120);
  if (moon > 0) { x.save(); x.globalAlpha = moon * 0.55; x.fillStyle = "#fff4e6"; x.beginPath(); x.arc(860, 230, 300, Math.PI, Math.PI * 2); x.fill(); x.restore(); }
  layer(x, 14, 1, (y) => { for (let c = 0; c < 14; c++) { const cxx = ((c * 173) % 1500) - 120 + t * 8, cyy = 40 + ((c * 71) % 260), rw = 120 + ((c * 37) % 160);
    const cg = y.createRadialGradient(cxx, cyy - 10, 0, cxx, cyy, rw); cg.addColorStop(0, c % 3 ? "rgba(255,236,214,.55)" : "rgba(255,214,190,.5)"); cg.addColorStop(1, "rgba(255,220,190,0)"); y.fillStyle = cg; y.beginPath(); y.ellipse(cxx, cyy, rw, rw * 0.38, 0, 0, 7); y.fill();
    y.fillStyle = "rgba(190,110,90,.16)"; y.beginPath(); y.ellipse(cxx + 20, cyy + rw * 0.25, rw * 0.8, rw * 0.16, 0, 0, 7); y.fill(); } });
  const hills: [string, number, number, number][] = [["#d49a86", 470, 70, 0.004], ["#b87562", 520, 55, 0.006], ["#93584a", 562, 36, 0.009]];
  for (const [col, base, amp, f] of hills) { const hg = x.createLinearGradient(0, base - amp * 2, 0, base + 120); hg.addColorStop(0, hexA(col, 1)); hg.addColorStop(1, "#7a4a3a"); x.fillStyle = hg; x.beginPath(); x.moveTo(-200, 900); for (let X = -200; X <= 1480; X += 20) x.lineTo(X, base - amp * (Math.sin(X * f + base) * 0.6 + Math.sin(X * f * 2.7 + 1) * 0.4) - (X < 400 ? (400 - X) * 0.25 : 0)); x.lineTo(1480, 900); x.fill(); }
  const fg = x.createLinearGradient(0, 590, 0, 720); fg.addColorStop(0, "#8a6a2a"); fg.addColorStop(1, "#4c3a14"); x.fillStyle = fg; x.fillRect(-200, 590, 1680, 400);
  for (let k = 0; k < 420; k++) { const fx = ((k * 97) % 1680) - 200, fy = 596 + ((k * 53) % 140) + Math.sin(k) * 6, depth = (fy - 590) / 140, r = 1.5 + ((k * 7) % 6) * depth * 1.6;
    x.fillStyle = "rgba(70,90,30,.6)"; x.fillRect(fx, fy, 1.2, 8 + depth * 18); x.fillStyle = k % 6 === 0 ? "#ffe0c4" : k % 2 ? "#f0809a" : "#e8607e"; x.beginPath(); x.ellipse(fx + Math.sin(t * 1.5 + k) * 1.5, fy, r * 1.2, r * 0.8, 0, 0, 7); x.fill(); }
  const hz = x.createLinearGradient(0, 380, 0, 600); hz.addColorStop(0, "rgba(255,220,180,0)"); hz.addColorStop(1, "rgba(255,210,170,.35)"); x.fillStyle = hz; x.fillRect(-200, 380, 1680, 220);
}
/** the brand tile: the nooi mark on a lime rounded square */
function brandTile(x: CanvasRenderingContext2D, cx: number, cy: number, s: number, k = 1) {
  x.save(); x.translate(cx, cy); x.scale(k, k); shadow(x, s * 0.25, s * 0.06, "rgba(120,60,0,.25)"); rr(x, -s / 2, -s / 2, s, s, s * 0.28); x.fillStyle = LIME; x.fill(); noShadow(x); nooiMark(x, 0, s * 0.02, s * 0.66, INK); x.restore();
}
/** a coloured collaborator's arrow cursor (tilted), with a soft shadow */
function arrow(x: CanvasRenderingContext2D, X: number, Y: number, c: string, s = 1, rot = -0.35, press = 0) {
  x.save(); x.translate(X, Y); x.rotate(rot); x.scale(s * (1 - press * 0.15), s * (1 - press * 0.15)); shadow(x, 6, 3, "rgba(0,0,0,.3)");
  x.fillStyle = c; x.beginPath(); x.moveTo(0, 0); x.lineTo(-9, 24); x.lineTo(0, 18); x.lineTo(9, 24); x.closePath(); x.fill(); noShadow(x); x.restore();
}
function glassBox(x: CanvasRenderingContext2D, X: number, Y: number, w: number, h: number, typed: string, fresh: number, chip: string, caretOn: boolean, sendK: number) {
  x.save(); shadow(x, 40, 12, "rgba(120,50,0,.18)"); rr(x, X, Y, w, h, 28); x.fillStyle = "rgba(255,240,228,.28)"; x.fill(); noShadow(x);
  rr(x, X + 1, Y + 1, w - 2, h - 2, 27); x.strokeStyle = "rgba(255,255,255,.55)"; x.lineWidth = 2; x.stroke();
  const hl = x.createLinearGradient(X, Y, X, Y + h); hl.addColorStop(0, "rgba(255,255,255,.22)"); hl.addColorStop(0.5, "rgba(255,255,255,0)"); x.fillStyle = hl; rr(x, X, Y, w, h, 28); x.fill();
  brandTile(x, X + 64, Y + 62, 54);
  const head = typed.slice(0, Math.max(0, typed.length - fresh)), tail = typed.slice(head.length);
  const w1 = tx(x, head, X + 112, Y + 62, 34, { w: 400, c: "#3a2a22" }); const w2 = tx(x, tail, X + 112 + w1, Y + 62, 34, { w: 400, c: ORANGE });
  if (caretOn) { x.fillStyle = "#3a2a22"; x.fillRect(X + 114 + w1 + w2, Y + 42, 2.5, 40); }
  // paperclip, the agent picker, the send button
  x.strokeStyle = "#4a3a30"; x.lineWidth = 2.6; x.lineCap = "round"; x.beginPath(); x.moveTo(X + 54, Y + h - 46); x.lineTo(X + 68, Y + h - 62); x.arc(X + 72, Y + h - 58, 5, -2.4, 0.7); x.lineTo(X + 58, Y + h - 38); x.arc(X + 52, Y + h - 44, 5, 0.7, 3.9); x.stroke();
  tx(x, chip, X + 104, Y + h - 50, 24, { w: 400, c: "#3a2a22" }); chevron(x, X + 112 + tw(x, chip, 24, 400) + 18, Y + h - 50, 7, 0, "#3a2a22", 2.4);
  const sb = sendK; if (sb > 0) { x.save(); x.globalAlpha = sb; rr(x, X + w - 74, Y + h - 72, 44, 44, 10); x.fillStyle = ORANGE; x.fill(); x.strokeStyle = "#fff"; x.lineWidth = 3; x.beginPath(); x.moveTo(X + w - 52, Y + h - 40); x.lineTo(X + w - 52, Y + h - 60); x.moveTo(X + w - 60, Y + h - 52); x.lineTo(X + w - 52, Y + h - 60); x.lineTo(X + w - 44, Y + h - 52); x.stroke(); x.restore(); }
  x.restore();
}
/** a step icon (outline): db, chip, code, style, deploy */
function stepIcon(x: CanvasRenderingContext2D, cx: number, cy: number, k: number, c: string) {
  x.save(); x.strokeStyle = c; x.lineWidth = 1.8; x.lineJoin = "round";
  if (k === 0) { for (const [dx, dy] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) { x.beginPath(); x.arc(cx + dx, cy + dy, 4.2, 0, 7); x.stroke(); } }
  else if (k === 1) { rr(x, cx - 8, cy - 8, 16, 16, 3); x.stroke(); rr(x, cx - 3.5, cy - 3.5, 7, 7, 1); x.stroke(); for (const d of [-4, 0, 4]) { x.beginPath(); x.moveTo(cx + d, cy - 11); x.lineTo(cx + d, cy - 8); x.moveTo(cx + d, cy + 8); x.lineTo(cx + d, cy + 11); x.moveTo(cx - 11, cy + d); x.lineTo(cx - 8, cy + d); x.moveTo(cx + 8, cy + d); x.lineTo(cx + 11, cy + d); x.stroke(); } }
  else if (k === 2) { rr(x, cx - 7, cy - 9, 14, 18, 2); x.stroke(); tx(x, "{ }", cx, cy + 1, 7, { w: 700, c, al: "center" }); }
  else if (k === 3) { rr(x, cx - 7, cy - 9, 14, 18, 2); x.stroke(); x.beginPath(); x.moveTo(cx - 3, cy - 2); x.lineTo(cx + 3, cy - 2); x.moveTo(cx - 3, cy + 2); x.lineTo(cx + 2, cy + 2); x.stroke(); }
  else { rr(x, cx - 8, cy - 8, 16, 16, 2); x.stroke(); x.beginPath(); x.moveTo(cx - 3, cy + 3); x.lineTo(cx + 4, cy - 4); x.moveTo(cx - 3, cy - 2); x.lineTo(cx - 3, cy + 3); x.lineTo(cx + 2, cy + 3); x.stroke(); }
  x.restore();
}
const STEPS2 = ["Writing the script & shot list", "Generating the scenes with Seedance 2.0", "Adding the voice-over & music", "Colour grading & captions", "Exporting 4K for TikTok and Reels"];
/** the dashboard window: top bar, side rail, four stat cards, a chart, platforms; hover/swap states by time */
function dashboard(x: CanvasRenderingContext2D, t: number, cta: string) {
  const X = 140, Y = 60, W = 1000, H = 600; // the window
  const g = x.createLinearGradient(X, Y, X + W, Y + H); g.addColorStop(0, "#e8461f"); g.addColorStop(0.45, "#ef8a4e"); g.addColorStop(0.75, "#f2b273"); g.addColorStop(1, "#e7a24a"); x.fillStyle = g; rr(x, X, Y, W, H, 6); x.fill();
  const tg = x.createRadialGradient(X + 80, Y + H, 0, X + 80, Y + H, 520); tg.addColorStop(0, "rgba(31,110,106,.75)"); tg.addColorStop(1, "rgba(31,110,106,0)"); x.fillStyle = tg; rr(x, X, Y, W, H, 6); x.fill();
  x.save(); rr(x, X, Y, W, H, 6); x.clip();
  x.fillStyle = "rgba(60,30,20,.5)"; x.fillRect(X, Y, W, 34); brandTile(x, X + 22, Y + 17, 18); x.strokeStyle = "rgba(255,255,255,.8)"; x.lineWidth = 1.6; x.beginPath(); x.arc(X + W - 52, Y + 17, 7, 0, 7); x.stroke(); x.beginPath(); x.arc(X + W - 26, Y + 17, 7, 0, 7); x.stroke();
  rr(x, X + 16, Y + 52, 34, H - 90, 17); x.fillStyle = "rgba(55,40,32,.85)"; x.fill(); for (let i = 0; i < 6; i++) { x.strokeStyle = "rgba(255,255,255,.75)"; x.lineWidth = 1.4; rr(x, X + 27, Y + 96 + i * 30, 12, 12, 3); x.stroke(); }
  const fly = (i: number) => win(t, 5.7 + i * 0.07, 6.15 + i * 0.07, eo);
  const stats: [string, string, string][] = [["Views", "721K", "+11.0%"], ["Videos made", "367", "+3.2%"], ["New fans", "1,156", "+15.0%"], ["Watch hours", "239K", "+6.08%"]];
  const swap = win(t, 7.7, 8.15, eio3);
  stats.forEach((st, i) => {
    let slot = i; if (i === 0) slot = lerp(0, 1, swap); if (i === 1) slot = lerp(1, 0, swap);
    const cx = X + 90 + slot * 170, cy = Y + 70, k = fly(i), hover = i === 1 ? win(t, 7.05, 7.3, eo) : 0;
    x.save(); x.globalAlpha = C(k * 2); x.translate(cx + 80, cy + 40); x.scale(lerp(0.7, 1, k), lerp(0.7, 1, k)); x.translate(-80, -40);
    rr(x, 0, 0, 160, 80, 10); x.fillStyle = k < 0.4 ? ORANGE : hover > 0.5 ? "#1c1714" : "rgba(58,40,32,.88)"; x.fill();
    if (k > 0.4) { tx(x, st[0], 14, 22, 12, { w: 500, c: "#efe3d8" }); tx(x, st[1], 14, 52, 22, { w: 600, c: "#fff" }); tx(x, st[2], 92, 54, 10, { w: 500, c: i === 2 ? "#ff9b7a" : "#9be37a" }); }
    x.restore(); });
  // the chart card
  const k5 = fly(4); x.save(); x.globalAlpha = C(k5 * 2); rr(x, X + 90, Y + 172, 520, 260, 10); x.fillStyle = k5 < 0.4 ? ORANGE : "rgba(58,40,32,.9)"; x.fill();
  if (k5 > 0.4) { ["Total views", "Total videos", "Engagement"].forEach((s2, i) => tx(x, s2, X + 106 + i * 96, Y + 194, 11, { w: 500, c: "#efe3d8" })); tx(x, "● This week   ● Last week", X + 470, Y + 194, 10, { w: 500, c: "#d8c8bc" });
    for (let i = 0; i < 4; i++) { x.fillStyle = "rgba(255,255,255,.12)"; x.fillRect(X + 130, Y + 236 + i * 44, 460, 1); tx(x, ["30M", "20M", "10M", "0"][i], X + 104, Y + 236 + i * 44, 9, { w: 500, c: "#cdbdb0" }); }
    const draw = win(t, 6.3, 7.1, eio3);
    for (const [col, ph, amp] of [["#ffffff", 0, 30], [ORANGE, 2.4, 26]] as [string, number, number][]) { x.strokeStyle = col; x.lineWidth = 3; x.beginPath();
      for (let j = 0; j <= 60 * draw; j++) { const px = X + 132 + j * 7.6, py = Y + 300 + Math.sin(j / 9 + ph) * amp - j * 0.5; if (j) x.lineTo(px, py); else x.moveTo(px, py); } x.stroke(); }
    ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul"].forEach((m, i) => tx(x, m, X + 140 + i * 72, Y + 418, 9, { w: 500, c: "#cdbdb0", al: "center" })); }
  x.restore();
  // platforms
  const k6 = fly(5); x.save(); x.globalAlpha = C(k6 * 2); rr(x, X + 790, Y + 172, 150, 260, 10); x.fillStyle = k6 < 0.4 ? ORANGE : "rgba(58,40,32,.9)"; x.fill();
  if (k6 > 0.4) { tx(x, "Views by platform", X + 804, Y + 196, 11, { w: 600, c: "#fff" }); ["TikTok", "YouTube", "Instagram", "Snapchat", "X", "LinkedIn"].forEach((n, i) => { tx(x, n, X + 804, Y + 228 + i * 30, 10.5, { w: 500, c: "#efe3d8" }); rr(x, X + 870, Y + 226 + i * 30, 52 - i * 5, 4, 2); x.fillStyle = "#fff"; x.fill(); }); }
  x.restore();
  // new widgets after the swap: the call-to-action button, a sparkline, a gallery, a little bar chart
  const nw = win(t, 8.0, 8.4, eo);
  if (nw > 0) { x.save(); x.globalAlpha = nw;
    x.save(); x.translate(X + 700, Y + 194); x.scale(lerp(0.7, 1, nw), lerp(0.7, 1, nw)); rr(x, -70, -20, 140, 40, 10); x.fillStyle = "#1c1714"; x.fill(); rr(x, -64, -14, 28, 28, 7); x.fillStyle = "#f4f1ee"; x.fill();
      x.strokeStyle = "#1c1714"; x.lineWidth = 2; x.beginPath(); x.moveTo(-56, 0); x.lineTo(-44, 0); x.moveTo(-49, -5); x.lineTo(-44, 0); x.lineTo(-49, 5); x.stroke(); tx(x, cta, -26, 1, 15, { w: 500, c: "#fff" }); x.restore();
    rr(x, X + 630, Y + 226, 140, 52, 10); x.fillStyle = "rgba(58,40,32,.9)"; x.fill(); tx(x, "This week", X + 642, Y + 244, 9, { w: 500, c: "#efe3d8" }); tx(x, "$232", X + 642, Y + 262, 11, { w: 700, c: "#fff" });
    x.strokeStyle = AMBER; x.lineWidth = 2; x.beginPath(); for (let j = 0; j < 40; j++) { const px = X + 690 + j * 1.9, py = Y + 252 + Math.sin(j / 3.2) * 6; if (j) x.lineTo(px, py); else x.moveTo(px, py); } x.stroke();
    rr(x, X + 630, Y + 288, 140, 144, 10); x.fillStyle = "rgba(58,40,32,.9)"; x.fill(); rr(x, X + 644, Y + 302, 28, 20, 3); x.fillStyle = "#fff"; x.fill(); tx(x, "Clips", X + 644, Y + 340, 11, { w: 600, c: "#fff" }); tx(x, "2,456", X + 644, Y + 358, 10, { w: 500, c: "#efe3d8" });
    rr(x, X + 644, Y + 392, 112, 4, 2); x.fillStyle = "rgba(255,255,255,.3)"; x.fill(); x.fillStyle = "#fff"; x.beginPath(); x.arc(X + 688, Y + 394, 5, 0, 7); x.fill();
    rr(x, X + 600, Y + 66, 70, 86, 10); x.fillStyle = "rgba(58,40,32,.9)"; x.fill(); rr(x, X + 612, Y + 76, 20, 66, 5); x.fillStyle = ORANGE; x.fill(); rr(x, X + 638, Y + 84, 20, 58, 5); x.fillStyle = TEAL; x.fill();
    x.restore(); }
  x.restore();
}
const CTA2 = { x: 840, y: 254 };   // the button's centre in the dashboard
function scene2(p: Record<string, unknown>) {
  const prompt = pfx(p, "prompt", "Create a launch video for my brand"), brief = pfx(p, "brief", "Make a 30-second launch film for our new app, bold and warm"), cta = pfx(p, "cta", "Generate"), done = pfx(p, "done", "Published"), chip = pfx(p, "chip", "nooi Auto");
  return (x: CanvasRenderingContext2D, t: number, tf: number) => {
    if (t < 1.38) { // ---- photos burst around the mark
      x.fillStyle = CREAM; x.fillRect(0, 0, 1280, 720); const push = 1 + 0.9 * ei(C((t - 0.3) / 1.1)) + t * 0.05; x.save(); x.translate(640, 360); x.scale(push, push); x.translate(-640, -360);
      const N = 12; for (let i = 0; i < N; i++) {
        const a = (i / N) * Math.PI * 2 + 0.3, rad = 260 + (i % 3) * 60, burst = eo(C((t - 0.26 - (i % 4) * 0.03) / 0.36)), drift = C(t - 0.3, 0, 2) * 40;
        const px = lerp(560 + i * 7, 640 + Math.cos(a) * (rad + drift), burst), py = lerp(410 - i * 4, 352 + Math.sin(a) * (rad * 0.66 + drift * 0.5), burst);
        const w = lerp(120, 190 + (i % 3) * 36, burst), h = w * 0.86, depthBlur = (i % 3 === 2 ? 4 : 0) * burst;
        layer(x, depthBlur, 1, (y) => { y.save(); shadow(y, 14, 6, "rgba(80,40,10,.2)"); y.fillStyle = "#fff"; y.fillRect(px - w / 2, py - h / 2, w, h); noShadow(y); flowerPic(y, px - w / 2, py - h / 2, w, h, i); y.restore(); });
      }
      brandTile(x, 640, 352, 150, spr(t - 0.3, 10, 6.5)); x.restore();
      const wipe = win(t, 1.26, 1.38, ei); if (wipe > 0) { x.fillStyle = hexA("#ffffff", wipe); x.fillRect(0, 0, 1280, 720); }
      return;
    }
    if (t < 3.56) { // ---- the prompt over a sunset
      const zk = win(t, 2.55, 3.1, eio), z = lerp(lerp(2.05, 2.2, win(t, 1.38, 2.55, lin)), 1, zk), cx = lerp(430, 640, zk), cy = lerp(300, 360, zk);
      x.save(); x.translate(640, 360); x.scale(z, z); x.translate(-cx, -cy); sunset(x, t, zk);
      const n = Math.round(C((tf - 1.5) / 1.55) * prompt.length), typed = prompt.slice(0, n), fresh = Math.min(n, Math.max(0, Math.round(3 - ((tf - 1.5) % 0.2) * 0)));
      const clickT = 3.32, press = t > clickT ? Math.exp(-(t - clickT) * 10) : 0;
      glassBox(x, 230, 230, 820, 230, typed, n < prompt.length ? fresh : 0, chip, blink(tf) && tf < clickT, win(t, 2.7, 2.95, eo));
      if (t > 2.95) { const cp = [lerp(1200, 1000, win(t, 2.95, clickT, eio3)), lerp(620, 410, win(t, 2.95, clickT, eio3))]; x.save(); x.translate(cp[0], cp[1]); x.scale(1 - press * 0.2, 1 - press * 0.2); shadow(x, 4, 2, "rgba(0,0,0,.35)");
        x.fillStyle = "#111"; x.beginPath(); x.moveTo(0, 0); x.lineTo(0, 26); x.lineTo(7, 19); x.lineTo(12, 30); x.lineTo(16, 28); x.lineTo(11, 17); x.lineTo(20, 17); x.closePath(); x.fill(); noShadow(x); x.strokeStyle = "#fff"; x.lineWidth = 1.5; x.stroke(); x.restore(); }
      x.restore();
      const wipe = win(t, 3.46, 3.56, ei); if (wipe > 0) { x.fillStyle = hexA(CREAM, wipe); x.fillRect(0, 0, 1280, 720); }
      return;
    }
    if (t < 5.86) { // ---- "Building…"
      x.fillStyle = CREAM; x.fillRect(0, 0, 1280, 720); const out = win(t, 5.5, 5.86, eio3), zk = win(t, 3.6, 4.05, eio3), z = lerp(1.3, 1, zk) * (1 + (t - 3.56) * 0.012);
      x.save(); x.translate(out * 1400, 0); x.translate(640, 360); x.scale(z, z); x.translate(-lerp(560, 640, zk), -lerp(220, 360, zk));
      const b = spr(t - 3.56, 9, 6); x.save(); x.globalAlpha = C(b * 2); x.translate(915, 118); x.scale(lerp(0.9, 1, b), lerp(0.9, 1, b)); shadow(x, 30, 12, "rgba(0,0,0,.25)"); rr(x, -290, -66, 580, 132, 26); x.fillStyle = "#2b2726"; x.fill(); noShadow(x);
      const words = brief.split(" "); let line = "", lines: string[] = []; for (const w of words) { if (tw(x, line + " " + w, 26, 500) > 520 && line) { lines.push(line); line = w; } else line = line ? line + " " + w : w; } lines.push(line);
      lines.slice(0, 2).forEach((l, i) => tx(x, l, -258, -18 + i * 38, 26, { w: 500, c: "#f3efe9" })); x.restore();
      const by = 250; brandTile(x, 252, by, 66, spr(t - 3.6)); const dots = ".".repeat(1 + (Math.floor(tf * 3) % 3)); tx(x, "Building" + dots, 306, by + 3, 52, { w: 500, c: win(t, 4.2, 4.5, lin) > 0.5 ? "#2e2724" : ORANGE });
      STEPS2.forEach((s2, i) => { const t0 = 4.15 + i * 0.28, k = eo(C((t - t0) / 0.3)); if (k <= 0) return; const yy = by + 104 + i * 66, cur = t < t0 + 0.28 || i === STEPS2.length - 1;
        x.save(); x.globalAlpha = k; x.translate(0, (1 - k) * 18); x.save(); x.translate(272, yy); x.scale(1.45, 1.45); stepIcon(x, 0, 0, i, "#3a302b"); x.restore(); tx(x, s2, 306, yy + 2, 33, { w: 400, c: cur ? ORANGE : "#2e2724" }); x.restore(); });
      x.restore();
      const peek = win(t, 4.0, 5.45, eio3) * 46; if (peek > 0 && out <= 0) { const g = x.createLinearGradient(0, 0, 0, 720); g.addColorStop(0, "#e8461f"); g.addColorStop(0.6, "#f2a85a"); g.addColorStop(1, "#4f7a63"); x.fillStyle = g; x.fillRect(0, 0, peek, 720); }
      if (out > 0) { x.save(); x.translate(-1280 + out * 1280, 0); const g = x.createLinearGradient(0, 0, 1280, 720); g.addColorStop(0, "#e8461f"); g.addColorStop(1, "#f2b273"); x.fillStyle = g; x.fillRect(0, 0, 1280, 720); x.restore(); }
      return;
    }
    if (t < 10.46) { // ---- the dashboard, three cursors, then the dive onto the button
      x.fillStyle = "#f8f6f1"; x.fillRect(0, 0, 1280, 720);
      const zIn = lerp(1.75, 1, win(t, 5.86, 6.5, eio3)), dive = win(t, 8.55, 9.15, eio), z = lerp(zIn, 3.4, dive), cx = lerp(lerp(560, 640, win(t, 5.86, 6.5, eio3)), CTA2.x + 30, dive), cy = lerp(lerp(250, 360, win(t, 5.86, 6.5, eio3)), CTA2.y + 20, dive);
      const drift = (t - 9.15) > 0 ? (t - 9.15) * 0.06 : 0;
      x.save(); x.translate(640, 360); x.scale(z * (1 + drift), z * (1 + drift)); x.translate(-cx, -cy); dashboard(x, t, cta);
      const cur: [string, number, number, number, number][] = [[TEAL, 820, 600, 470, 140], [ORANGE, 520, 660, 600, 240], [AMBER, 980, 650, 1080, 300]];
      cur.forEach(([c, x0, y0, x1, y1], i) => { const k = win(t, 6.3 + i * 0.15, 7.0 + i * 0.2, eio3), wob = Math.sin(t * 2 + i) * 6; const ax = lerp(x0, x1, k) + wob, ay = lerp(y0, y1, k) + Math.cos(t * 1.7 + i) * 5;
        const tx2 = i === 1 ? lerp(ax, CTA2.x + 16, win(t, 8.2, 8.7, eio3)) : ax, ty2 = i === 1 ? lerp(ay, CTA2.y - 30, win(t, 8.2, 8.7, eio3)) : ay; arrow(x, tx2, ty2, c, 1.1, i === 1 ? 2.6 : -0.4); });
      x.restore(); return;
    }
    // ---- the button alone: the cursor clicks it and it becomes the finished state
    x.fillStyle = CREAM; x.fillRect(0, 0, 1280, 720);
    const clickT = 12.25, press = t > clickT ? Math.exp(-(t - clickT) * 9) * Math.sin(C((t - clickT) * 14) * Math.PI) : 0, flip = win(t, clickT + 0.05, clickT + 0.55, eio3), hold = win(t, 10.46, 10.9, eo);
    const bx = 640, by = 360, sc = lerp(1.25, 1, hold) * (1 - press * 0.06); x.save(); x.translate(bx, by); x.scale(sc, sc);
    const w = 370, h = 124; shadow(x, 24, 10, "rgba(80,40,10,.15)"); rr(x, -w / 2, -h / 2, w, h, 28);
    if (flip < 1) { x.fillStyle = "#1c1714"; x.fill(); }
    if (flip > 0) { x.save(); rr(x, -w / 2, -h / 2, w, h, 28); x.clip(); x.globalAlpha = flip; const ph = t * 0.6, g = x.createLinearGradient(-w / 2 + Math.cos(ph) * 60, -h / 2, w / 2, h / 2 + Math.sin(ph) * 30); g.addColorStop(0, TEAL); g.addColorStop(0.5, "#c06a2a"); g.addColorStop(1, AMBER); x.fillStyle = g; x.fillRect(-w / 2, -h / 2, w, h);
      const sh = x.createRadialGradient(-40 + Math.sin(ph * 1.3) * 80, -10, 0, -40, 0, 140); sh.addColorStop(0, "rgba(255,110,60,.55)"); sh.addColorStop(1, "rgba(255,110,60,0)"); x.fillStyle = sh; x.fillRect(-w / 2, -h / 2, w, h); x.restore(); }
    noShadow(x);
    const ax2 = lerp(-w / 2 + 60, w / 2 - 60, flip); rr(x, ax2 - 44, -44, 88, 88, 20); x.fillStyle = "#f4f1ee"; x.fill(); x.strokeStyle = "#1c1714"; x.lineWidth = 4.6; x.lineCap = "round"; x.beginPath(); x.moveTo(ax2 - 18, 0); x.lineTo(ax2 + 17, 0); x.moveTo(ax2 + 4, -13); x.lineTo(ax2 + 17, 0); x.lineTo(ax2 + 4, 13); x.stroke();
    const lbl = flip < 0.5 ? cta : done; x.save(); x.globalAlpha = Math.abs(flip - 0.5) * 2; tx(x, lbl, flip < 0.5 ? -w / 2 + 126 : -w / 2 + 40, 3, 44, { w: 400, c: "#fff" }); x.restore(); x.restore();
    const pIn = win(t, 10.7, clickT - 0.05, eio3), pOut = win(t, clickT + 0.6, clickT + 1.4, eio3); const cpx = lerp(lerp(900, bx - 90, pIn), 1190, pOut), cpy = lerp(lerp(230, by + 26, pIn), 320, pOut);
    arrow(x, cpx, cpy, ORANGE, 2.3, lerp(lerp(0.4, -0.6, pIn), 0.9, pOut), press);
  };
}
function shift2(t: number, dt: number) {
  const a = t - dt / 2, b = t + dt / 2; const zz = (q: number) => q < 1.38 ? 1 + q * 0.12 : q < 3.56 ? lerp(lerp(2.05, 2.2, win(q, 1.38, 2.55, lin)), 1, win(q, 2.55, 3.1, eio)) : q < 5.86 ? lerp(1.3, 1, win(q, 3.6, 4.05, eio3)) : q < 10.46 ? lerp(lerp(1.75, 1, win(q, 5.86, 6.5, eio3)), 3.4, win(q, 8.55, 9.15, eio)) : 1;
  const out = (q: number) => q > 5.5 && q < 5.86 ? win(q, 5.5, 5.86, eio3) * 1400 : 0;
  return Math.abs(zz(b) - zz(a)) * 640 + Math.abs(out(b) - out(a)) + (t > 1.38 && t < 3.56 ? Math.abs(win(b, 2.55, 3.1, eio) - win(a, 2.55, 3.1, eio)) * 900 : 0) + (t > 0.1 && t < 0.6 ? 14 : 0);
}


// ============ film 3 · "meet your creative studio" — a light, glassy assistant film (20.6 s, 16:9 in a tall frame) ============
// a card rises in 3D under the name (0–1.55) → the camera flies into the prompt and its answers (1.55–3.35) → "Meet ✦ nooi can do it
// all." (3.35–6.0) → a glass app tile, then "Claude & ChatGPT connected" with a selection box (6.0–9.0) → "Powerful image/video
// generation" with pictures floating over a soft rainbow (9.0–12.6) → "in the palm of your hand." and a phone that listens
// (12.6–15.0) → Create · Edit · Publish (15.0–19.3) → "With nooi".
const GREYBG = (x: CanvasRenderingContext2D, t: number) => {
  const g = x.createLinearGradient(0, 0, 1280, 720); g.addColorStop(0, "#e9e9e9"); g.addColorStop(0.5, "#f6f6f6"); g.addColorStop(1, "#dedede"); x.fillStyle = g; x.fillRect(0, 0, 1280, 720);
  for (const [bx, by, r] of [[300 + Math.sin(t * 0.4) * 80, 140, 420], [980, 560 + Math.cos(t * 0.3) * 40, 380]] as number[][]) { const w = x.createRadialGradient(bx, by, 0, bx, by, r); w.addColorStop(0, "rgba(255,255,255,.85)"); w.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = w; x.fillRect(0, 0, 1280, 720); }
};
/** soft rainbow light rising from the bottom (red, yellow, green, blue, violet) */
function rainbow(x: CanvasRenderingContext2D, t: number, k: number, y0 = 720) {
  if (k <= 0) return; layer(x, 60, k, (y) => { const cs = ["#ff7a7a", "#ffd36a", "#7ee08a", "#7aa8ff", "#c79bff"]; cs.forEach((c, i) => { const cx = 120 + i * 260 + Math.sin(t * 0.6 + i) * 60, cy = y0 + 40 - Math.cos(t * 0.5 + i * 2) * 30;
    const g = y.createRadialGradient(cx, cy, 0, cx, cy, 300); g.addColorStop(0, hexA(c, 0.9)); g.addColorStop(1, hexA(c, 0)); y.fillStyle = g; y.fillRect(cx - 320, cy - 320, 640, 640); }); });
}
/** a rainbow edge glow around a rounded shape */
function rainbowEdge(y: CanvasRenderingContext2D, X: number, Y: number, w: number, h: number, r: number, a: number) {
  const g = y.createLinearGradient(X, Y + h, X + w, Y); g.addColorStop(0, "#8be04a"); g.addColorStop(0.3, "#ffe14a"); g.addColorStop(0.55, "#ff8a8a"); g.addColorStop(0.8, "#b48cff"); g.addColorStop(1, "#6aa8ff");
  y.save(); y.shadowColor = "rgba(255,200,120,.8)"; y.shadowBlur = 24; rr(y, X, Y, w, h, r); y.strokeStyle = g; y.globalAlpha = a; y.lineWidth = 6; y.stroke(); y.restore();
}
/** a painted picture for the "generation" wall: a scene in a few soft layers */
const SCENES3: [string, string, string, string, number][] = [["#bfe3ff", "#ffffff", "#6c8aa8", "#e9f2f8", 0], ["#ffb36a", "#fff0c8", "#c0703a", "#7a3b1a", 1], ["#0e1a40", "#ff4fd8", "#2b1a5a", "#00e1ff", 2], ["#9ad7a0", "#f6ffe0", "#3d7a4a", "#1f4a2a", 1], ["#ffd3c2", "#fff", "#e07a8a", "#8a3a5a", 0], ["#203a4a", "#ffc46a", "#0e1e28", "#ff7a3a", 2]];
function photo3(x: CanvasRenderingContext2D, X: number, Y: number, w: number, h: number, i: number) {
  const [sky, light, far, near, kind] = SCENES3[i % SCENES3.length]; x.save(); rr(x, X, Y, w, h, 14); x.clip();
  const g = x.createLinearGradient(X, Y, X, Y + h); g.addColorStop(0, sky); g.addColorStop(0.6, light); g.addColorStop(1, near); x.fillStyle = g; x.fillRect(X, Y, w, h);
  if (kind === 0) { x.fillStyle = far; x.beginPath(); x.moveTo(X, Y + h * 0.62); for (let k = 0; k <= 8; k++) x.lineTo(X + (w * k) / 8, Y + h * (0.3 + (k % 2) * 0.18 + Math.sin(k + i) * 0.05)); x.lineTo(X + w, Y + h * 0.62); x.fill();
    x.fillStyle = "#fff"; x.beginPath(); for (let k = 0; k <= 8; k += 2) { const px = X + (w * k) / 8, py = Y + h * (0.3 + Math.sin(k + i) * 0.05); x.moveTo(px - w * 0.05, py + h * 0.08); x.lineTo(px, py); x.lineTo(px + w * 0.05, py + h * 0.08); } x.fill();
    x.fillStyle = hexA("#5aa0d0", 0.8); x.fillRect(X, Y + h * 0.66, w, h * 0.2); for (let k = 0; k < 6; k++) { x.fillStyle = ["#d94a3a", "#e9b44a", "#ffffff", "#4a7ad9"][k % 4]; x.fillRect(X + w * (0.1 + k * 0.13), Y + h * 0.58, w * 0.07, h * 0.08); } }
  else if (kind === 1) { x.fillStyle = hexA(light, 0.9); x.beginPath(); x.arc(X + w * 0.7, Y + h * 0.4, h * 0.16, 0, 7); x.fill(); for (let k = 0; k < 3; k++) { x.fillStyle = [far, near, hexA(near, 0.9)][k]; x.beginPath(); x.moveTo(X, Y + h); for (let j = 0; j <= 10; j++) x.lineTo(X + (w * j) / 10, Y + h * (0.55 + k * 0.12) + Math.sin(j * 0.9 + k * 2 + i) * h * 0.06); x.lineTo(X + w, Y + h); x.fill(); } }
  else { for (let k = 0; k < 9; k++) { const bw = w * (0.06 + (k % 3) * 0.04), bh = h * (0.3 + ((k * 37) % 50) / 100); x.fillStyle = k % 2 ? far : "#120a2a"; x.fillRect(X + (w * k) / 9, Y + h - bh, bw, bh); for (let j = 0; j < 6; j++) { x.fillStyle = j % 2 ? light : near; x.fillRect(X + (w * k) / 9 + bw * 0.3, Y + h - bh + 8 + j * 12, bw * 0.3, 3); } } }
  const v = x.createLinearGradient(X, Y, X, Y + h); v.addColorStop(0, "rgba(255,255,255,.12)"); v.addColorStop(1, "rgba(0,0,0,.18)"); x.fillStyle = v; x.fillRect(X, Y, w, h); x.restore();
  x.save(); rr(x, X, Y, w, h, 14); x.strokeStyle = "rgba(255,255,255,.7)"; x.lineWidth = 2; x.stroke(); x.restore();
}
/** one word in a line: blur-in, rising, with an optional depth (smaller and lower = further back) */
function wordIn(x: CanvasRenderingContext2D, s: string, X: number, Y: number, px: number, t0: number, t: number, o: { c?: string | CanvasGradient; w?: number; out?: number; depth?: number; al?: CanvasTextAlign } = {}) {
  const k = C((t - t0) / 0.5), e = eo(k), out = o.out != null ? C((t - o.out) / 0.4) : 0; if (k <= 0 || out >= 1) return 0;
  let w = 0; layer(x, (1 - e) * 10 + out * 10, C(k * 2.2) * (1 - out), (y) => { y.save(); y.translate(0, (1 - e) * 14); fntw(y); w = tx(y, s, X, Y, px * (o.depth ?? 1), { w: o.w ?? 500, c: (o.c as string) ?? "#3b3d40", al: o.al }); y.restore(); });
  return w;
}
const fntw = (_y: CanvasRenderingContext2D) => {};
function scene3(p: Record<string, unknown>) {
  const brand = pfx(p, "brand", "nooi"), hi = pfx(p, "hi", "Hi Sara"), ask = pfx(p, "ask", "What are we making today?"), joined = pfx(p, "joined", "Claude & ChatGPT"), w3 = pfx(p, "words", "Create · Edit · Publish").split(/[·|,]/).map((q) => q.trim()).filter(Boolean);
  return (x: CanvasRenderingContext2D, t: number, tf: number) => {
    GREYBG(x, t);
    if (t < 3.35) {
      // ---- the name settles, the card rises in 3D; then the camera dives through it
      const dive = win(t, 1.45, 1.8, ei), cardA = 1 - win(t, 1.6, 1.8, lin);
      if (cardA > 0) layer(x, dive * 18, cardA, (L) => { L.save(); const z = 1 + dive * 1.6; L.translate(640, 360); L.scale(z, z); L.translate(-lerp(640, 420, dive), -lerp(360, 560, dive));
        const nk = win(t, 0, 0.85, eio3); layer(L, (1 - nk) * 14, C(nk * 2.5), (y) => { y.save(); y.translate(lerp(560, 640, nk), lerp(330, 92, nk)); y.rotate((1 - nk) * 0.12); y.scale(lerp(2.4, 1, nk), lerp(2.4, 1, nk)); const w = tw(y, brand, 64, 700); tx(y, brand, -18, 0, 64, { w: 700, c: "#2c2e31", al: "center" }); sparkle(y, w / 2 + 2, -16, 17); y.restore(); });
        const sub = "Your creative studio".split(" "); let sx = 640 - tw(L, "Your creative studio", 36, 500) / 2; sub.forEach((wd, i) => { const ww = wordIn(L, wd, sx, 158, 36, 0.4 + i * 0.13, t, { c: "#4a4c50", depth: i === 0 ? 1 : 0.96 }); sx += (ww || tw(L, wd, 36, 500)) + 10; });
        const rise = win(t, 0.0, 0.95, eo), ang = lerp(0.95, 0.5, rise);
        tilt(L, 80, lerp(560, 230, rise), 1120, 640, ang, (y) => {
          rr(y, 0, 0, 1120, 640, 70); y.fillStyle = "#f3f3f3"; y.fill(); rainbowEdge(y, 4, 4, 1112, 632, 66, 1);
          sparkle(y, 84, 120, 16); const h0 = hi.split(" ")[0]; tx(y, h0, 116, 120, 34, { w: 500, c: "#2c2e31" }); tx(y, hi.split(" ").slice(1).join(" "), 116 + tw(y, h0, 34, 500) + 14, 120, 34, { w: 400, c: "#55585c" });
          tx(y, ask, 70, 190, 46, { w: 700, c: "#26282b" });
          y.save(); shadow(y, 26, 8, "rgba(0,0,0,.08)"); rr(y, 50, 270, 1020, 330, 80); y.fillStyle = "#fbfbfb"; y.fill(); y.restore();
          tx(y, "Ask " + brand, 130, 350, 40, { w: 500, c: "#55585c" }); tx(y, "+", 110, 460, 40, { w: 300, c: "#55585c" }); tx(y, "Tools", 250, 460, 28, { w: 400, c: "#55585c" }); tx(y, "Fast ⌄", 790, 540, 26, { w: 500, c: "#55585c" });
        });
        L.restore(); });
      // the prompt pill (we are inside it now), its answers, then the send button glows and the camera pushes onto it
      const pk = win(t, 1.62, 1.9, eo);
      if (pk > 0) layer(x, (1 - pk) * 12, pk, (y) => { const zz = 1 + win(t, 2.5, 3.05, eio) * 1.15, fx = lerp(640, 920, win(t, 2.5, 3.05, eio)), fy = lerp(360, 150, win(t, 2.5, 3.05, eio));
        y.save(); y.translate(640, 360); y.scale(zz * lerp(1.25, 1, pk), zz * lerp(1.25, 1, pk)); y.translate(-fx, -fy);
        sparkle(y, 175, 105, 30); y.save(); shadow(y, 40, 12, "rgba(0,0,0,.12)"); rr(y, 225, 25, 800, 160, 80); y.fillStyle = "#f9f9f9"; y.fill(); y.restore(); rr(y, 225, 25, 800, 160, 80); y.strokeStyle = "rgba(255,255,255,.95)"; y.lineWidth = 3; y.stroke();
        const typed = ("Ask " + brand).slice(0, Math.round(C((tf - 1.75) / 0.35) * (4 + brand.length))); layer(y, win(t, 2.05, 2.3, lin) * 7, 1, (z) => tx(z, typed, 290, 107, 52, { w: 500, c: "#37393c" }));
        const glow = win(t, 2.55, 2.9, eo); if (glow > 0) { const gr = y.createRadialGradient(925, 105, 10, 925, 105, 120); gr.addColorStop(0, hexA("#47b4ff", 0.9 * glow)); gr.addColorStop(1, "rgba(71,180,255,0)"); y.fillStyle = gr; y.beginPath(); y.arc(925, 105, 120, 0, 7); y.fill(); y.fillStyle = "#fff"; y.beginPath(); y.arc(925, 105, 44 * glow, 0, 7); y.fill(); }
        y.fillStyle = "#111"; y.beginPath(); y.moveTo(908, 105); y.lineTo(942, 84); y.lineTo(942, 126); y.closePath(); y.fill();
        const ans = win(t, 1.95, 2.3, eo) * (1 - win(t, 2.55, 2.85, lin)); if (ans > 0) { y.save(); y.globalAlpha *= ans; y.translate(0, (1 - ans) * 60);
          ([[300, 360, "Storyboard", "Six shots for a coffee ad, in warm light.", "Shot 1: steam over the cup, a slow push-in."], [240, 515, "Deep dive", "A voice-over in Najdi Arabic, calm and close.", ""]] as [number, number, string, string, string][]).forEach(([xx, yy, ttl, l1, l2]) => {
            y.save(); shadow(y, 30, 8, "rgba(0,0,0,.1)"); rr(y, xx, yy - 70, 830, 200, 30); y.fillStyle = "rgba(250,250,250,.95)"; y.fill(); y.restore();
            tx(y, ttl, xx + 44, yy - 20, 40, { w: 500, c: "#3b3d40" }); y.fillStyle = "#555"; y.fillRect(xx + 76, yy + 12, 3, 76); tx(y, l1, xx + 96, yy + 30, 28, { w: 400, c: "#55585c" }); if (l2) tx(y, l2, xx + 96, yy + 76, 28, { w: 400, c: "#55585c" }); });
          y.restore(); }
        y.restore(); });
      rainbow(x, t, win(t, 1.55, 1.8, eo) * (1 - win(t, 2.4, 2.8, lin)) * 0.85, 760);
      return;
    }
    if (t < 6.02) { // ---- "Meet ✦ nooi can do it all."
      const track = win(t, 4.5, 5.2, eio3) * 90, push = 1 + 0.4 * win(t, 3.7, 4.6, eio3) * (1 - win(t, 4.7, 5.25, eio3)), out = 5.6;
      x.save(); x.translate(640, 360); x.scale(push, push); x.translate(-640 - track, -360); const Y = 360;
      wordIn(x, "Ask " + brand, 160, Y, 44, 3.0, t, { c: "#a2a4a8", out: 3.45 });
      let X = 330; const w1 = wordIn(x, "Meet", X, Y, 56, 3.26, t, { c: "#4a4c50", out: 4.8 }); X += (w1 || 125) + 22;
      const sk = win(t, 3.36, 3.66, eo); if (sk > 0) { x.save(); x.globalAlpha = 1 - C((t - out) / 0.4); const gl = x.createRadialGradient(X + 22, Y, 0, X + 22, Y, 70 * sk * (1 - win(t, 3.9, 4.4, lin) * 0.7)); gl.addColorStop(0, "rgba(120,190,255,.6)"); gl.addColorStop(1, "rgba(120,190,255,0)"); x.fillStyle = gl; x.beginPath(); x.arc(X + 22, Y, 70, 0, 7); x.fill(); sparkle(x, X + 22, Y, 24 * spr(t - 3.36)); x.restore(); } X += 62;
      const w2 = wordIn(x, brand, X, Y, 64, 3.45, t, { c: "#2c2e31", out, w: 500 }); X += (w2 || 140) + 18;
      ["can", "do", "it", "all."].forEach((wd, i) => { const ww = wordIn(x, wd, X, Y + 8 + i * 3, 42 - i * 2, 4.05 + i * 0.26, t, { c: "#55585c", out }); X += (ww || 60) + 12; });
      x.restore(); rainbow(x, t, 0.12, 790); return;
    }
    if (t < 9.0) { // ---- a glass tile of the studio's tools, then "Claude & ChatGPT connected"
      const tk = spr(t - 6.05, 9, 6), shrink = win(t, 6.9, 7.4, eio3), sz = lerp(200, 64, shrink), X0 = lerp(640, 330, shrink);
      const leave = win(t, 7.95, 8.35, eio3); x.save(); x.translate(-leave * 300, 0);
      layer(x, (1 - C(tk * 1.4)) * 10, C(tk * 1.6), (y) => { y.save(); y.translate(X0, 360); y.scale(tk, tk); shadow(y, 40, 14, "rgba(0,0,0,.14)"); rr(y, -sz / 2, -sz / 2, sz, sz, sz * 0.24); y.fillStyle = "rgba(255,255,255,.97)"; y.fill(); noShadow(y);
        const glyphs = ["#e8453c", "#f4b400", "#34a853", "#4285f4"]; glyphs.forEach((c, i) => { const a = (i / 4) * Math.PI * 2 + (1 - win(t, 6.1, 6.8, eo)) * 3, r2 = sz * 0.2; y.fillStyle = c; y.beginPath(); y.arc(Math.cos(a) * r2, Math.sin(a) * r2, sz * 0.12, 0, 7); y.fill(); }); y.restore(); });
      if (shrink > 0.3) { const w = wordIn(x, joined, X0 + 56, 362, 52, 7.05, t, { c: "#4a4c50", out: 7.95 }); wordIn(x, "connected", X0 + 76 + (w || 440), 372, 42, 7.5, t, { c: "#9a9ca0", out: 7.95 }); }
      x.restore();
      if (leave > 0) { const sx = lerp(980, 470, leave); sparkle(x, sx - 80, 362, 34 * leave); const w = wordIn(x, "connected", sx, 362, 68, 7.95, t, { c: "#3b3d40", out: 8.75 });
        const box = win(t, 8.25, 8.45, eo); if (box > 0 && t < 8.92) { x.save(); x.globalAlpha = box * (1 - win(t, 8.7, 8.9, lin)); x.setLineDash([14, 9]); x.strokeStyle = "#4a8cff"; x.lineWidth = 4; x.shadowColor = "rgba(74,140,255,.6)"; x.shadowBlur = 16; x.strokeRect(sx - 10, 312, (w || 320) + 20, 100); x.restore(); } }
      return;
    }
    if (t < 12.6) { // ---- "Powerful image / video generation" with pictures over a rainbow
      rainbow(x, t, win(t, 9.0, 9.6, eo), 700);
      const P: [number, number, number, number, number][] = [[-30, -20, 400, 270, 0], [800, -40, 350, 220, 2], [930, 300, 380, 300, 3], [40, 500, 340, 240, 1], [420, 600, 260, 180, 5]];
      P.forEach(([px, py, w, h, i], k) => { const a = win(t, 9.6 + k * 0.12, 10.1 + k * 0.12, eo), out = win(t, 12.2, 12.6, ei); if (a <= 0) return; const drift = (t - 9.6) * 8 * (k % 2 ? 1 : -1);
        layer(x, (1 - a) * 12 + out * 10, a * (1 - out), (y) => { y.save(); shadow(y, 30, 10, "rgba(0,0,0,.16)"); y.translate(px + w / 2 + drift, py + h / 2 + (1 - a) * 80); y.scale(lerp(0.8, 1, a), lerp(0.8, 1, a)); photo3(y, -w / 2, -h / 2, w, h, i); y.restore(); }); });
      wordIn(x, "Powerful", 40, 400, 96, 9.0, t, { c: "#8a8c90", out: 9.55 });
      const k = win(t, 9.6, 10.0, eo); if (k > 0) { x.save(); x.globalAlpha = 1 - win(t, 12.1, 12.5, lin); layer(x, (1 - k) * 10, k, (y) => tx(y, "Powerful", 560, 362, 52, { w: 500, c: "#2c2e31", al: "right" }));
        const roll = win(t, 10.4, 10.8, eio3); x.save(); x.beginPath(); x.rect(570, 280, 200, 170); x.clip(); tx(x, "image", 576, 362 - roll * 60, lerp(50, 36, roll), { w: 400, c: hexA("#2c2e31", 1 - roll * 0.6) }); tx(x, "video", 576, 422 - roll * 60, lerp(36, 50, roll), { w: 400, c: hexA("#2c2e31", 0.4 + roll * 0.6) }); x.restore();
        const gk = win(t, 10.0, 10.4, eo); const gx = 735; x.save(); x.globalAlpha *= gk; const gb = x.createRadialGradient(gx + 120, 360, 0, gx + 120, 360, 180); gb.addColorStop(0, "rgba(110,170,255,.38)"); gb.addColorStop(1, "rgba(110,170,255,0)"); x.fillStyle = gb; x.fillRect(gx - 60, 270, 400, 180); tx(x, "generation", gx, 362, 50, { w: 400, c: "#5a8cf0" }); x.restore();
        x.restore(); }
      return;
    }
    if (t < 15.0) { // ---- "in the palm of your hand." then a phone that listens
      rainbow(x, t, win(t, 12.6, 13.0, eo) * 0.5 + win(t, 13.8, 14.2, eo) * 0.5, 760);
      const lk = 1 - win(t, 13.75, 14.0, ei); if (lk > 0) { x.save(); x.globalAlpha = lk; const words = ["in", "the", "palm", "of", "your", "hand."]; let X = 640 - tw(x, words.join(" "), 56, 500) / 2; words.forEach((wd, i) => { const ww = wordIn(x, wd, X, 180, 56, 12.6 + i * 0.1, t, { c: "#3b3d40" }); X += (ww || tw(x, wd, 56, 500)) + 14; }); x.restore(); }
      const ph = win(t, 12.95, 13.85, eio3), py = lerp(780, 250, ph); x.save(); shadow(x, 50, 18, "rgba(0,0,0,.18)"); rr(x, 360, py, 560, 820, 90); x.fillStyle = "#f5f5f6"; x.fill(); noShadow(x); rr(x, 360, py, 560, 820, 90); x.strokeStyle = "#7a4a3a"; x.lineWidth = 7; x.stroke();
      if (ph > 0.6) { tx(x, "Listening", 640, py + 150, 46, { w: 700, c: "#2a6bf0", al: "center" }); for (let i = 0; i < 5; i++) { const hh = 20 + Math.abs(Math.sin(t * 9 + i * 1.3)) * 52; x.fillStyle = "rgba(60,140,255,.85)"; rr(x, 582 + i * 26, py + 260 - hh / 2, 14, hh, 7); x.fill(); }
        const arc = x.createLinearGradient(470, 0, 810, 0); arc.addColorStop(0, "#7ee08a"); arc.addColorStop(0.5, "#ffd36a"); arc.addColorStop(1, "#c79bff"); x.strokeStyle = arc; x.lineWidth = 6; x.beginPath(); x.ellipse(640, py + 400, 170, 30, 0, Math.PI * 1.1, Math.PI * 1.9); x.stroke(); }
      x.restore();
      const lt = win(t, 14.0, 14.4, eo); if (lt > 0) { const g = x.createLinearGradient(380, 0, 900, 0); g.addColorStop(0, "#8f7ad8"); g.addColorStop(1, "#4a8cff"); const ws = [brand, "can", "listen."]; let X = 640 - tw(x, ws.join(" "), 62, 600) / 2; ws.forEach((wd, i) => { const ww = wordIn(x, wd, X, 160, i === 1 ? 54 : 62, 14.0 + i * 0.12, t, { c: i === 1 ? "#8a8c90" : g, w: i === 2 ? 700 : 500 }); X += (ww || 120) + 16; });
        ["g", "n", "m", "e", "i"].forEach((ch, i) => { const a = (i / 5) * Math.PI * 2 + t * 0.5 + 0.6, px = 640 + Math.cos(a) * 420, py2 = 470 + Math.sin(a) * 190, k2 = spr(t - 14.1 - i * 0.05);
          x.save(); x.globalAlpha = C(k2); x.translate(px, py2); x.scale(k2, k2); shadow(x, 16, 6, "rgba(0,0,0,.12)"); rr(x, -38, -38, 76, 76, 18); x.fillStyle = "rgba(255,255,255,.92)"; x.fill(); noShadow(x); tx(x, ch, 0, 3, 46, { w: 500, c: "#2c2e31", al: "center" }); x.restore(); }); }
      return;
    }
    if (t < 19.3) { // ---- one word at a time
      const slot = Math.min(2, Math.floor((t - 15.0) / 1.43)), t0 = 15.0 + slot * 1.43, wd = w3[slot] || ""; const k = win(t, t0, t0 + 0.45, eo), out = win(t, t0 + 1.05, t0 + 1.43, ei);
      layer(x, (1 - k) * 14 + out * 14, k * (1 - out), (y) => tx(y, wd, 640, 360, 64, { w: 500, c: "#2c2e31", al: "center" }));
      return;
    }
    // ---- "With nooi"
    const a = win(t, 19.3, 19.7, eo), b = win(t, 19.7, 20.15, eo); const ww = tw(x, "With ", 64, 500), wb = tw(x, brand, 64, 600), X0 = 640 - (ww + wb + 46) / 2;
    layer(x, (1 - a) * 14, a, (y) => tx(y, "With", X0, 360, 64, { w: 500, c: "#2c2e31" }));
    layer(x, (1 - b) * 14, b, (y) => { tx(y, brand, X0 + ww, 360, 64, { w: 600, c: "#2c2e31" }); sparkle(y, X0 + ww + wb + 28, 338, 18); });
  };
}
function shift3(t: number, dt: number) {
  const a = t - dt / 2, b = t + dt / 2, f = (q: number) => win(q, 1.45, 1.8, ei) * 1.6 + win(q, 2.5, 3.05, eio) * 1.15 + win(q, 3.7, 4.6, eio3) * 0.4 - win(q, 4.7, 5.25, eio3) * 0.4, tr = (q: number) => win(q, 4.5, 5.2, eio3) * 90 + win(q, 7.95, 8.35, eio3) * 300;
  return Math.abs(f(b) - f(a)) * 640 + Math.abs(tr(b) - tr(a)) + (t < 0.95 ? Math.abs(win(b, 0, 0.95, eo) - win(a, 0, 0.95, eo)) * 330 : 0);
}

// ============ the templates
const filmTpl = (id: string, en: string, ar: string, dur: number, fields: Template["fields"], mk: (p: Record<string, unknown>) => Film): Template => ({
  id, en, ar, group: "films", dur, fields,
  draw(m: MCtx) { const f = mk(m.p); const t = m.t * (dur / Math.max(0.5, m.dur || dur)); play(m.ctx, m.W, m.H, t, m.fps, f, m.p.mblur !== false); },
});
const MB = T("mblur", "bool", "Motion blur on fast moves", "ضبابية الحركة في الحركات السريعة", true);
export const FILMS337: Template[] = [
  filmTpl("film-friends", "Ad film · friends live (dark app)", "فيلم إعلاني · الأصدقاء مباشرة (تطبيق داكن)", 11.24, [
    T("brand", "text", "Brand", "العلامة", ["nooi", "nooi"]), T("comment", "text", "The comment that types", "التعليق الذي يُكتب", ["Need this look in every ad this year, an absolute masterpiece!", "Need this look in every ad this year, an absolute masterpiece!"]),
    T("line1", "text", "First line", "السطر الأول", ["See what your", "See what your"]), T("hot", "text", "Highlighted word", "الكلمة المميزة", ["creating.", "creating."]),
    T("line2", "text", "Second line", "السطر الثاني", ["And react to it", "And react to it"]), T("line3", "text", "Third line", "السطر الثالث", ["In real-time", "In real-time"]),
    T("foot", "text", "Small line at the end", "السطر الصغير في النهاية", ["Made in nooi Studio · nooi.ai", "Made in nooi Studio · nooi.ai"]), MB],
    (p) => ({ DW: 1280, DH: 720, scene: scene1(p), shift: shift1, cuts: [6.02] })),
  filmTpl("film-build", "Ad film · build it from a prompt (warm)", "فيلم إعلاني · ابنِه من وصف (دافئ)", 14.8, [
    T("prompt", "text", "What is typed", "ما يُكتب", ["Create a launch video for my brand", "Create a launch video for my brand"]), T("chip", "text", "Picker under the words", "القائمة تحت الكلمات", ["nooi Auto", "nooi Auto"]),
    T("brief", "text", "The request bubble", "فقاعة الطلب", ["Make a 30-second launch film for our new app, bold and warm", "Make a 30-second launch film for our new app, bold and warm"]),
    T("cta", "text", "The button", "الزر", ["Generate", "Generate"]), T("done", "text", "The button after the click", "الزر بعد الضغط", ["Published", "Published"]), MB],
    (p) => ({ DW: 1280, DH: 720, scene: scene2(p), shift: shift2, cuts: [1.38, 3.56, 5.86, 10.46] })),
  filmTpl("film-meet", "Ad film · meet your creative studio (light, glassy)", "فيلم إعلاني · تعرّف على استوديوك (فاتح زجاجي)", 20.6, [
    T("brand", "text", "Brand", "العلامة", ["nooi", "nooi"]), T("hi", "text", "Greeting", "التحية", ["Hi Sara", "Hi Sara"]), T("ask", "text", "Question in the card", "السؤال في البطاقة", ["What are we making today?", "What are we making today?"]),
    T("joined", "text", "Connected with", "متصل مع", ["Claude & ChatGPT", "Claude & ChatGPT"]), T("words", "text", "Last words (· between)", "الكلمات الأخيرة (· بينها)", ["Create · Edit · Publish", "Create · Edit · Publish"]),
    T("bands", "bool", "Fit inside a tall frame with white bands", "داخل إطار طولي مع حواف بيضاء", true), MB],
    (p) => ({ DW: 1280, DH: 720, scene: scene3(p), shift: shift3, cuts: [3.35, 6.02, 9.0, 12.6, 15.0, 19.3], contain: p.bands === false ? undefined : "#ffffff" })),
];
export { kf, eio, C };
export type { Cam };
