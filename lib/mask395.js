// v395: "Fix a part" of a picture — the engine makes the whole picture again, and every pass over it costs a little of the skin,
// the grain and the small print. Only the painted area (a little wider, with soft edges) is taken from the engine's picture and laid
// on the client's untouched original, at the original's own size. Anything that goes wrong → the engine's picture, as before.
import fs from "fs";
import path from "path";
import { execFile } from "child_process";
import { promisify } from "util";
import { MEDIA_DIR } from "./media.js";
import { uid } from "./store.js";
const run = promisify(execFile), num = (v, a, b) => { const n = +v; return Number.isFinite(n) ? Math.max(a, Math.min(b, n)) : a; };
const local = (u) => { const m = /\/media\/([A-Za-z0-9][A-Za-z0-9._-]{0,200})$/.exec(String(u || "").split("?")[0]), f = m && path.join(MEDIA_DIR, m[1]); return f && fs.existsSync(f) ? f : null; };
export const cleanMask395 = (m) => (Array.isArray(m) ? m : []).slice(0, 60).map((s) => { const p = (Array.isArray(s && s.p) ? s.p : []).filter((q) => Array.isArray(q)), k = Math.max(1, Math.ceil(p.length / 160)); return { r: num(s && s.r, .004, .25), p: p.filter((_, i) => i % k === 0 || i === p.length - 1).map((q) => [num(q[0], 0, 1), num(q[1], 0, 1)]) }; }).filter((s) => s.p.length);
export function maskDraw395(strokes, W, H) { const L = Math.max(W, H), f = (n) => Math.round(n * 10) / 10, out = [];
  for (const s of strokes) { const r = s.r * L + L * .012;   // (a little wider than painted: the new part's own edge is inside)
    for (const [x, y] of s.p) out.push(`stroke none fill white circle ${f(x * W)},${f(y * H)} ${f(x * W + r)},${f(y * H)}`);
    for (let i = 1; i < s.p.length; i++) out.push(`stroke white stroke-width ${f(r * 2)} fill none line ${f(s.p[i - 1][0] * W)},${f(s.p[i - 1][1] * H)} ${f(s.p[i][0] * W)},${f(s.p[i][1] * H)}`); }
  return out.join("\n"); }
export async function pasteFix395(job, url) {
  const strokes = cleanMask395(job.payload?.meta?.rl344?.mask), a = local(job.payload?.inputs?.iRef), b = local(url); if (!strokes.length || !a || !b) return url;
  const id = uid(), t = (x) => path.join(MEDIA_DIR, `tmp395-${id}-${x}`), base = t("a.png"), mask = t("m.png"), draw = t("d.mvg"), png = /\.png$/i.test(a), out = path.join(MEDIA_DIR, `${id}-fix.${png ? "png" : "jpg"}`), IM = process.env.CONVERT_PATH || "convert";
  try { await run(IM, [a + "[0]", "-auto-orient", base], { timeout: 60000 });
    const size = async (f) => (await run(IM, [f + "[0]", "-auto-orient", "-format", "%w %h", "info:"])).stdout.trim().split(" ").map(Number), [W, H] = await size(base), [w, h] = await size(b);
    if (!W || !w || Math.abs(W / H - w / h) / (W / H) > .03) return url;   // (the engine answered in another shape: nothing would line up)
    const k = Math.min(1, 1600 / Math.max(W, H)), mw = Math.round(W * k), mh = Math.round(H * k); fs.writeFileSync(draw, maskDraw395(strokes, mw, mh));
    await run(IM, ["-size", `${mw}x${mh}`, "xc:black", "-draw", "@" + draw, "-blur", `0x${Math.max(1.5, Math.max(mw, mh) * .006).toFixed(1)}`, "-resize", `${W}x${H}!`, mask], { timeout: 60000 }).catch(async () => run(IM, ["-size", `${mw}x${mh}`, "xc:black", "-draw", fs.readFileSync(draw, "utf8"), "-blur", `0x${Math.max(1.5, Math.max(mw, mh) * .006).toFixed(1)}`, "-resize", `${W}x${H}!`, mask], { timeout: 60000 }));   // (some servers refuse "@file")
    await run(IM, [base, "(", b + "[0]", "-auto-orient", "-resize", `${W}x${H}!`, ")", mask, "-composite", ...(png ? [] : ["-sampling-factor", "4:4:4", "-quality", "96"]), out], { timeout: 90000 });
    if (!fs.existsSync(out) || fs.statSync(out).size < 500) return url; job.kept395 = true; return url.replace(/[^/]+$/, path.basename(out)); }
  catch (e) { console.warn("mask395", job.id, e.message); fs.rmSync(out, { force: true }); return url; }
  finally { for (const f of [base, mask, draw]) fs.rmSync(f, { force: true }); }
}
