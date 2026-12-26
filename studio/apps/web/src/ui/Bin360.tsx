// (v360) The media bin for a real edit: sort by numeric file name (2, 10, 100 — not 10, 100, 2), pick several (Shift picks a range),
// "Select all videos", and "Append in order" with a preview of what will happen (how many clips, how long, sounds that could go
// under them, names that appear twice, matte files left aside) — one undo step. Matte / mask files sit in their own group and are
// never appended. File → "Import cut list…" places shots exactly where a CSV says (frames, not milliseconds).
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { Btn, Icon, Seg } from "@nooi/ui";
import * as C from "@nooi/editor-core";
import type { Asset, CutList } from "@nooi/editor-core";
import { createStore, editor, toast, useProject } from "../state";
import * as A from "../actions";
import { tc360 } from "../time360";
import { fillExact } from "../exactfill360";

export type Sort360 = "new" | "num" | "name";
const SK = "nooi.sort360";
export const bin360 = createStore<{ sort: Sort360; sel: string[]; anchor: string | null; append: boolean; cuts: boolean }>({
  sort: (() => { try { return (localStorage.getItem(SK) as Sort360) || "new"; } catch { return "new"; } })(), sel: [], anchor: null, append: false, cuts: false });
export const useBin = <T,>(f: (s: ReturnType<typeof bin360.get>) => T) => useSyncExternalStore(bin360.subscribe, () => f(bin360.get()));

export function sortAssets(list: Asset[], s: Sort360): Asset[] {
  const out = [...list];
  if (s === "num") out.sort((a, b) => C.numericCompare(a.name, b.name)); else if (s === "name") out.sort((a, b) => a.name.localeCompare(b.name)); else out.sort((a, b) => b.createdAt - a.createdAt);
  return out;
}
export const matte360 = (a: Asset) => a.bin === "matte" || ((a.kind === "video" || a.kind === "image") && C.isMatte(a.name));
/** a tile's pick: plain = just this one, Shift = the range from the last one picked (in the order shown), Ctrl/⌘ = add / remove */
export function pickTile(id: string, shown: string[], e: { shiftKey?: boolean; metaKey?: boolean; ctrlKey?: boolean }) {
  const s = bin360.get();
  if (e.shiftKey && s.anchor && shown.includes(s.anchor)) { const a = shown.indexOf(s.anchor), b = shown.indexOf(id); const r = shown.slice(Math.min(a, b), Math.max(a, b) + 1); bin360.set({ sel: [...new Set([...s.sel, ...r])] }); return; }
  const on = s.sel.includes(id); bin360.set({ sel: on ? s.sel.filter((x) => x !== id) : [...s.sel, id], anchor: id });
}

export function BinBar({ shown }: { shown: Asset[] }) {
  const { t } = useTranslation(); const sort = useBin((s) => s.sort); const sel = useBin((s) => s.sel);
  const vids = shown.filter((a) => (a.kind === "video" || a.kind === "image") && !matte360(a));
  const live = sel.filter((id) => editor.project.assets[id]);
  return (<div className="bin360" data-testid="bin360">
    <Seg label={t("x360.sort")} value={sort} onChange={(v) => { bin360.set({ sort: v as Sort360 }); try { localStorage.setItem(SK, v); } catch { /* */ } }}
      options={[{ v: "new", label: t("x360.sNew") }, { v: "num", label: t("x360.sNum") }, { v: "name", label: t("x360.sName") }]} />
    <div className="binrow">
      <Btn icon="checklist" label={t("x360.selVideos")} onClick={() => bin360.set({ sel: vids.map((a) => a.id), anchor: vids[vids.length - 1]?.id || null })} disabled={!vids.length} testid="sel-videos" />
      {live.length > 0 && <Btn icon="plus" primary onClick={() => bin360.set({ append: true })} testid="append-open">{t("x360.appendN", { n: live.length })}</Btn>}
      {live.length > 0 && <Btn icon="close" ghost label={t("x360.clearSel")} onClick={() => bin360.set({ sel: [], anchor: null })} testid="sel-clear" />}
      <Btn icon="nle" label={t("x360.cutList")} onClick={() => bin360.set({ cuts: true })} testid="cuts-open" />
    </div>
  </div>);
}

/** "Append in order": what will happen, then one undo step */
export function AppendDialog() {
  const { t } = useTranslation(); const p = useProject(); const sel = useBin((s) => s.sel); const [audio, setAudio] = useState("");
  const list = sel.map((id) => p.assets[id]).filter(Boolean) as Asset[];
  const plan = C.appendPlan(list, p.fps);
  // every matte in the bin is named as left aside
  const aside = [...plan.mattes, ...Object.values(p.assets).filter((a) => matte360(a) && !plan.mattes.includes(a))]; const waiting = plan.order.filter((a) => a.kind === "video" && !C.exactDur(a) && !a.unreadable);
  const bad = plan.order.filter((a) => a.unreadable);
  useEffect(() => { if (waiting.length) void fillExact(); }, [waiting.length]);
  const close = () => bin360.set({ append: false });
  const go = () => {
    const ok = plan.order.filter((a) => !a.unreadable);
    A.run("append in order", (d) => {
      const tr = C.spineOf(d) || d.tracks.find((x) => x.kind === "video"); let at = C.mainTrackEnd(d, "video");
      for (const a of ok) { const c = C.addClip(d, C.mediaClip(d.assets[a.id], at), tr?.id); at = C.clipEnd(c); }
      if (audio && d.assets[audio]) C.addAssetClip(d, d.assets[audio], 0, null);
    });
    toast(t("x360.appended", { n: ok.length, tc: tc360(plan.seconds, p.fps) }), "ok"); bin360.set({ append: false, sel: [] });
  };
  return (<div className="modal" role="dialog" aria-modal="true" aria-label={t("x360.append")} onKeyDown={(e) => { if (e.key === "Escape") close(); }}>
    <div className="sheet narrow" data-testid="append-dialog">
      <div className="ihead"><h2 className="ns-h2">{t("x360.append")}</h2><Btn icon="close" ghost label={t("insp.close")} onClick={close} /></div>
      <ul className="plan360">
        <li data-testid="ap-count">{t("x360.apCount", { n: plan.order.length })}</li>
        <li data-testid="ap-dur" dir="auto">{t("x360.apDur", { tc: tc360(plan.seconds, p.fps), f: plan.frames, fps: p.fps })}</li>
        {aside.length > 0 && <li className="warn" data-testid="ap-mattes">{t("x360.apMattes", { n: aside.length, names: aside.slice(0, 3).map((a) => a.name).join(", ") })}</li>}
        {plan.dupStems.length > 0 && <li className="warn" data-testid="ap-dups">{t("x360.apDups", { names: plan.dupStems.slice(0, 4).join(", ") })}</li>}
        {waiting.length > 0 && <li data-testid="ap-wait">{t("x360.apWait", { n: waiting.length })}</li>}
        {bad.length > 0 && <li className="warn" data-testid="ap-bad">{t("x360.apBad", { names: bad.map((a) => a.name).join(", ") })}</li>}
      </ul>
      <ol className="aporder" dir="ltr">{plan.order.slice(0, 60).map((a) => <li key={a.id}>{a.name}</li>)}{plan.order.length > 60 && <li>…</li>}</ol>
      {plan.audio.length > 0 && <label className="ns-field"><span>{t("x360.apAudio")}</span>
        <select value={audio} onChange={(e) => setAudio(e.target.value)} data-testid="ap-audio"><option value="">{t("x360.apNoAudio")}</option>{plan.audio.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>}
      <div className="row end"><Btn onClick={close}>{t("x360.cancel")}</Btn><Btn icon="plus" primary onClick={go} disabled={!plan.order.length || waiting.length > 0} testid="append-go">{t("x360.appendGo")}</Btn></div>
    </div>
  </div>);
}

/** File → Import cut list: read the CSV, say what is wrong with it, match each shot to a file (ask when it's not clear), then
 *  place them all in one undo step */
export function CutListDialog() {
  const { t, i18n } = useTranslation(); const p = useProject(); const ar = i18n.language === "ar";
  const [text, setText] = useState(""); const [name, setName] = useState(""); const [fps, setFps] = useState(p.fps); const [pick, setPick] = useState<Record<number, string>>({}); const [match, setMatch] = useState(true);
  const list: CutList | null = useMemo(() => (text ? C.parseCutList(text, fps) : null), [text, fps]);
  const assets = Object.values(p.assets).filter((a) => a.kind === "video" || a.kind === "image");
  const matches = useMemo(() => (list ? C.matchCuts(list.rows, assets) : []), [list, assets.length]);
  const choose = (line: number) => pick[line] ?? matches.find((m) => m.row.line === line)?.asset?.id ?? "";
  const errors = list?.issues.filter((x) => x.level === "error") || []; const missing = matches.filter((m) => !choose(m.row.line));
  const close = () => bin360.set({ cuts: false });
  const rateDiff = list?.impliedFps && list.impliedFps !== p.fps;
  const go = () => {
    if (!list) return; const sel: Record<number, string> = {}; for (const m of matches) { const id = choose(m.row.line); if (id) sel[m.row.line] = id; }
    const r = A.run("cut list", (d) => { if (rateDiff && match && list.impliedFps) { d.fps = list.impliedFps; d.export.fps = list.impliedFps; } return C.applyCutList(d, list.rows, sel, { fps: list.fps || d.fps }); });
    toast(t("x360.cutsDone", { n: r.length, tc: tc360(list.total / (list.fps || p.fps), list.fps || p.fps) }), "ok"); close();
  };
  return (<div className="modal" role="dialog" aria-modal="true" aria-label={t("x360.cutList")} onKeyDown={(e) => { if (e.key === "Escape") close(); }}>
    <div className="sheet" data-testid="cuts-dialog">
      <div className="ihead"><h2 className="ns-h2">{t("x360.cutList")}</h2><Btn icon="close" ghost label={t("insp.close")} onClick={close} /></div>
      <p className="hint">{t("x360.cutHint")}</p>
      <label className="ns-btn"><Icon name="upload" size={16} /><span>{name || t("x360.cutPick")}</span>
        <input type="file" accept=".csv,text/csv" hidden data-testid="cuts-file" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; setName(f.name); setText(await f.text()); setPick({}); e.target.value = ""; }} /></label>
      {list && <>
        <ul className="plan360">
          <li data-testid="cuts-rows">{t("x360.cutRows", { n: list.rows.length, f: list.total, tc: tc360(list.total / (list.fps || fps), list.fps || fps) })}</li>
          {list.impliedFps && <li>{t("x360.cutRate", { r: +list.impliedFps.toFixed(3) })}</li>}
          {rateDiff && <li className="warn"><label className="row"><input type="checkbox" checked={match} onChange={(e) => setMatch(e.target.checked)} data-testid="cuts-matchrate" /> {t("x360.cutMatchRate", { r: +list.impliedFps!.toFixed(3), p: p.fps })}</label></li>}
          {list.issues.map((x, i) => <li key={i} className={x.level} data-testid={"cut-issue-" + x.code}>{(x.line ? t("x360.line", { n: x.line }) + " · " : "") + (ar ? x.ar : x.en)}</li>)}
          {missing.length > 0 && <li className="warn" data-testid="cuts-missing">{t("x360.cutMissing", { n: missing.length })}</li>}
        </ul>
        {!list.fps && <label className="ns-field"><span>{t("insp.fps")}</span><select value={fps} onChange={(e) => setFps(+e.target.value)}>{[24, 25, 30, 60, 30000 / 1001, 24000 / 1001].map((r) => <option key={r} value={r}>{+r.toFixed(3)}</option>)}</select></label>}
        <div className="cutt" role="table" dir="ltr">
          {matches.map((m) => <div key={m.row.line} role="row" className={"cutr" + (choose(m.row.line) ? "" : " miss")}>
            <span role="cell">{m.row.clip}</span><span role="cell">{m.row.in}–{m.row.out}</span>
            <span role="cell">{m.candidates.length > 1 || !m.asset ? <select aria-label={t("x360.relinkShot", { n: m.row.clip })} value={choose(m.row.line)} onChange={(e) => setPick({ ...pick, [m.row.line]: e.target.value })} data-testid={"cut-pick-" + m.row.line}>
              <option value="">{t("x360.cutNone")}</option>{(m.candidates.length ? m.candidates : assets).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select> : <Icon name="check" size={14} />}</span>
          </div>)}
        </div>
      </>}
      <div className="row end"><Btn onClick={close}>{t("x360.cancel")}</Btn><Btn icon="plus" primary onClick={go} disabled={!list || errors.length > 0 || !list.rows.length || missing.length === list.rows.length} testid="cuts-go">{t("x360.cutGo")}</Btn></div>
    </div>
  </div>);
}
