import { ReviewBtn } from "./Send378";   // (v378)
import { useTranslation } from "react-i18next";
import { Btn, Icon } from "@nooi/ui";
import { ASPECTS, aspectOf, duration } from "@nooi/editor-core";
import type { Aspect } from "@nooi/editor-core";
import { editor, ui, useProject, useUI, autosave } from "../state";
import * as A from "../actions";
import { CloudButton, FileMenu, LevelSwitch380, HistoryMenu, WorkspaceSwitch, WorkspaceTabs } from "./Shell";
import { SiteMenu, pageHref } from "./SiteBar";
import { useEffect, useState } from "react";
import { api } from "../api";
import { tc360 } from "../time360";

// (v377) One header row for the whole editor: the logo opens the site's own menu; the project beside it; the pages of the editing room
// (edit, audio, color, preview) in the middle; undo, format and Export at the end. Only Export wears the site's lime.
export function TopBar({ phone }: { phone?: boolean } = {}) {
  const { t } = useTranslation(); const p = useProject();
  const theme = useUI((s) => s.theme); const lang = useUI((s) => s.lang); const pro = useUI((s) => s.level) === "pro";
  const simple = !pro;
  const [me, setMe] = useState(api.me); useEffect(() => api.on(() => setMe({ ...api.me })), []);
  const aspect = aspectOf(p.width, p.height);   // (a phone: just the ratio)
  return (
    <header className="topbar" role="banner">
      <h1 className="sr-only">{t("app.title")}</h1>
      <SiteMenu phone={phone} />
      <input className="pname" value={p.name} aria-label={t("top.name")} onChange={(e) => { editor.run("rename", (d) => { d.name = e.target.value.slice(0, 80); }); autosave(); }} />
      <FileMenu />
      <CloudButton />
      <LevelSwitch380 />
      {!phone && pro && <WorkspaceTabs />}
      <div className="tright">
        {!phone && <>
          <Btn icon="undo" ghost label={t("act.undo")} kbd="Ctrl+Z" onClick={A.undo} disabled={!editor.canUndo} testid="undo" />
          <Btn icon="redo" ghost label={t("act.redo")} kbd="Ctrl+Shift+Z" onClick={A.redo} disabled={!editor.canRedo} testid="redo" />
          {pro && <HistoryMenu />}
          <i className="tsep" aria-hidden="true" />
          <button type="button" className="ns-btn icon ghost kbtn" onClick={() => ui.set({ paletteOpen: true })} aria-label={t("palette.open")} title={t("palette.open") + " (Ctrl+K)"}><Icon name="search" /></button>
          {pro && <WorkspaceSwitch />}
          <span className="tsite">
            <button type="button" className="ns-btn icon ghost" onClick={() => ui.set({ theme: theme === "dark" ? "light" : "dark" })} aria-label={t("top.theme")} title={t("top.theme")} data-testid="site-theme"><Icon name={theme === "dark" ? "moon" : "sun"} /></button>
            <button type="button" className="ns-btn icon ghost" onClick={() => ui.set({ lang: lang === "ar" ? "en" : "ar" })} aria-label={lang === "ar" ? "English" : "العربية"} title={lang === "ar" ? "English" : "العربية"} data-testid="lang"><Icon name="globe" /></button>
            <a className="credits" href={pageHref("account")} title={me.free ? t("top.free") : t("top.credits")} data-testid={me.free ? "top-free" : "top-credits"}><Icon name="sparkle" size={14} />{me.free ? t("top.freeShort") : me.credits ?? "—"}</a>
          </span></>}
        <label className="fmt" title={t("top.format")}>
          <span className="sr-only">{t("top.format")}</span>
          <select value={aspect} onChange={(e) => A.format(e.target.value as Aspect)} aria-label={t("top.format")}>{ASPECTS.map((a) => <option key={a} value={a}>{phone ? a : a + " · " + t("aspect." + a.replace(":", "x"))}</option>)}</select>
          <small dir="ltr">{p.width}×{p.height} · {tc360(duration(p), p.fps)}</small>
        </label>
        {!simple && <><Btn icon="folder" ghost label={t("top.projects")} onClick={() => ui.set({ projectsOpen: true })} testid="projects" />
        <ReviewBtn />
        <Btn icon="export" primary onClick={() => ui.set({ exportOpen: true })} testid="export">{t("top.export")}</Btn></>}
      </div>
    </header>
  );
}
