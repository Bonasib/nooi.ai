// (v377) The agents in the editor: a narrow column with the nine of them, a conversation with each (or with all), and the cursor
// with the agent's name on the timeline while it works. On a phone the same conversation opens from the round button.
import { useTranslation } from "react-i18next";
import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { Btn, Icon } from "@nooi/ui";
import * as C from "@nooi/editor-core";
import type { MediaClip } from "@nooi/editor-core";
import { editor, markPick, playerRef, toast, ui, useProject, useUI } from "../state";
import { api } from "../api";
import * as A from "../actions";
import { at } from "../site";
import { askAI285, understandAll } from "../mate";
import type { Card } from "../mate";
import { AGENTS377, TEAM377, agent377, agentOf377, auto377, chat377, chatFor377, clear377, cursor377, patch377, put377, run377, say377, setAuto377, undo377 } from "../crew377";
import type { Agent, AgentId, Msg377, Shot377, Step377 } from "../crew377";
import { asksShot377, findShots377 } from "../shots377";
import { useSyncExternalStore } from "react";

const useChat = () => useSyncExternalStore(chat377.subscribe, chat377.get);
const tint = (a: Agent) => ({ "--ag": a.color }) as CSSProperties;
/** an agent's face (its plush, cropped to the head); the team is nooi's own spark */
export function Face377({ a, size = 32 }: { a: Agent; size?: number }) {
  return <i className={"face377" + (a.img ? "" : " team")} style={{ ...tint(a), width: size, height: size, ...(a.img ? { backgroundImage: `url(${a.img})` } : {}) }} aria-hidden="true">{!a.img && <Icon name="sparkle" size={size > 30 ? 18 : 14} />}</i>;
}

/** the column of agents at the edge of the editor (computers and tablets) */
export function AgentColumn() {
  const { t } = useTranslation(); const open = useUI((s) => s.mate); const who = useUI((s) => s.who); const w = useChat().working;
  const tap = (id: AgentId) => ui.set((s) => ({ who: id, mate: !(s.mate && s.who === id) }));
  const one = (a: Agent) => { const tip = a.id === "team" ? say377(a.name) : t("ag377.talk", { name: say377(a.name), role: say377(a.role) });
    return <button key={a.id} type="button" className={"agb377" + (w === a.id ? " busy" : "")} style={tint(a)} aria-pressed={open && who === a.id} aria-label={tip} title={tip + (a.id === "team" ? "" : "\n" + say377(a.job))} onClick={() => tap(a.id)} data-testid={a.id === "team" ? "mate-fab" : "agent-" + a.id}><Face377 a={a} /></button>; };
  return <nav className="agcol377" aria-label={t("ag377.label")} data-testid="agents">{one(TEAM377)}<i className="agline" aria-hidden="true" />{AGENTS377.map(one)}</nav>;
}

/** the moments that were found: go there when it is on the timeline, or add it */
export function Shots377({ shots }: { shots: Shot377[] }) {
  const { t } = useTranslation(); const p = useProject();
  const onTl = (s: Shot377) => p.tracks.flatMap((tr) => tr.clips).find((c) => { if (c.type !== "media" || c.asset !== s.asset) return false; if (p.assets[s.asset]?.kind === "image") return true; const k = c.in + c.dur * c.speed; return s.t >= c.in - 0.05 && s.t <= k + 0.05; }) as MediaClip | undefined;
  const go = (s: Shot377) => { const c = onTl(s); if (!c) return; markPick(); editor.select([c.id]); playerRef.current?.seek(p.assets[s.asset]?.kind === "image" ? c.start : Math.max(c.start, Math.min(C.clipEnd(c) - 0.04, c.start + (s.t - c.in) / (c.speed || 1)))); };
  const add = (s: Shot377) => { const a = p.assets[s.asset]; if (!a) return; if (a.kind !== "image" && !C.exactDur(a)) { A.addAsset(a); return; }
    const c = A.run("add", (q) => { const n = C.addAssetClip(q, q.assets[a.id], C.mainTrackEnd(q, "video"), null) as MediaClip; if (a.kind === "video") { const all = C.exactDur(a) || n.dur; const len = Math.min(4, all); n.in = Math.max(0, Math.min(all - len, s.t - len / 2)); n.dur = len; } return n; });
    markPick(); editor.select([c.id]); playerRef.current?.seek(c.start); };
  return <div className="shots377" data-testid="shots">{shots.map((s, i) => { const a = p.assets[s.asset]; if (!a) return null; const here = !!onTl(s); return (
    <div key={i} className="shot377"><button type="button" className="shotp" onClick={() => (here ? go(s) : add(s))} title={here ? t("ag377.go") : t("ag377.add")} data-testid={"shot-" + i}><img src={s.pic} alt={s.why || a.name} />{a.kind === "video" && <i dir="ltr">{Math.floor(s.t / 60) + ":" + String(Math.floor(s.t % 60)).padStart(2, "0")}</i>}</button>
      <span className="shotn" dir="auto">{s.why || a.name}</span>
      <span className="shotb">{here && <Btn icon="target" ghost label={t("ag377.go")} onClick={() => go(s)} />}<Btn icon="plus" ghost label={t("ag377.add")} onClick={() => add(s)} testid={"shot-add-" + i} /></span></div>); })}</div>;
}

/** what a search says when it is over */
export function shotSay377(t: (k: string, o?: Record<string, unknown>) => string, q: string, r: Awaited<ReturnType<typeof findShots377>>): string {
  return r.why ? t("ag377." + r.why) : r.shots.length ? t("ag377.found", { count: r.shots.length, n: r.looked }) : t("ag377.notFound", { n: r.looked, q });
}

export function AgentChat({ docked }: { docked?: boolean }) {
  const { t } = useTranslation(); const open = useUI((s) => s.mate); const who = useUI((s) => s.who) as AgentId; const mq = useUI((s) => s.mateQ); useUI((s) => s.lang); const p = useProject();
  const chat = useChat(); const [q, setQ] = useState(""); const [auto, setAuto] = useState(auto377); const [thinking, setThinking] = useState(false); const [busy, setBusy] = useState(-1);
  const cur = useRef<{ id: number; who: AgentId; cards: Card[] } | null>(null); const end = useRef<HTMLDivElement>(null); const askRef = useRef<((s: string) => Promise<void>) | null>(null);
  useEffect(() => { chatFor377(); }, [p.id]);
  // (v325) an idea tapped elsewhere (the motion gallery's examples) opens the agents with its words, read at once
  useEffect(() => { if (open && mq && askRef.current) { ui.set({ mateQ: null }); void askRef.current(mq); } }, [open, mq]);
  const a = agent377(who), list = (chat.proj === p.id && chat.log[who]) || [];
  useEffect(() => { end.current?.scrollIntoView({ block: "nearest" }); }, [list.length, thinking, open, who, list[list.length - 1]?.steps?.filter((s) => s.state !== "wait").length]);
  if (!open) return docked ? null : <button type="button" className="agfab285" onClick={() => ui.set({ mate: true })} aria-label={t("mate.title")} title={t("mate.title")} data-testid="mate-fab"><Icon name="sparkle" size={20} /></button>;

  const stepsOf = (cards: Card[]): Step377[] => cards.map((c) => ({ title: c.title, who: who === "team" ? agentOf377(c.title) : who, state: "wait" }));
  const mark = (id: number) => (i: number, st: Step377["state"]) => { const m = (chat377.get().log[who] || []).find((x) => x.id === id); if (m?.steps) patch377(who, id, { steps: m.steps.map((s, k) => (k === i ? { ...s, state: st } : s)) }); };
  const go = async (id: number, cards: Card[], which: number[]) => {
    const prev = (chat377.get().log[who] || []).find((x) => x.id === id)?.undo || 0; setBusy(which.length === 1 ? which[0] : 0);
    const r = await run377(cards, which, who, mark(id)); setBusy(-1);
    patch377(who, id, { undo: prev + r.undo, undone: false }); if (!auto || !r.ok) toast(r.ok ? t("mate.applied") : t("mate.failed"), r.ok ? "ok" : "warn");
  };
  const ask = async (s0 = q) => {
    const s = s0.trim(); if (!s) return; setQ(""); if (matchMedia("(max-width: 767px)").matches) (document.activeElement as HTMLElement | null)?.blur?.(); put377(who, { me: true, who, text: s }); cur.current = null;
    const shot = asksShot377(s);
    if (shot) { setThinking(true); const r = await findShots377(shot); setThinking(false); put377(who, { who, text: shotSay377(t, shot, r), shots: r.shots }); return; }
    let { cards, missed } = understandAll(s, t); let ai = false;
    if (missed.length) {   // (v305) the parts the device couldn't read go to the text AI; its steps join the plan, and what stays unread is said
      setThinking(true);
      try { const more = await askAI285(cards.length ? missed.join("، ") : s, t, (path, o) => api.req(path, o)); if (more.length) { const have = new Set(cards.map((c) => c.title)); cards = [...cards, ...more.filter((c) => !have.has(c.title))]; missed = []; ai = true; } } catch { /* no text AI or signed out: the local answer stands */ }
      setThinking(false);
    }
    const id = put377(who, { who, text: cards.length ? "" : t("mate.none"), steps: stepsOf(cards), missed: cards.length ? missed : [], ai }); cur.current = { id, who, cards };
    if (auto && cards.length) await go(id, cards, cards.map((_c, i) => i));
  };
  askRef.current = ask;
  const takeBack = (m: Msg377) => { undo377(m.undo || 0); patch377(who, m.id, { undone: true, undo: 0 }); toast(t("ag377.undone"), "ok"); };
  const last = list[list.length - 1]?.id; const swap = (v: boolean) => { setAuto377(v); setAuto(v); };
  return (
    <aside className={"mate chat377" + (docked ? " docked" : "") + (list.length ? " has" : "")} role="complementary" aria-label={say377(a.name)} style={tint(a)} data-testid="mate">
      <div className="mhead"><Face377 a={a} size={36} /><div className="chn"><h2 className="ns-h2">{say377(a.name)}</h2><small>{say377(a.role)}</small></div><span className="sp" />
        {list.length > 0 && <Btn icon="trash" ghost label={t("ag377.clear")} onClick={() => { cur.current = null; clear377(who); }} testid="mate-clear" />}
        <Btn icon="close" ghost label={t("insp.close")} onClick={() => ui.set({ mate: false })} testid="mate-close" /></div>
      {!docked && <div className="agrow377" role="tablist" aria-label={t("ag377.label")}>{[TEAM377, ...AGENTS377].map((x) => <button key={x.id} type="button" role="tab" className="agb377" style={tint(x)} aria-selected={who === x.id} aria-label={say377(x.name) + " · " + say377(x.role)} title={say377(x.name)} onClick={() => ui.set({ who: x.id })} data-testid={"agent-" + x.id}><Face377 a={x} size={34} /></button>)}</div>}
      <div className="mbody" aria-live="polite">
        <div className="hello377"><p>{say377(a.job)}.</p><div className="chips">{a.ask.map((x) => <button key={x[0]} type="button" className="chip" onClick={() => void ask(say377(x))}>{say377(x)}</button>)}</div></div>
        {list.map((m) => { const live = cur.current?.id === m.id && m.id === last ? cur.current : null; const steps = m.steps || []; const did = steps.length > 0 && steps.every((s) => s.state === "ok"), bad = steps.some((s) => s.state === "bad");
          return m.me ? <p key={m.id} className="mine377" dir="auto">{m.text}</p> : (
          <div key={m.id} className="ans377" data-testid={m.id === last ? "mate-last" : undefined}><Face377 a={a} size={24} /><div className="ansb">
            {steps.length > 0 ? <p>{m.undone ? t("ag377.undone") : bad ? t("ag377.stopped") : did ? t("ag377.did") : t("ag377.plan")}</p> : <p dir="auto" data-testid={live ? "mate-none" : undefined}>{m.text}</p>}
            {steps.length > 0 && <ol className={"steps377" + (m.undone ? " undone" : "")}>{steps.map((s, i) => <li key={i} className={s.state + (live ? " mcard" + (s.state === "ok" ? " done" : "") : "")} data-testid={live ? "mate-card-" + i : undefined}>
              {who === "team" && <Face377 a={agent377(s.who)} size={22} />}<span dir="auto">{s.title}</span>
              {live && s.state === "wait" && !auto ? <Btn icon="play" disabled={busy >= 0} onClick={() => void go(m.id, live.cards, [i])} testid={"mate-apply-" + i}>{t("mate.apply")}</Btn>
                : <i className="st" role="img" aria-label={s.state === "ok" ? t("mate.done") : s.state === "run" ? t("mate.working") : ""}>{s.state === "ok" ? <Icon name="check" size={14} /> : s.state === "bad" ? <Icon name="close" size={14} /> : s.state === "run" ? <b className="spin292" /> : null}</i>}</li>)}</ol>}
            {(m.missed || []).length > 0 && <p className="hint warn" dir="auto" data-testid={m.id === last ? "mate-missed" : undefined}>{t("mate.missed", { list: m.missed!.map((x) => "«" + x.slice(0, 60) + "»").join(" · ") })}</p>}
            {m.shots && m.shots.length > 0 && <Shots377 shots={m.shots} />}
            {live && !auto && steps.length > 1 && steps.some((s) => s.state === "wait") && <Btn icon="play" primary disabled={busy >= 0} onClick={() => void go(m.id, live.cards, steps.map((s, i) => (s.state === "ok" ? -1 : i)).filter((i) => i >= 0))} testid="mate-all">{t("mate.doAll")}</Btn>}
            {m.id === last && !!m.undo && !m.undone && busy < 0 && <Btn icon="undo" onClick={() => takeBack(m)} testid="mate-back">{t("ag377.undo")}</Btn>}
          </div></div>); })}
        {thinking && <div className="ans377"><Face377 a={a} size={24} /><div className="ansb"><p className="hint busy" data-testid="mate-thinking"><b className="spin292" />{t("mate.asking")}</p></div></div>}
        <div ref={end} />
      </div>
      <form className="mateask377" onSubmit={(e) => { e.preventDefault(); void ask(); }}>
        <textarea className="ns-input" rows={2} dir={q ? "auto" : undefined} value={q} onChange={(e) => setQ(e.target.value)} placeholder={who === "team" ? t("ag377.phTeam") : t("ag377.ph", { name: say377(a.name) })} aria-label={t("ag377.ph", { name: say377(a.name) })} data-testid="mate-q"
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void ask(); } }} />
        <div className="askrow"><div className="ns-seg" role="group">{[true, false].map((v) => <button key={String(v)} type="button" aria-pressed={auto === v} title={t(v ? "ag377.doTip" : "ag377.askTip")} onClick={() => swap(v)} data-testid={v ? "mate-auto" : "mate-ask"}>{t(v ? "ag377.do" : "ag377.ask")}</button>)}</div>
          <button type="submit" className="send377" disabled={!q.trim() || thinking || busy >= 0} aria-label={t("ag377.send")} title={t("ag377.send")} data-testid="mate-go"><Icon name="play" size={16} /></button></div>
        <p className="hint small" data-testid="mate-connect">{t("ag377.small")} {t("ag371.connect")} <a href={at("/?view=integrations")} target="_blank" rel="noreferrer">{t("ag371.how")}</a></p>
      </form>
    </aside>
  );
}

export function AgentCursor() {
  const c = useSyncExternalStore(cursor377.subscribe, cursor377.get).c; if (!c) return null;
  return <div className={"cur377" + (c.x > innerWidth - 250 ? " fx" : "") + (c.y > innerHeight - 70 ? " fy" : "")} style={{ "--ag": c.color, transform: `translate(${Math.round(c.x)}px, ${Math.round(c.y)}px)` } as CSSProperties} role="status" data-testid="agent-cursor">
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M2 1.500 14 7.200 8.600 9 6.500 14.300z" /></svg>
    <span className="cpill">{c.img && <i style={{ backgroundImage: `url(${c.img})` }} />}<b>{c.name}</b><small dir="auto">{c.what}</small></span></div>;
}
