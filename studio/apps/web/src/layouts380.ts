// (v380) Ready layouts in the editor (the arranging itself is in editor-core/layouts380.ts): one tap each, one undo step each — the
// "before and after" reel is a new project, so the open edit stays as it is. Everything is made on this device.
import * as C from "@nooi/editor-core";
import type { Asset, MediaClip } from "@nooi/editor-core";
import { autosave, editor, openProject, playerRef, toast, ui } from "./state";
import * as A from "./actions";
import i18n from "./i18n";
import { edited380 } from "./scenes380";
import { pauses378 } from "./angles378";
import { putJSON } from "./media/idb";
import { loadFont } from "./engine/text";
const t = (k: string, o?: Record<string, unknown>) => i18n.t(k, o) as string, ar = () => i18n.language === "ar";

const face = (b: [number, number, number, number] | null): [number, number] => (b ? [b[0] + b[2] / 2, b[1] + Math.min(b[3] * 0.24, 0.22)] : [0.5, 0.38]);
async function personOf(c: MediaClip) { const { subjectBox } = await import("./media/track"); return subjectBox(editor.project, c).catch(() => null); }
/** the clip a layout is about: the picked one, else the main track's first */
const main = () => { const s = A.sel1(); const L = C.spineClips(editor.project); return (s?.type === "media" && L.find((c) => c.id === s.id)) || L[0] || null; };

export async function compareReel380(o: { loupe?: boolean } = {}): Promise<boolean> {
  const L = C.spineClips(editor.project); if (!L.length) { toast(t("tpl.needClips"), "info"); return false; }
  const ed = edited380()[0], c = ed && L.find((x) => x.id === ed.c.id) ? ed.c : L[0], box = await personOf(c), f = face(box);
  const len = L.reduce((m, x) => Math.max(m, C.clipEnd(x)), 0), at = Math.max(c.start, Math.min(C.clipEnd(c) - 1, Math.max(c.start + 0.5, len * 0.6)));
  const p = C.compareReel(editor.project, { words: { orig: t("lay380.orig"), final: t("lay380.final"), head: t("lay380.head") }, ar: ar(), focus: undefined, loupe: o.loupe === false || !box ? null : { at, dur: Math.min(3, len - at), focus: f } }); if (!p) return false;
  p.name = `${editor.project.name} · ${t("lay380.reel")}`.slice(0, 80); autosave(); await putJSON("proj_" + editor.project.id, editor.project); await openProject(p); autosave(); toast(t(ed ? "lay380.reelDone" : "lay380.reelRaw"), "ok"); return true;
}
export async function talk380(): Promise<boolean> {
  const c = main(); if (!c || editor.project.assets[c.asset]?.kind !== "video") { toast(t("lay380.needTalk"), "info"); return false; }
  const p0 = editor.project, on = new Set(C.spineClips(p0).filter((x) => x.id === c.id).map((x) => x.asset)); const pics = Object.values(p0.assets).filter((a) => (a.kind === "image" || a.kind === "video") && !on.has(a.id) && !a.alpha && !a.offline && !(a as Asset & { bin?: string }).bin).sort((a, b) => a.createdAt - b.createdAt);
  if (!pics.length) { toast(t("lay380.needPics"), "info"); return false; } toast(t("auto.working"), "info"); const [box, ps] = await Promise.all([personOf(c), pauses378(c)]);
  const n = A.run("a person and pictures", (p) => C.talkBroll(p, c.id, pics.map((a) => a.id), ps.map((x) => c.start + x), face(box))); toast(n ? t("lay380.talkDone", { n }) : t("ag378.tooShort"), n ? "ok" : "info"); return !!n;
}
export function laptop380(): boolean { const n = A.run("on a laptop", (p) => C.onLaptop(p, t("lay380.laptop"))); toast(n ? t("lay380.laptopDone") : t("tpl.needClips"), n ? "ok" : "info"); playerRef.current?.resize(); return !!n; }
export async function words380(words?: string, color?: string): Promise<boolean> {
  const c = main(); if (!c) { toast(t("tpl.needClips"), "info"); return false; } const w = (words || t("lay380.word")).trim(); await Promise.race([Promise.all([loadFont("Anton", w), loadFont("Lalezar", w)]), new Promise((r) => setTimeout(r, 2500))]);
  const before = new Set(editor.project.tracks.flatMap((x) => x.clips.map((y) => y.id))); const ok = A.run("the video in words", (p) => C.videoInWords(p, c.id, w, color)); if (ok) { const x = editor.project.tracks.flatMap((k) => k.clips).find((y) => !before.has(y.id) && y.type === "text" && !y.motion); if (x) editor.select([x.id]); playerRef.current?.seek(c.start + 0.6); toast(t("lay380.wordsDone"), "ok"); } return !!ok;
}
/** moments of a video with the person cut out, as see-through pictures in the library (n of them, evenly spread) */
export async function poses380(c: MediaClip, n: number, onStep?: (k: number) => void): Promise<string[]> {
  const a = editor.project.assets[c.asset]; if (!a) return []; const { importFiles, fileOf } = await import("./media/library"), base = a.name.replace(/\.\w+$/, ""), out: Asset[] = [], pics: OffscreenCanvas[] = [];
  if (a.kind === "image") { const f = await fileOf(a); if (!f) return []; const bm = await createImageBitmap(f), k = Math.min(1, 1600 / Math.max(bm.width, bm.height)), cv = new OffscreenCanvas(Math.round(bm.width * k), Math.round(bm.height * k)); cv.getContext("2d")!.drawImage(bm, 0, 0, cv.width, cv.height); pics.push(cv); }
  else { const { readFrames } = await import("./engine/plate360"), span = c.dur * c.speed; for (let i = 0; i < n; i++) { const s = c.in + (span * (i + 0.5)) / n, F = await readFrames(a, s, s + 0.1, 10, undefined, 1440), cv = new OffscreenCanvas(F.w, F.h); cv.getContext("2d")!.putImageData(new ImageData(F.rgba[0].data as unknown as Uint8ClampedArray<ArrayBuffer>, F.w, F.h), 0, 0); pics.push(cv); onStep?.(((i + 1) / n) * 0.2); } }
  for (let i = 0; i < pics.length; i++) { try { const p = await person380(pics[i]); if (p) { const r = await importFiles([new File([await p.convertToBlob({ type: "image/png" })], `${base} ${i + 1}.png`, { type: "image/png" })]); if (r.assets[0]) out.push(r.assets[0]); } } catch (e) { console.warn("pose", e); } onStep?.(0.2 + ((i + 1) / pics.length) * 0.8); }
  A.run("poses", (p) => { for (const x of out) p.assets[x.id] = x; }); return out.map((x) => x.id);
}
/** the biggest person in a picture, alone and cropped to their edges. The person finder says where they are; the finer tool (v370)
 *  then draws their outline from a close look (the finder alone loses feet and hands of someone small in a wide picture) */
async function person380(pic: OffscreenCanvas): Promise<OffscreenCanvas | null> {
  const { finder, personConf } = await import("./media/cutout"), M = await import("./media/split370"), W = pic.width, H = pic.height, S = await finder();
  // twice: over the whole picture (often only the head of someone small), then close, where the body shows too
  const see = (x0: number, y0: number, x1: number, y1: number, thr: number) => { const sw = (x1 - x0) * W, sh = (y1 - y0) * H, q = 256 / Math.max(sw, sh), sm = new OffscreenCanvas(Math.max(8, Math.round(sw * q)), Math.max(8, Math.round(sh * q))); sm.getContext("2d")!.drawImage(pic, x0 * W, y0 * H, sw, sh, 0, 0, sm.width, sm.height); const r = personConf(S, sm as unknown as TexImageSource); if (!r) return null; const f = new Uint8Array(r.w * r.h); for (let i = 0; i < f.length; i++) f[i] = r.f[i] > thr ? 255 : 0; const one = biggest380(f, r.w, r.h), B = M.boxOf(one, r.w, r.h); return B.share ? { one, w: r.w, h: r.h, share: B.share, box: [x0 + B.box[0] * (x1 - x0), y0 + B.box[1] * (y1 - y0), x0 + B.box[2] * (x1 - x0), y0 + B.box[3] * (y1 - y0)] } : null; };
  const far = see(0, 0, 1, 1, 0.35); if (!far || far.share < 0.002) return null; let V = far, R = [0, 0, 1, 1];
  for (let i = 0; i < 2; i++) { const [l, tp, rt, b] = V.box, mx = Math.max(((b - tp) * H) / W, rt - l) * (i ? 0.35 : 1.1), n: [number, number, number, number] = [Math.max(0, l - mx), Math.max(0, tp - (b - tp) * 0.15), Math.min(1, rt + mx), Math.min(1, b + (b - tp) * (i ? 0.5 : 5))], v = see(...n, 0.4); if (!v || v.box[1] > tp + (b - tp) * 0.4) break; V = v; R = n; }
  const [l, tp, rt, b] = V.box, bw = rt - l, bh = b - tp, one = V.one, r = V;
  const X0 = Math.max(0, l - bw * 0.5) * W, Y0 = Math.max(0, tp - bh * 0.12) * H, X1 = Math.min(1, rt + bw * 0.5) * W, Y1 = Math.min(1, b + bh * 0.55) * H, k = Math.min(1.6, 1024 / Math.max(X1 - X0, Y1 - Y0)), w = Math.round((X1 - X0) * k), h = Math.round((Y1 - Y0) * k);
  const near = new OffscreenCanvas(w, h), x = near.getContext("2d", { willReadFrequently: true })!; x.imageSmoothingQuality = "high"; x.drawImage(pic, X0, Y0, X1 - X0, Y1 - Y0, 0, 0, w, h);
  const rough = new OffscreenCanvas(w, h), rx = rough.getContext("2d", { willReadFrequently: true })!; rx.imageSmoothingQuality = "high"; rx.drawImage(M.maskCanvas(one, r.w, r.h), (R[0] * W - X0) * k, (R[1] * H - Y0) * k, (R[2] - R[0]) * W * k, (R[3] - R[1]) * H * k); const rd = rx.getImageData(0, 0, w, h).data, soft = new Uint8Array(w * h); for (let i = 0; i < soft.length; i++) soft[i] = rd[i * 4 + 3];
  let mask: Uint8Array = soft; try { const L = await M.look370(near), cx = l + bw / 2, at = (u: number, v: number): [number, number, number] => [((u * W - X0) * k) / w, ((v * H - Y0) * k) / h, 1], q = (u: number, v: number) => { const [a, c] = at(u, v); return [a, c]; };
    // the box reaches lower than the finder saw, for the legs; if the outline then swallows the ground, the finder's own box is used
    const row = (v: number) => { const y = Math.max(0, Math.min(r.h - 1, Math.round(((v - R[1]) / (R[3] - R[1])) * r.h))); let s = 0, m = 0; for (let i = 0; i < r.w; i++) if (one[y * r.w + i]) { s += i; m++; } return m ? R[0] + (s / m / r.w) * (R[2] - R[0]) : cx; }, pts = [0.1, 0.35, 0.6, 0.85].map((d) => at(row(tp + bh * d), tp + bh * d)); let best = 0;
    for (const low of [0.5, 0.2, 0.03]) { const [ax, ay] = q(Math.max(0, l - bw * 0.06), Math.max(0, tp - bh * 0.03)), [zx, zy] = q(Math.min(1, rt + bw * 0.06), Math.min(1, b + bh * low)), g = await M.pick370({ pts, box: [ax, ay, zx, zy] }); const cv = new OffscreenCanvas(w, h), c2 = cv.getContext("2d", { willReadFrequently: true })!; c2.imageSmoothingQuality = "high"; c2.drawImage(M.maskCanvas(g.a, L.w, L.h), 0, 0, w, h); const d = c2.getImageData(0, 0, w, h).data, m = new Uint8Array(w * h); for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3];
      const o = M.overlap(m, soft), sc = g.iou + (o.inB > 0.8 ? 0.5 : 0) + (o.inA > 0.45 ? 0.3 : 0); if (o.inB > 0.7 && o.inA > 0.3 && sc > best + 0.02) { best = sc; mask = m; } } } catch (e) { console.warn("outline", e); }
  mask = biggest380(mask, w, h); const E = M.boxOf(mask, w, h).box, e0 = Math.floor(E[0] * w), e1 = Math.floor(E[1] * h), ew = Math.ceil(E[2] * w) - e0, eh = Math.ceil(E[3] * h) - e1; if (ew < 20 || eh < 20) return null;
  const im = x.getImageData(0, 0, w, h); for (let i = 0; i < mask.length; i++) im.data[i * 4 + 3] = mask[i]; x.putImageData(im, 0, 0); const c3 = new OffscreenCanvas(ew, eh); c3.getContext("2d")!.drawImage(near, -e0, -e1); return c3;
}
/** only the biggest connected shape of a mask (its own soft edge kept) */
function biggest380(a: Uint8Array, w: number, h: number): Uint8Array {
  const id = new Int32Array(w * h), st: number[] = []; let n = 0, best = 0, bn = 0; for (let i = 0; i < a.length; i++) { if (a[i] < 100 || id[i]) continue; n++; let m = 0; st.push(i); id[i] = n; while (st.length) { const k = st.pop()!, x = k % w; m++; for (const j of [x > 0 ? k - 1 : -1, x < w - 1 ? k + 1 : -1, k - w, k + w]) if (j >= 0 && j < a.length && a[j] >= 100 && !id[j]) { id[j] = n; st.push(j); } } if (m > bn) { bn = m; best = n; } }
  const o = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (id[i] === best && best) { o[i] = a[i]; continue; } if (!a[i] || id[i]) continue; for (let d = 1; d <= 2 && !o[i]; d++) for (const j of [x >= d ? i - d : -1, x < w - d ? i + d : -1, i - w * d, i + w * d]) if (j >= 0 && j < id.length && best && id[j] === best) { o[i] = a[i]; break; } } return o;
}
export async function fashion380(kind: "wall" | "outfit", onStep?: (k: number) => void, words?: string): Promise<boolean> {
  const L = C.spineClips(editor.project), s = main(); if (!s) { toast(t("lay380.needPerson"), "info"); return false; } toast(t("lay380.cutting"), "info"); const ids: string[] = [];
  if (kind === "wall") ids.push(...(await poses380(s, 8, onStep))); else { const use = L.slice(0, 8), one = use.length === 1; for (let i = 0; i < use.length; i++) ids.push(...(await poses380(use[i], one ? 5 : 1, (k) => onStep?.((i + k) / use.length)))); }
  if (!ids.length) { toast(t("lay380.noPerson"), "warn"); return false; } const pace = kind === "wall" ? 0.5 : 1.6, dur = kind === "wall" ? 8 : Math.max(4, ids.length * pace), end = L.reduce((m, c) => Math.max(m, C.clipEnd(c)), 0);
  const id = A.run(kind === "wall" ? "wall of poses" : "outfits", (p) => { const tr = C.addTrack(p, "text", 0), name = t("lay380." + kind); tr.name = name; const c = C.motionClip(kind === "wall" ? "fs-wall" : "fs-outfit", { pics: ids, pace, ...(kind === "outfit" ? { words: words || t("lay380.outfitWords") } : {}) }, end, dur, name); tr.clips.push(c); return c.id; }); if (id) { editor.select([id]); playerRef.current?.seek(end + 0.4); } ui.set({ panelOpen: true }); toast(t("lay380." + kind + "Done", { n: ids.length }), "ok"); return true;
}
