// (v231) The studio inside the site: the site's own sections along the top, each opening that page of nooi.ai.
// (v282) The owner: "the menu changes between pages — Home shows one list, the editor another, though it's the same thing".
// The studio had its own lists ("Studio · New", "Apps", "Plans") and showed them only from 1100 px. Now it draws the site's own
// top menu: the sections, their tools, icons, colours and one-line descriptions are the ones nooi.ai's bar wrote to
// localStorage ("nooi.nav282", same origin) the last time it was built; before the first visit there, a fixed copy of the same
// sections is used. Same mechanism as the site: from 768 px every section by name, pointing at one (or its arrow, or ↓) opens
// its tools, what doesn't fit goes under "More"; on a phone the menu button lists the same sections. The editor is "Edit".
// (v377) The bar itself is gone from the editor: the sections open from the logo, so the editor has one header row.
import { useTranslation } from "react-i18next";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@nooi/ui";
import { at } from "../site";
import { ui, useUI } from "../state";
import { api } from "../api";

type Tool = { v: string; en: string; ar: string; svg?: string; d?: [string, string] | null };
type Sec = { id: string; go: string; en: string; ar: string; svg?: string; hub?: string; d?: [string, string] | null; tools: Tool[] };

// the site's sections when this browser hasn't opened nooi.ai yet (the same names and order as its bar)
const FALLBACK: Sec[] = ([["home", "home", "Home", "الرئيسية"], ["explore", "discover", "Explore", "استكشف"], ["image", "image", "Image", "صورة"], ["video", "video", "Video", "فيديو"],
  ["audio", "voice", "Audio", "صوت"], ["chars", "chars", "Characters", "الشخصيات"], ["world", "world", "3D", "ثلاثي الأبعاد"], ["edit", "edit", "Edit", "تحرير"],
  ["calendar", "calendar", "Publish", "النشر"], ["auto", "crew", "Agents", "الوكلاء"], ["more", "sketch", "Extras", "إضافات"], ["apps", "apps", "All tools", "كل الأدوات"]] as const)
  .map(([id, go, en, ar]) => ({ id, go, en, ar, tools: [] }));
export function navSecs(): Sec[] {
  try { const j = JSON.parse(localStorage.getItem("nooi.nav282") || "null"); if (j && Array.isArray(j.secs) && j.secs.length) return j.secs as Sec[]; } catch { /* a private window: the fixed copy */ }
  return FALLBACK;
}
const HERE = "edit";   // this page is the site's Video editor, in the Edit section
export const SITE_PAGES: [string, string, string][] = FALLBACK.map((s) => [s.go, s.en, s.ar]);   // (kept for older callers)
export const pageHref = (id: string) => (id === "studio" || id === "edit" ? at("/studio/") : at("/?view=" + id));   // (v232: home too — "/" alone could reopen the page the site remembered)
const svgOf = (s?: string) => (s && s.startsWith("<svg") ? { __html: s } : undefined);

export const TILE = <svg viewBox="120 576 1760 848" aria-hidden="true"><path d="M205 1367V861A200.5 200.5 0 0 1 606 861V1138A199 199 0 0 0 1004 1138V1056A197.5 197.5 0 0 1 1399 1056V1114A198.5 198.5 0 0 0 1796 1114V889" fill="none" stroke="#C1FF72" strokeWidth="153" /></svg>;
/** (v377) the site behind the logo: tap it for every section of nooi.ai (the same ones as the site's bar), your library and your
 *  account; on a phone the language, the theme and the credits too */
export function SiteMenu({ phone }: { phone?: boolean }) {
  const { i18n, t } = useTranslation(); const ar = i18n.language === "ar"; const [open, setOpen] = useState(false); const ref = useRef<HTMLDivElement>(null);
  const theme = useUI((s) => s.theme); const lang = useUI((s) => s.lang); const [me, setMe] = useState(api.me); useEffect(() => api.on(() => setMe({ ...api.me })), []);
  // (v360, N16) closes on a pick, a tap outside or Escape — and Escape gives the focus back to the menu button
  useEffect(() => { if (!open) return; const f = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); setOpen(false); ref.current?.querySelector<HTMLElement>("[data-testid=site-menu]")?.focus(); } };
    addEventListener("pointerdown", f); addEventListener("keydown", k, true); return () => { removeEventListener("pointerdown", f); removeEventListener("keydown", k, true); }; }, [open]);
  return (<div className="smenu" ref={ref}>
    <button type="button" className="logo377" aria-expanded={open} aria-haspopup="menu" aria-label={ar ? "أقسام الموقع" : "Site menu"} title={ar ? "أقسام الموقع" : "Site menu"} onClick={() => setOpen(!open)} data-testid="site-menu">{TILE}<Icon name="chevron" size={14} /></button>
    {open && <div className="smenu-list" role="menu">
      {navSecs().map((s) => <a key={s.id} role="menuitem" onClick={() => setOpen(false)} href={pageHref(s.go)} aria-current={s.id === HERE ? "page" : undefined} data-testid={"site-" + s.id}>{s.svg && <i className="smi" aria-hidden="true" dangerouslySetInnerHTML={svgOf(s.svg)} />}{ar ? s.ar : s.en}</a>)}
      <hr />
      <a role="menuitem" href={at("/?view=library")} data-testid="site-library"><Icon name="template" size={16} />{t("ag377.library")}</a>
      <a role="menuitem" href={pageHref("account")} data-testid="site-account"><Icon name="users" size={16} />{me.name || (ar ? "حسابي" : "My account")}</a>
      {<div className={"smrow" + (phone ? "" : " wide")}>
        <button type="button" className="ns-btn" onClick={() => ui.set({ lang: lang === "ar" ? "en" : "ar" })} data-testid={phone ? "lang" : "site-lang"}><Icon name="globe" />{lang === "ar" ? "English" : "العربية"}</button>
        <button type="button" className="ns-btn icon" onClick={() => ui.set({ theme: theme === "dark" ? "light" : "dark" })} aria-label={t("ag377.theme")} data-testid="site-theme"><Icon name={theme === "dark" ? "moon" : "sun"} /></button>
        <a className="credits" href={pageHref("account")} data-testid={me.free ? "top-free" : "top-credits"}><Icon name="sparkle" size={14} />{me.free ? t("top.freeShort") : me.credits ?? "—"}</a></div>}
      <a className="sfree" role="menuitem" href={pageHref("account")}><Icon name="check" size={14} />{ar ? "المحرر مجاني في كل الباقات" : "Editor free in every plan"}</a></div>}
  </div>);
}
