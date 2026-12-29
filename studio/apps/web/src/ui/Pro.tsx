// (v277) Filmora-16-class tools in the Inspector: motion blur, track matte, tracking (follow / lock), 360° camera, colour mask —
// and the preview overlay that picks the box to follow or the colour to mask. Everything is drawn by the device's compositor.
import { useTranslation } from "react-i18next";
import { Btn, Seg, Slider } from "@nooi/ui";
import { CMASK_DEFAULT, PANO_DEFAULT, findClip, hueOf, srcToFrame, trackAt } from "@nooi/editor-core";
import type { Clip, ColorMask, MediaClip, Pano } from "@nooi/editor-core";
import { useRef, useState } from "react";
import { editor, playerRef, toast, ui, useProject, useUI, autosave } from "../state";
import * as A from "../actions";
import { trackClip } from "../media/track";
import { trackHand, type HandPoint } from "../media/hand";

const set = (id: string, label: string, fn: (c: Clip) => void) => A.run(label, (p) => { const f = findClip(p, id); if (f) fn(f.clip); });
const slide = (path: string, v: number) => A.live.set(path, v);

export function MotionBlurRow({ c }: { c: Clip }) {
  const { t } = useTranslation();
  return (<div className="pro277" data-testid="mblur">
    <Slider label={t("pro.mblur")} value={c.mblur || 0} min={0} max={1} step={0.05} fmt={(v) => (v ? Math.round(v * 360) + "°" : t("pro.off"))} onChange={(v) => slide("mblur", v)} onCommit={A.live.end} />
    <p className="hint">{t("pro.mblurHint")}</p>
  </div>);
}

export function MatteRow({ c }: { c: MediaClip }) {
  const { t } = useTranslation(); const m = c.matte;
  return (<div className="pro277" data-testid="matte">
    <Seg label={t("pro.matte")} value={m ? m.mode : "none"} options={[{ v: "none", label: t("pro.off") }, { v: "alpha", label: t("pro.alpha") }, { v: "luma", label: t("pro.luma") }]}
      onChange={(v) => set(c.id, "track matte", (x) => { const mc = x as MediaClip; mc.matte = v === "none" ? null : { mode: v as "alpha" | "luma", invert: mc.matte?.invert || false }; })} />
    {m && <label className="chk"><input type="checkbox" checked={m.invert} onChange={(e) => set(c.id, "invert matte", (x) => { (x as MediaClip).matte!.invert = e.target.checked; })} /> {t("pro.invert")}</label>}
    {m && <Slider label={t("s393.feather")} value={m.feather || 0} min={0} max={1} fmt={(v) => Math.round(v * 100) + "%"} onChange={(v) => A.live.set("matte.feather", v)} onCommit={A.live.end} testid="matte-feather" />}
    <p className="hint">{t("pro.matteHint")}</p>
  </div>);
}

export function TrackRow({ c }: { c: Clip }) {
  const { t } = useTranslation(); const p = useProject(); const busy = useUI((s) => s.tracking); const pick = useUI((s) => s.pick);
  const tracked = p.tracks.flatMap((tr) => tr.clips).filter((x) => x.type === "media" && x.track && x.id !== c.id) as MediaClip[];
  const isVid = c.type === "media" && p.assets[(c as MediaClip).asset]?.kind === "video"; const tr = c.type === "media" ? (c as MediaClip).track : null;
  // (v325) what to follow: an area (any thing — a face, a car, a logo) or a hand (found by the device's hand finder, with its turn and size)
  const [mode, setMode] = useState<"area" | "hand">(tr?.kind === "hand" ? "hand" : "area"); const [pt, setPt] = useState<HandPoint>((tr?.point as HandPoint) || "palm");
  const fl = c.follow ? findClip(p, c.follow.clip) : null, flHand = fl?.clip.type === "media" && (fl.clip as MediaClip).track?.kind === "hand";
  // clips that can ride on this one: on another track, over part of its time
  const riders = tr ? p.tracks.flatMap((k) => k.clips).filter((x) => x.id !== c.id && x.start < c.start + c.dur - 0.05 && x.start + x.dur > c.start + 0.05 && !(x.type === "media" && p.assets[(x as MediaClip).asset]?.kind === "audio")) : [];
  return (<div className="pro277" data-testid="tracking">
    {isVid && <>
      <Seg label={t("pro.trackWhat")} value={mode} onChange={(v) => setMode(v as "area" | "hand")} options={[{ v: "area", label: t("pro.trackArea") }, { v: "hand", label: t("pro.trackHand") }]} />
      {mode === "hand" && <>
        <Seg label={t("pro.handPoint")} value={pt} onChange={(v) => setPt(v as HandPoint)} options={(["palm", "index", "thumb", "wrist"] as const).map((v) => ({ v, label: t("pro.hp." + v) }))} />
        <div className="row277">
          <Btn icon="target" primary={!tr} disabled={!!busy} onClick={() => void startTrack(c.id, null, pt)} testid="hand-track">{tr?.kind === "hand" ? t("pro.handRetrack") : t("pro.handTrack")}</Btn>
          <Btn icon="crop" ghost pressed={pick?.kind === "track" && pick.clip === c.id} disabled={!!busy} onClick={() => ui.set({ pick: pick?.kind === "track" ? null : { kind: "track", clip: c.id, hand: pt } })} testid="hand-pick">{t("pro.handWhich")}</Btn>
        </div>
        <p className="hint">{t("pro.handHint")}</p>
      </>}
      {mode === "area" && <div className="row277">
        <Btn icon="target" primary={!tr} pressed={pick?.kind === "track" && pick.clip === c.id} onClick={() => ui.set({ pick: pick?.kind === "track" ? null : { kind: "track", clip: c.id } })} testid="track-pick">{tr ? t("pro.retrack") : t("pro.track")}</Btn>
      </div>}
      {busy?.clip === c.id && <div className="bar277" role="progressbar" aria-valuenow={Math.round(busy.k * 100)}><i style={{ width: busy.k * 100 + "%" }} /></div>}
      {pick?.kind === "track" && pick.clip === c.id && <p className="hint">{t(pick.hand ? "pro.handHow" : "pro.trackHow")}</p>}
      {tr && <>
        <p className="hint ok277" data-testid="track-done">{t(tr.kind === "hand" ? "pro.handDone" : "pro.tracked", { n: tr.pts.length })}</p>
        <Btn icon="trash" ghost onClick={() => set(c.id, "remove tracking", (x) => { (x as MediaClip).track = null; })} testid="track-off">{t("pro.trackOff")}</Btn>
        <Slider label={t("pro.lock")} value={tr.lock || 0} min={0} max={1} step={0.05} fmt={(v) => (v ? Math.round(v * 100) + "%" : t("pro.off"))} onChange={(v) => slide("track.lock", v)} onCommit={A.live.end} />
        <p className="hint">{t("pro.lockHint")}</p>
        <label className="lbl277">{t(tr.kind === "hand" ? "pro.attachHand" : "pro.attach")}</label>
        {riders.length ? <div className="riders325" data-testid="riders">{riders.map((x) => { const on = x.follow?.clip === c.id;
          return <div key={x.id} className="rider325"><span dir="auto">{clipName(p, x)}</span>
            <Btn icon={on ? "check" : "link"} primary={!on} onClick={() => attach(c.id, x.id, !on, tr.kind === "hand")} testid={"attach-" + x.id}>{on ? t("pro.attached") : t("pro.attachBtn")}</Btn></div>; })}</div>
          : <p className="hint">{t("pro.attachNone")}</p>}
      </>}
    </>}
    <label className="lbl277">{t("pro.follow")}</label>
    <select value={c.follow?.clip || ""} data-native onChange={(e) => set(c.id, "follow", (x) => { const h = e.target.value ? (findClip(editor.project, e.target.value)?.clip as MediaClip | undefined)?.track?.kind === "hand" : false; x.follow = e.target.value ? { clip: e.target.value, rot: h, size: h } : null; })} data-testid="follow">
      <option value="">{t("pro.followNone")}</option>
      {tracked.map((x) => <option key={x.id} value={x.id}>{(x.track?.kind === "hand" ? "✋ " : "") + (x.name || p.assets[x.asset]?.name || x.id)}</option>)}
    </select>
    {c.follow && flHand && <div className="row277">
      <label className="chk"><input type="checkbox" checked={!!c.follow.rot} onChange={(e) => set(c.id, "follow turn", (x) => { if (x.follow) x.follow.rot = e.target.checked; })} data-testid="follow-rot" /> {t("pro.followRot")}</label>
      <label className="chk"><input type="checkbox" checked={!!c.follow.size} onChange={(e) => set(c.id, "follow size", (x) => { if (x.follow) x.follow.size = e.target.checked; })} data-testid="follow-size" /> {t("pro.followSize")}</label>
    </div>}
    <p className="hint">{tracked.length ? t("pro.followHint") : t("pro.followFirst")}</p>
  </div>);
}
const clipName = (p: ReturnType<typeof useProject>, x: Clip) => { const o = x as unknown as { type: string; name?: string; text?: string; asset?: string; motion?: { tpl?: string } };
  return (o.name || (o.asset && p.assets[o.asset]?.name) || o.text || o.motion?.tpl || o.type).slice(0, 40); };
/** (v325) a clip rides on a tracked one: it follows it (and turns / grows with a hand), placed where the tracked point is when it starts */
function attach(host: string, id: string, on: boolean, hand: boolean) {
  A.run(on ? "attach to tracking" : "detach", (q) => {
    const h = findClip(q, host), f = findClip(q, id); if (!h || !f || h.clip.type !== "media" || !h.clip.track) return; const x = f.clip;
    if (!on) { if (x.follow?.clip === host) x.follow = null; return; }
    x.follow = { clip: host, rot: hand, size: hand };
    const local = Math.max(0, x.start - h.clip.start), pt = trackAt(h.clip.track, local); if (!pt) return;
    const at = srcToFrame(h.clip, q.assets[h.clip.asset], q.width, q.height, pt[0], pt[1], local);
    x.transform.x = +at[0].toFixed(4); x.transform.y = +at[1].toFixed(4); delete x.keyframes.x; delete x.keyframes.y;
  });
  autosave(); toast(t0(on ? "pro.attachedToast" : "pro.detachedToast"), "ok");
}

export function PanoRow({ c }: { c: MediaClip }) {
  const { t } = useTranslation(); const v = c.pano;
  const on = (b: boolean) => set(c.id, "360", (x) => { const m = x as MediaClip; m.pano = b ? { ...PANO_DEFAULT, ...(m.pano || {}), on: true } : m.pano ? { ...m.pano, on: false } : null; });
  const S = (k: keyof Pano, label: string, min: number, max: number) => <Slider label={label} value={(v?.[k] as number) ?? 0} min={min} max={max} step={1} unit="°" onChange={(x) => slide("pano." + k, x)} onCommit={A.live.end} />;
  return (<div className="pro277" data-testid="pano">
    <label className="chk"><input type="checkbox" checked={!!v?.on} onChange={(e) => on(e.target.checked)} data-testid="pano-on" /> {t("pro.panoOn")}</label>
    {v?.on && <>{S("yaw", t("pro.yaw"), -180, 180)}{S("pitch", t("pro.pitch"), -90, 90)}{S("fov", t("pro.fov"), 20, 150)}{S("roll", t("pro.roll"), -45, 45)}
      <label className="chk"><input type="checkbox" checked={!!v.move} onChange={(e) => set(c.id, "360 move", (x) => { (x as MediaClip).pano!.move = e.target.checked; })} /> {t("pro.panoMove")}</label>
      {v.move && <>{S("yaw2", t("pro.yaw2"), -180, 180)}{S("pitch2", t("pro.pitch2"), -90, 90)}{S("fov2", t("pro.fov2"), 20, 150)}</>}</>}
    <p className="hint">{t("pro.panoHint")}</p>
  </div>);
}

const SW = ["#e53935", "#fb8c00", "#fdd835", "#43a047", "#00acc1", "#1e88e5", "#8e24aa", "#d81b60"];
export function ColorMaskSection({ c }: { c: MediaClip }) {
  const { t } = useTranslation(); const m = c.cmask; const pick = useUI((s) => s.pick);
  const put = (patch: Partial<ColorMask>, label = "colour mask") => set(c.id, label, (x) => { const mc = x as MediaClip; mc.cmask = { ...CMASK_DEFAULT, ...(mc.cmask || {}), ...patch }; });
  const S = (k: keyof ColorMask, label: string, min: number, max: number, fmt?: (v: number) => string) =>
    <Slider label={label} value={(m?.[k] as number) ?? 0} min={min} max={max} step={0.01} fmt={fmt} onChange={(x) => slide("cmask." + k, x)} onCommit={A.live.end} />;
  return (<div className="pro277" data-testid="cmask">
    <p className="hint">{t("pro.cmHint")}</p>
    <div className="sw277" role="group" aria-label={t("pro.cmColor")}>
      {SW.map((h) => <button key={h} type="button" style={{ background: h }} aria-label={h} aria-pressed={!!m?.on && Math.abs(m.hue - hueOf(h)) < 0.01} onClick={() => put({ on: true, hue: hueOf(h) })} />)}
      <Btn icon="eyedrop" pressed={pick?.kind === "color" && pick.clip === c.id} onClick={() => ui.set({ pick: pick?.kind === "color" ? null : { kind: "color", clip: c.id } })} testid="cm-pick">{t("pro.cmPick")}</Btn>
    </div>
    {m && <>
      <label className="chk"><input type="checkbox" checked={m.on} onChange={(e) => put({ on: e.target.checked })} data-testid="cm-on" /> {t("pro.cmOn")}</label>
      {S("range", t("pro.cmRange"), 0.01, 0.3)}{S("soft", t("pro.cmSoft"), 0, 0.2)}
      {S("hueShift", t("pro.cmHue"), -0.5, 0.5, (v) => Math.round(v * 360) + "°")}{S("sat", t("pro.cmSat"), -1, 1)}{S("exposure", t("pro.cmExp"), -1, 1)}
      <label className="chk"><input type="checkbox" checked={m.invert} onChange={(e) => put({ invert: e.target.checked })} /> {t("pro.cmInvert")}</label>
      <label className="chk"><input type="checkbox" checked={m.show} onChange={(e) => put({ show: e.target.checked })} data-testid="cm-show" /> {t("pro.cmShow")}</label>
      <Btn icon="trash" ghost onClick={() => set(c.id, "remove colour mask", (x) => { (x as MediaClip).cmask = null; })}>{t("pro.cmOff")}</Btn>
    </>}
  </div>);
}

/** the preview waits for a box (tracking) or a tap (colour) */
export function PickOverlay() {
  const { t } = useTranslation(); const pick = useUI((s) => s.pick); const box = useRef<HTMLDivElement>(null); const [r, setR] = useState<[number, number, number, number] | null>(null);
  if (!pick) return null;
  const at = (e: React.PointerEvent) => { const b = box.current!.getBoundingClientRect(); return [Math.max(0, Math.min(1, (e.clientX - b.left) / b.width)), Math.max(0, Math.min(1, (e.clientY - b.top) / b.height))]; };
  const down = (e: React.PointerEvent) => {
    e.preventDefault(); e.stopPropagation(); const [x0, y0] = at(e);
    if (pick.kind === "color") { pickColor(pick.clip, x0, y0); return; }
    (e.target as Element).setPointerCapture?.(e.pointerId); setR([x0, y0, 0, 0]);
    const mv = (ev: PointerEvent) => { const b = box.current!.getBoundingClientRect(); const x = Math.max(0, Math.min(1, (ev.clientX - b.left) / b.width)), y = Math.max(0, Math.min(1, (ev.clientY - b.top) / b.height)); setR([Math.min(x0, x), Math.min(y0, y), Math.abs(x - x0), Math.abs(y - y0)]); };
    const up = (ev: PointerEvent) => { window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up);
      const b = box.current!.getBoundingClientRect(); const x = Math.max(0, Math.min(1, (ev.clientX - b.left) / b.width)), y = Math.max(0, Math.min(1, (ev.clientY - b.top) / b.height));
      const fr: [number, number, number, number] = [Math.min(x0, x), Math.min(y0, y), Math.abs(x - x0), Math.abs(y - y0)]; setR(null);
      if (pick.hand) { const cx = fr[0] + fr[2] / 2, cy = fr[1] + fr[3] / 2, w = Math.max(fr[2], 0.12), h = Math.max(fr[3], 0.12); void startTrack(pick.clip, [cx - w / 2, cy - h / 2, w, h], pick.hand); return; }   // (v325) a tap is enough to say which hand
      if (fr[2] < 0.02 || fr[3] < 0.02) { toast(t("pro.trackSmall"), "info"); return; }
      void startTrack(pick.clip, fr); };
    window.addEventListener("pointermove", mv); window.addEventListener("pointerup", up);
  };
  return (<div className={"pick277 " + pick.kind} ref={box} onPointerDown={down} role="button" tabIndex={0} aria-label={pick.kind === "track" ? t(pick.hand ? "pro.handHow" : "pro.trackHow") : t("pro.cmPickHow")} data-testid="pick277">
    <span className="tag277">{pick.kind === "track" ? t(pick.hand ? "pro.handHow" : "pro.trackHow") : t("pro.cmPickHow")}</span>
    {r && <i className="box277" style={{ left: r[0] * 100 + "%", top: r[1] * 100 + "%", width: r[2] * 100 + "%", height: r[3] * 100 + "%" }} />}
    <button type="button" className="x277" onPointerDown={(e) => e.stopPropagation()} onClick={() => ui.set({ pick: null })}>{t("pro.cancel")}</button>
  </div>);
}

function pickColor(id: string, x: number, y: number) {
  const cv = document.querySelector<HTMLCanvasElement>('[data-testid="preview"]'); if (!cv) return;
  const o = document.createElement("canvas"); o.width = cv.width; o.height = cv.height; const g = o.getContext("2d")!; g.drawImage(cv, 0, 0);
  const d = g.getImageData(Math.round(x * (cv.width - 1)), Math.round(y * (cv.height - 1)), 1, 1).data;
  const hex = "#" + [d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, "0")).join("");
  set(id, "colour mask", (c) => { const mc = c as MediaClip; mc.cmask = { ...CMASK_DEFAULT, ...(mc.cmask || {}), on: true, hue: hueOf(hex) }; });
  ui.set({ pick: null });
}

async function startTrack(id: string, fr: [number, number, number, number] | null, hand?: HandPoint) {
  ui.set({ pick: null }); const p = editor.project; const f = findClip(p, id); if (!f || f.clip.type !== "media") return; const c = f.clip;
  // the box on the frame → the same box on the clip's own picture (where it is fitted, cropped, flipped)
  let src: [number, number, number, number] | null = null;
  if (fr) {
    const local = Math.max(0, Math.min(c.dur, (playerRef.current?.clock.t ?? c.start) - c.start)); const b = A.pictureBox(p, c, local);
    const cr = c.transform.crop; const toU = (fx: number) => { let u = (fx - (b.cx - b.w / 2)) / b.w; if (c.transform.flipH) u = 1 - u; return cr[0] + u * (1 - cr[0] - cr[2]); };
    const toV = (fy: number) => { let v = (fy - (b.cy - b.h / 2)) / b.h; if (c.transform.flipV) v = 1 - v; return cr[1] + v * (1 - cr[1] - cr[3]); };
    const u0 = toU(fr[0]), u1 = toU(fr[0] + fr[2]), v0 = toV(fr[1]), v1 = toV(fr[1] + fr[3]);
    src = [Math.max(0, Math.min(u0, u1)), Math.max(0, Math.min(v0, v1)), Math.min(1, Math.abs(u1 - u0)), Math.min(1, Math.abs(v1 - v0))];
  }
  ui.set({ tracking: { clip: id, k: 0 } });
  try {
    const on = (k: number) => ui.set({ tracking: { clip: id, k } });
    const tr = hand ? await trackHand(p, c, hand, src, on) : await trackClip(p, c, src!, on);
    A.run(hand ? "hand tracking" : "track", (q) => { const g = findClip(q, id); if (g && g.clip.type === "media") g.clip.track = tr; }); autosave();
    toast(t0(hand ? "pro.handToast" : "pro.trackedToast"), "ok");
  } catch (e) { const er = e as Error & { code?: string }; toast(er.code === "NO_HAND" ? t0("pro.noHand") : er.message || String(e), "warn"); }
  finally { ui.set({ tracking: null }); }
}
/** (v325) for the agents and the tests: follow a hand in a clip (no box: the biggest hand) */
export const trackHandOf = (id: string, point: HandPoint = "palm", box: [number, number, number, number] | null = null) => startTrack(id, box, point);
export const attachTo = (host: string, id: string, hand = true) => attach(host, id, true, hand);
// i18n outside React
import i18n from "../i18n";
const t0 = (k: string) => i18n.t(k);
