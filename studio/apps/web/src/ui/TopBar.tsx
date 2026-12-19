import { useTranslation } from "react-i18next";
import { Btn, Icon } from "@nooi/ui";
import { ASPECTS, aspectOf, duration } from "@nooi/editor-core";
import type { Aspect } from "@nooi/editor-core";
import { editor, ui, useProject, useUI, autosave } from "../state";
import * as A from "../actions";
import { at } from "../site";
import { CloudButton, FileMenu, WorkspaceSwitch } from "./Shell";
import { SiteMenu, TILE, pageHref } from "./SiteBar";
import { useEffect, useState } from "react";
import { api } from "../api";
import { tc360 } from "../time360";

const CREW = [["PR", "#2dd4a8"], ["WR", "#4dc3ff"], ["DR", "#f5a524"], ["CI", "#d9f43b"], ["AD", "#ff6b9a"], ["ED", "#c38bff"], ["SD", "#ff8a4d"], ["CL", "#7df9ff"], ["RV", "#a3a7b0"]];
export function TopBar({ slim }: { slim?: boolean } = {}) {
  const { t } = useTranslation(); const p = useProject(); const mate = useUI((s) => s.mate);
  const theme = useUI((s) => s.theme); const lang = useUI((s) => s.lang);
  const [me, setMe] = useState(api.me); useEffect(() => api.on(() => setMe({ ...api.me })), []);
  const aspect = aspectOf(p.width, p.height); const narrow = typeof matchMedia !== "undefined" && matchMedia("(max-width: 767px)").matches;   // (a phone: just the ratio)
  return (
    <header className="topbar" role="banner">
      <h1 className="sr-only">{t("app.title")}</h1>
      {slim && <><a className="shlogo" href={pageHref("home")} aria-label={t("x360.home")} title={t("x360.home")} data-testid="site-home">{TILE}</a><SiteMenu /></>}
      <input className="pname" value={p.name} aria-label={t("top.name")} onChange={(e) => { editor.run("rename", (d) => { d.name = e.target.value.slice(0, 80); }); autosave(); }} />
      <FileMenu />
      <CloudButton />
      <div className="tgroup">
        <WorkspaceSwitch />
        <button type="button" className={"matebtn" + (mate ? " on" : "")} aria-pressed={mate} onClick={() => ui.set({ mate: !mate })} data-testid="mate-open" title={t("mate.title")}><Icon name="sparkle" size={16} /><span>{t("mate.title")}</span></button>
        <button type="button" className="ns-btn kbtn" onClick={() => ui.set({ paletteOpen: true })} aria-label={t("palette.open")} title={t("palette.open") + " (Ctrl+K)"}><Icon name="search" size={14} /><span className="kword">{t("palette.search")}</span><kbd>⌘K</kbd></button>
        <a className="crew" href={at("/#crew")} title={t("top.crew")} aria-label={t("top.crew")}>{CREW.slice(0, 4).map(([n, c]) => <i key={n} style={{ background: c }}>{n}</i>)}<b>9</b></a>
      </div>
      <div className="tright">
        <label className="fmt" title={t("top.format")}>
          <span className="sr-only">{t("top.format")}</span>
          <select value={aspect} onChange={(e) => A.format(e.target.value as Aspect)} aria-label={t("top.format")}>{ASPECTS.map((a) => <option key={a} value={a}>{narrow ? a : a + " · " + t("aspect." + a.replace(":", "x"))}</option>)}</select>
          <small dir="ltr">{p.width}×{p.height} · {tc360(duration(p), p.fps)}</small>
        </label>
        {slim && <span className="tsite">
          <button type="button" className="tbtn" onClick={() => ui.set({ theme: theme === "dark" ? "light" : "dark" })} aria-label={t("top.theme")} title={t("top.theme")} data-testid="site-theme"><Icon name={theme === "dark" ? "moon" : "sun"} size={16} /></button>
          <button type="button" className="tbtn" onClick={() => ui.set({ lang: lang === "ar" ? "en" : "ar" })} aria-label={lang === "ar" ? "English" : "العربية"} title={lang === "ar" ? "English" : "العربية"} data-testid="lang"><Icon name="globe" size={16} /></button>
          <a className="tbtn credits" href={pageHref("account")} title={me.free ? t("top.free") : t("top.credits")} data-testid={me.free ? "top-free" : "top-credits"}><Icon name="sparkle" size={14} />{me.free ? "" : me.credits ?? "—"}</a>
          <a className="tbtn" href={pageHref("account")} aria-label={t("x360.account")} title={me.name || t("x360.account")} data-testid="site-account">{([...(me.name || "").trim()][0] || "N").toUpperCase()}</a>
        </span>}
        <Btn icon="folder" label={t("top.projects")} onClick={() => ui.set({ projectsOpen: true })} testid="projects" />
        <Btn icon="export" primary onClick={() => ui.set({ exportOpen: true })} testid="export">{t("top.export")}</Btn>
      </div>
    </header>
  );
}
