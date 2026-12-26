// (v378) Stock & AI → Stock library: free videos and pictures, searched in any language, one tap puts them on the timeline
// (lib/stock378.js keeps the file on nooi's server, so the edit opens on every device).
import { useTranslation } from "react-i18next";
import { useEffect, useRef, useState } from "react";
import { Btn, Icon } from "@nooi/ui";
import type { Asset } from "@nooi/editor-core";
import { editor, toast, ui, useUI } from "../state";
import * as A from "../actions";
import { api } from "../api";
import { at } from "../site";

interface Item { source: string; id: string; kind: "video" | "image"; thumb: string; preview?: string | null; w: number; h: number; dur?: number; by?: string; page?: string; title?: string }
interface Res { items: Item[]; more: boolean; sources: Record<string, boolean>; can: { video: boolean; image: boolean } }
const IDEAS: [string[], string[]] = [["city at night", "coffee", "desert", "office team", "sea waves", "hands typing", "clouds", "market"], ["مدينة في الليل", "قهوة", "صحراء", "فريق في مكتب", "أمواج البحر", "يد تكتب", "غيوم", "سوق"]];
const NAME: Record<string, string> = { pexels: "Pexels", pixabay: "Pixabay", openverse: "Openverse" };
const keep = { q: "", kind: "video" as "video" | "image", items: [] as Item[], more: false, page: 1, res: null as Res | null };
export const ASK378 = { q: "" };   // the agents open the library with words to look for
export function StockPanel() {
  const { t } = useTranslation(); const ar = useUI((s) => s.lang) === "ar"; const [me, setMe] = useState(api.me); const [q, setQ] = useState(keep.q); const [kind, setKind] = useState(keep.kind); const [st, setSt] = useState(keep); const [busy, setBusy] = useState(""); const [err, setErr] = useState(""); const turn = useRef(0);
  const look = async (words: string, k: "video" | "image", page = 1) => { const n = ++turn.current; setBusy("look"); setErr("");
    try { const shape = editor.project.height > editor.project.width ? "tall" : editor.project.width > editor.project.height ? "wide" : ""; const r = await api.req<Res>(`/v1/stock378?q=${encodeURIComponent(words)}&kind=${k}&page=${page}&shape=${shape}`); if (n !== turn.current) return; Object.assign(keep, { q: words, kind: k, items: page > 1 ? [...keep.items, ...r.items.filter((x) => !keep.items.some((y) => y.source === x.source && y.id === x.id))] : r.items, more: r.more, page, res: r }); setSt({ ...keep }); }
    catch (e) { if (n === turn.current) { const x = e as { message?: string; errorAr?: string }; setErr((ar && x.errorAr) || x.message || t("ai.failed")); } } finally { if (n === turn.current) setBusy(""); } };
  const go = (w: string, k = kind) => { setQ(w); setKind(k); void look(w.trim(), k); };
  const begin = () => { setMe({ ...api.me }); if (!api.online || !api.me.signedIn) return; if (ASK378.q) { const w = ASK378.q; ASK378.q = ""; go(w); } else if (!keep.res) void look("", kind); };
  useEffect(() => { void api.init().then(begin); const off = api.on(() => setMe({ ...api.me })), un = ui.subscribe(() => { if (ASK378.q) begin(); }); return () => { off(); un(); }; }, []);
  if (!api.online) return <p className="hint">{t("ai.offline")}</p>;
  if (!me.signedIn) return <div className="empty"><Icon name="stock" size={20} /><p>{t("st378.signIn")}</p><a className="ns-btn primary" href={at("/?signin=1")}>{t("ai.signInBtn")}</a></div>;
  const can = st.res?.can, off = can && !can[kind], staff = !!me.role;
  const add = async (x: Item) => { const id = x.source + x.id; setBusy(id); setErr("");
    try { const r = await api.req<Item & { url: string }>("/v1/stock378/use", { json: { source: x.source, id: x.id, kind: x.kind } }); const a: Asset = { id: `s_${x.source}_${x.id}`.replace(/[^\w]/g, "").slice(0, 60), kind: x.kind, name: (x.title || NAME[x.source]).slice(0, 80), src: r.url.replace(/^https?:\/\/[^/]+(?=\/media\/)/, ""), w: x.w || undefined, h: x.h || undefined, createdAt: Date.now(), ...(x.kind === "video" ? { hasAudio: false } : { thumb: r.url }) };
      A.addAsset(editor.project.assets[a.id] || a); toast(t("st378.added"), "ok"); }
    catch (e) { const y = e as { message?: string; errorAr?: string }; toast((ar && y.errorAr) || y.message || t("ai.failed"), "warn"); } finally { setBusy(""); } };
  return (<div className="st378" data-testid="st378">
    <form role="search" className="row" onSubmit={(e) => { e.preventDefault(); if (q.trim()) go(q); }}><input className="ns-input" type="search" dir="auto" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("st378.ph")} aria-label={t("st378.ph")} data-testid="st-q" /><Btn icon="search" label={t("st378.go")} onClick={() => q.trim() && go(q)} testid="st-go" /></form>
    <div className="ns-seg" role="radiogroup">{(["video", "image"] as const).map((k) => <button key={k} type="button" role="radio" aria-checked={kind === k} aria-pressed={kind === k} onClick={() => go(q, k)} data-testid={"st-" + k}>{t("st378." + k)}</button>)}</div>
    {off ? <div className="empty" data-testid="st-off"><Icon name="stock" size={20} /><p>{t(staff ? "st378.ownerKey" : "st378.off")}</p>{staff && <a className="ns-btn" href={at("/?view=admin")}>{t("st378.ownerGo")}</a>}</div>
      : <>{!st.items.length && !busy && !err && (st.q ? <p className="hint" data-testid="st-none">{t("st378.none", { q: st.q })}</p> : <div className="chips">{IDEAS[ar ? 1 : 0].map((w) => <button key={w} type="button" className="chip" onClick={() => go(w)}>{w}</button>)}</div>)}
        {err && <p className="hint warnline" role="alert">{err}</p>}{busy === "look" && !st.items.length && <p className="hint busy" role="status">{t("st378.looking")}</p>}
        <div className="stg378">{st.items.filter((x) => x.kind === kind).map((x) => { const id = x.source + x.id; return <div key={id} className="sti378"><button type="button" className="libp" disabled={!!busy} aria-busy={busy === id} aria-label={t("st378.add", { name: x.title || NAME[x.source] })} onClick={() => void add(x)} data-testid="st-item" style={{ aspectRatio: x.w && x.h ? `${x.w}/${x.h}` : "16/9" }}
          onPointerEnter={(e) => { const v = e.currentTarget.querySelector("video"); if (v && e.pointerType === "mouse") { if (!v.src) v.src = v.dataset.src || ""; void v.play().catch(() => undefined); } }} onPointerLeave={(e) => e.currentTarget.querySelector("video")?.pause()}>
          <img src={x.thumb} alt="" loading="lazy" referrerPolicy="no-referrer" />{x.preview && <video data-src={x.preview} muted loop playsInline preload="none" tabIndex={-1} />}<span className="plus"><Icon name={busy === id ? "loop" : "plus"} size={14} /></span>{!!x.dur && <i>{Math.floor(x.dur / 60)}:{String(Math.round(x.dur % 60)).padStart(2, "0")}</i>}</button>
          <small><span dir="auto">{x.by || ""}</span>{x.page && <a href={x.page} target="_blank" rel="noopener noreferrer">{NAME[x.source]}</a>}</small></div>; })}</div>
        {st.more && st.items.length > 0 && <Btn icon="plus" disabled={!!busy} onClick={() => void look(keep.q, keep.kind, keep.page + 1)} testid="st-more">{t("st378.more")}</Btn>}</>}
    <p className="hint">{t("st378.free")}</p>
  </div>);
}
