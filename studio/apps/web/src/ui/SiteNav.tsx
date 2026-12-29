// (v383) The site's main row, the same on every page of nooi.ai and in both editors: the sections by name, and under each one its
// tools. The owner: "I want the site's main options in one row at the top, and under each option its tools, the editor too — I don't
// want it separate". (v377 had put the sections behind the editor's logo.) The sections, tools, icons, colours and lines are the ones
// the site's own bar wrote to localStorage "nooi.nav282"; before a first visit there, nav383.json — the same list, written out.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { KeyboardEvent as KE, PointerEvent as PE } from "react";
import { Icon } from "@nooi/ui";
import { ui, useUI } from "../state";
import { api } from "../api";
import { at } from "../site";
import { TILE, navSecs, pageHref } from "./SiteBar";
import type { Sec, Tool } from "./SiteBar";
import "./sitenav.css";

const svg = (s?: string) => (s && s.startsWith("<svg") ? { __html: s } : undefined);
const useMe = () => { const [me, set] = useState({ ...api.me }); useEffect(() => api.on(() => set({ ...api.me })), []); return me; };
const L = (ar: boolean, en: string, a: string) => (ar ? a : en);
/** the section's own page: in the editors "Edit" is where one already is */
const first = (s: Sec, here: string) => (s.id === "edit" ? pageHref(here) : pageHref(s.go));

function ToolLink({ t, ar, here, hub }: { t: Tool; ar: boolean; here: string; hub?: string }) {
  return <a role="menuitem" className="sn-tool" href={pageHref(t.v)} aria-current={t.v === here ? "page" : undefined} data-testid={"nav-tool-" + t.v}><i aria-hidden="true" style={hub ? ({ "--hub": hub } as React.CSSProperties) : undefined} dangerouslySetInnerHTML={svg(t.svg)} /><span><b>{ar ? t.ar : t.en}</b>{t.d && <small>{t.d[ar ? 1 : 0]}</small>}</span></a>;
}
// (v387) a tool with a clip of its own is a card: its still, and the film while the mouse or the keyboard is on it (the site: lib/menu387.js)
type Film = { src: string; poster: string }; type Films = Record<string, Film>;
let filmsP: Promise<Films> | null = null; const films = () => (filmsP = filmsP || api.req<{ menu?: Films }>("/v1/examples365").then((r) => r.menu || {}).catch((): Films => { filmsP = null; return {}; }));
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
function ToolCard({ t, ar, here, hub, f }: { t: Tool; ar: boolean; here: string; hub?: string; f: Film }) {
  const v = useRef<HTMLVideoElement>(null); const [on, setOn] = useState(false);
  const play = () => { const e = v.current; if (!e || still()) return; if (!e.src) e.src = at(f.src); e.muted = true; e.currentTime = 0; void e.play().catch(() => undefined); }, stop = () => { v.current?.pause(); setOn(false); };
  return <a role="menuitem" className="sn-tool sn-card" href={pageHref(t.v)} aria-current={t.v === here ? "page" : undefined} data-testid={"nav-tool-" + t.v} style={hub ? ({ "--hub": hub } as React.CSSProperties) : undefined} onPointerEnter={(e) => { if (e.pointerType === "mouse") play(); }} onPointerLeave={stop} onFocus={(e) => { if (e.currentTarget.matches(":focus-visible")) play(); }} onBlur={stop}>
    <span className="sn-film"><img src={at(f.poster)} alt="" decoding="async" /><video ref={v} className={on ? "on" : ""} muted loop playsInline preload="none" aria-hidden="true" tabIndex={-1} onPlaying={() => setOn(true)} /></span><span><b>{ar ? t.ar : t.en}</b>{t.d && <small>{t.d[ar ? 1 : 0]}</small>}</span></a>;
}
/** how many cards a section has: one film alone among lines looks like a mistake, so none under two */
const nFilms = (s: Sec | undefined, f: Films) => { const n = s ? s.tools.filter((t) => f[t.v]).length : 0; return n < 2 ? 0 : n; };
const cols = (n: number) => (n > 5 ? 3 : 2);   // (v389) cards in a row
/** computers and tablets. here: "edit" (nooi Studio) or "editroom" (Edit Room) */
export function SiteNav({ here }: { here: "edit" | "editroom" }) {
  const ar = useUI((s) => s.lang) === "ar", theme = useUI((s) => s.theme), me = useMe(); const [secs] = useState(navSecs); const [open, setOpen] = useState(""); const [fit, setFit] = useState({ n: secs.length, icons: true });
  const nav = useRef<HTMLElement>(null), row = useRef<HTMLDivElement>(null), pop = useRef<HTMLDivElement>(null), tm = useRef(0), sizer = useRef<HTMLDivElement>(null); const [x, setX] = useState(0); const [film, setFilm] = useState<Films>({}); useEffect(() => { const k = window.setTimeout(() => void films().then(setFilm), 3000); return () => clearTimeout(k); }, []); useEffect(() => { if (open) void films().then(setFilm); }, [open]);
  // how many sections fit: with their icons, then by name only, then the last ones go under "More" (Edit always stays)
  useLayoutEffect(() => { const m = () => { const W = row.current?.clientWidth || 0, z = sizer.current; if (!W || !z) return; const w = [...z.children].map((c) => (c as HTMLElement).offsetWidth), ic = 21, more = w.pop()!; const sum = (n: number, icons: boolean) => w.slice(0, n).reduce((a, b) => a + b + 2, 0) + (icons ? 0 : -ic * n); let icons = true, n = w.length; if (sum(n, true) > W) { icons = false; while (n > 3 && sum(n, false) + (n < w.length ? more : 0) > W) n--; } setFit((f) => (f.n === n && f.icons === icons ? f : { n, icons })); };
    m(); const o = new ResizeObserver(m); if (row.current) o.observe(row.current); void document.fonts?.ready.then(m); return () => o.disconnect(); }, [ar, secs]);
  const shut = () => { clearTimeout(tm.current); setOpen(""); };
  const show = (id: string, el: HTMLElement) => { clearTimeout(tm.current); const r = (el.closest(".sn-sec") || el).getBoundingClientRect(), n = nFilms(secs.find((s) => s.id === id), film), W = Math.min(n ? cols(n) * 262 + 26 : 580, innerWidth - 16); setX(Math.max(8, Math.min(ar ? r.right - W : r.left, innerWidth - W - 8))); setOpen(id); };
  useEffect(() => { if (!open) return; const f = (e: Event) => { if (!nav.current?.contains(e.target as Node)) shut(); }, k = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); const b = nav.current?.querySelector<HTMLElement>(`[data-sn="${open}"]`); shut(); b?.focus(); } }; addEventListener("pointerdown", f, true); addEventListener("keydown", k, true); addEventListener("resize", shut); return () => { removeEventListener("pointerdown", f, true); removeEventListener("keydown", k, true); removeEventListener("resize", shut); }; }, [open]);
  const enter = (id: string) => (e: PE<HTMLElement>) => { if (e.pointerType !== "mouse") return; const el = e.currentTarget; clearTimeout(tm.current); tm.current = window.setTimeout(() => show(id, el), open ? 0 : 110); }, leave = (e: PE<HTMLElement>) => { if (e.pointerType !== "mouse") return; clearTimeout(tm.current); tm.current = window.setTimeout(() => setOpen(""), 220); };
  const down = (id: string) => (e: KE<HTMLElement>) => { if (e.key !== "ArrowDown") return; e.preventDefault(); show(id, e.currentTarget); setTimeout(() => pop.current?.querySelector<HTMLElement>("a")?.focus(), 0); };
  const move = (e: KE<HTMLElement>) => { if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return; e.preventDefault(); const l = [...pop.current!.querySelectorAll<HTMLElement>("a")], i = l.indexOf(document.activeElement as HTMLElement); l[(i + (e.key === "ArrowDown" ? 1 : -1) + l.length) % l.length]?.focus(); };
  const rest = secs.slice(fit.n), cur = secs.find((s) => s.id === open), many = nFilms(cur, film);
  const face = (s: Sec) => <>{s.svg && <i className="sn-i" aria-hidden="true" style={{ "--hub": s.hub || undefined } as React.CSSProperties} dangerouslySetInnerHTML={svg(s.svg)} />}<span>{ar ? s.ar : s.en}</span></>;
  return (<nav className={"sitenav" + (fit.icons ? "" : " names")} ref={nav} aria-label={L(ar, "Site menu", "قائمة الموقع")} data-testid="sitenav">
    <a className="sn-logo" href={pageHref("home")} aria-label="nooi.ai" title={L(ar, "Home", "الرئيسية")} data-testid="nav-logo">{TILE}</a>
    <div className="sn-row" ref={row}>
      {secs.slice(0, fit.n).map((s) => { const many = s.tools.length > 1, on = s.id === "edit"; return <div key={s.id} className={"sn-sec" + (on ? " on" : "")} onPointerEnter={many ? enter(s.id) : () => open && setOpen("")} onPointerLeave={leave}>
        <a href={first(s, here)} aria-current={on ? "page" : undefined} onKeyDown={many ? down(s.id) : undefined} data-testid={"nav-" + s.id}>{face(s)}</a>
        {many && <button type="button" className="sn-c" aria-haspopup="menu" aria-expanded={open === s.id} aria-label={L(ar, "Tools in " + s.en, "أدوات " + s.ar)} data-sn={s.id} onClick={(e) => (open === s.id && e.detail === 0 ? shut() : show(s.id, e.currentTarget))}><Icon name="chevron" size={14} /></button>}</div>; })}
      {rest.length > 0 && <div className="sn-sec more" onPointerEnter={enter("__more")} onPointerLeave={leave}><button type="button" className="sn-m" aria-haspopup="menu" aria-expanded={open === "__more"} data-sn="__more" onClick={(e) => show("__more", e.currentTarget)} onKeyDown={down("__more")} data-testid="nav-rest"><span>{L(ar, "More", "المزيد")}</span><Icon name="chevron" size={14} /></button></div>}
      <div className="sn-sizer" ref={sizer} aria-hidden="true">{secs.map((s) => <div key={s.id} className="sn-sec"><a>{face(s)}</a>{s.tools.length > 1 && <span className="sn-c" />}</div>)}<div className="sn-sec"><button type="button" className="sn-m" tabIndex={-1}><span>{L(ar, "More", "المزيد")}</span><Icon name="chevron" size={14} /></button></div></div>
    </div>
    <div className="sn-end">
      <a className="sn-b" href={pageHref("library")} aria-label={L(ar, "My library", "مكتبتي")} title={L(ar, "My library", "مكتبتي")} data-testid="nav-library"><Icon name="template" size={16} /></a>
      <button type="button" className="sn-b" onClick={() => ui.set({ lang: ar ? "en" : "ar" })} lang={ar ? "en" : "ar"} aria-label={ar ? "English" : "العربية"} title={ar ? "English" : "العربية"} data-testid="lang"><Icon name="globe" size={16} /></button>
      <button type="button" className="sn-b" onClick={() => ui.set({ theme: theme === "dark" ? "light" : "dark" })} aria-label={L(ar, theme === "dark" ? "Light theme" : "Dark theme", theme === "dark" ? "المظهر الفاتح" : "المظهر الداكن")} data-testid="site-theme"><Icon name={theme === "dark" ? "moon" : "sun"} size={16} /></button>
      {me.signedIn && (me.free || me.credits != null) && <a className={"sn-cr" + (me.free ? " inf" : "")} href={pageHref("account")} title={me.free ? L(ar, "Unlimited credits", "رصيد غير محدود") : L(ar, "Credits", "الرصيد")} aria-label={me.free ? L(ar, "Unlimited credits", "رصيد غير محدود") : undefined} data-testid={me.free ? "top-free" : "top-credits"}><Icon name="sparkle" size={14} />{me.free ? "∞" : <b key={me.credits} className="sn-n">{me.credits}</b>}</a>}
      <a className="sn-b sn-me" href={pageHref("account")} aria-label={me.name || L(ar, "My account", "حسابي")} title={me.name || L(ar, "My account", "حسابي")} data-testid="nav-account">{me.signedIn && me.name ? <b>{[...me.name][0].toUpperCase()}</b> : <Icon name="users" size={16} />}</a></div>
    {open && <div className={"sn-pop" + (many ? " films" : "")} ref={pop} role="menu" aria-label={cur ? (ar ? cur.ar : cur.en) : L(ar, "More", "المزيد")} style={{ left: x, "--n": cols(many) } as React.CSSProperties} onPointerEnter={() => clearTimeout(tm.current)} onPointerLeave={leave} onKeyDown={move} data-testid="nav-pop">
      {cur && many ? <><div className="sn-cards">{cur.tools.filter((t) => film[t.v]).map((t) => <ToolCard key={t.v} t={t} ar={ar} here={here} hub={cur.hub} f={film[t.v]} />)}</div>{cur.tools.filter((t) => !film[t.v]).map((t) => <ToolLink key={t.v} t={t} ar={ar} here={here} hub={cur.hub} />)}</> : cur ? cur.tools.map((t) => <ToolLink key={t.v} t={t} ar={ar} here={here} hub={cur.hub} />) : rest.map((s) => <ToolLink key={s.id} t={{ v: s.go, en: s.en, ar: s.ar, svg: s.svg, d: s.d }} ar={ar} here={here} hub={s.hub} />)}</div>}
  </nav>);
}
/** phones: the logo opens the same sections, each with its tools under it; the language, the theme and the credits too */
export function SiteSheet({ here }: { here: "edit" | "editroom" }) {
  const ar = useUI((s) => s.lang) === "ar", theme = useUI((s) => s.theme), me = useMe(); const [on, setOn] = useState(false), [sec, setSec] = useState("edit"); const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!on) return; const f = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOn(false); }, k = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); setOn(false); ref.current?.querySelector<HTMLElement>("[data-testid=site-menu]")?.focus(); } }; addEventListener("pointerdown", f); addEventListener("keydown", k, true); return () => { removeEventListener("pointerdown", f); removeEventListener("keydown", k, true); }; }, [on]);
  return (<div className="smenu" ref={ref}>
    <button type="button" className="logo377" aria-expanded={on} aria-haspopup="menu" aria-label={L(ar, "Site menu", "أقسام الموقع")} onClick={() => setOn(!on)} data-testid="site-menu">{TILE}<Icon name="chevron" size={14} /></button>
    {on && <div className="smenu-list sn-sheet" role="menu">
      <div className="smrow"><button type="button" className="ns-btn" onClick={() => ui.set({ lang: ar ? "en" : "ar" })} data-testid="lang"><Icon name="globe" />{ar ? "English" : "العربية"}</button><button type="button" className="ns-btn icon" onClick={() => ui.set({ theme: theme === "dark" ? "light" : "dark" })} aria-label={L(ar, "Theme", "المظهر")} data-testid="site-theme"><Icon name={theme === "dark" ? "moon" : "sun"} /></button><a className="credits" href={pageHref("account")} data-testid={me.free ? "top-free" : "top-credits"}><Icon name="sparkle" size={14} />{me.free ? "∞" : me.credits ?? "—"}</a></div>
      {navSecs().map((s) => <div key={s.id} className="sn-acc"><div>{<a role="menuitem" href={first(s, here)} onClick={() => setOn(false)} aria-current={s.id === "edit" ? "page" : undefined} data-testid={"site-" + s.id}><i className="smi" aria-hidden="true" dangerouslySetInnerHTML={svg(s.svg)} />{ar ? s.ar : s.en}</a>}{s.tools.length > 1 && <button type="button" aria-expanded={sec === s.id} aria-label={L(ar, "Tools in " + s.en, "أدوات " + s.ar)} onClick={() => setSec(sec === s.id ? "" : s.id)} data-testid={"site-more-" + s.id}><Icon name="chevron" size={16} /></button>}</div>
        {sec === s.id && s.tools.length > 1 && <div className="sn-sub">{s.tools.map((t) => <a key={t.v} role="menuitem" href={pageHref(t.v)} aria-current={t.v === here ? "page" : undefined}>{ar ? t.ar : t.en}</a>)}</div>}</div>)}
      <hr /><a role="menuitem" href={pageHref("library")} data-testid="site-library"><Icon name="template" size={16} />{L(ar, "My library", "مكتبتي")}</a><a role="menuitem" href={pageHref("account")} data-testid="site-account"><Icon name="users" size={16} />{me.name || L(ar, "My account", "حسابي")}</a></div>}
  </div>);
}
