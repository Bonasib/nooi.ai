import { ReviewBtn } from "./Send378";   // (v378)
import { useTranslation } from "react-i18next";
import { Btn, Icon } from "@nooi/ui";
import { ASPECTS, aspectOf, duration } from "@nooi/editor-core";
import type { Aspect } from "@nooi/editor-core";
import { editor, ui, useProject, useUI, autosave } from "../state";
import * as A from "../actions";
import { CloudButton, FileMenu, HistoryMenu, WorkspaceSwitch, WorkspaceTabs } from "./Shell";
import { SiteNav, SiteSheet } from "./SiteNav";
import { NATIVE } from "../site";
import { ModePro } from "./Light380";
import { tc360 } from "../time360";

// (v377) One header row for the whole editor: the logo opens the site's own menu; the project beside it; the pages of the editing room
// (edit, audio, color, preview) in the middle; undo, format and Export at the end. Only Export wears the site's lime.
// (v383) Above it, on computers and tablets, the site's own row (SiteNav): the sections with their tools, language, theme, credits, account.
export function TopBar({ phone, site }: { phone?: boolean; site?: boolean } = {}) {
  const { t } = useTranslation(); const p = useProject();
  const pro = useUI((s) => s.level) === "pro";
  const aspect = aspectOf(p.width, p.height);   // (a phone: just the ratio)
  return (
    <>{site && !NATIVE && <SiteNav here="edit" />}<header className="topbar" role="banner">
      <h1 className="sr-only">{t("app.title")}</h1>
      {(!site || NATIVE) && <SiteSheet here="edit" />}
      <ModePro />
      <input className="pname" value={p.name} aria-label={t("top.name")} onChange={(e) => { editor.run("rename", (d) => { d.name = e.target.value.slice(0, 80); }); autosave(); }} />
      <FileMenu />
      <CloudButton />
      {!phone && <WorkspaceTabs />}
      <div className="tright">
        {!phone && <>
          <Btn icon="undo" ghost label={t("act.undo")} kbd="Ctrl+Z" onClick={A.undo} disabled={!editor.canUndo} testid="undo" />
          <Btn icon="redo" ghost label={t("act.redo")} kbd="Ctrl+Shift+Z" onClick={A.redo} disabled={!editor.canRedo} testid="redo" />
          {pro && <HistoryMenu />}
          <i className="tsep" aria-hidden="true" />
          <button type="button" className="ns-btn icon ghost kbtn" onClick={() => ui.set({ paletteOpen: true })} aria-label={t("palette.open")} title={t("palette.open") + " (Ctrl+K)"}><Icon name="search" /></button>
          <WorkspaceSwitch />
</>}
        <label className="fmt" title={t("top.format")}>
          <span className="sr-only">{t("top.format")}</span>
          <select value={aspect} onChange={(e) => A.format(e.target.value as Aspect)} aria-label={t("top.format")}>{ASPECTS.map((a) => <option key={a} value={a}>{phone ? a : a + " · " + t("aspect." + a.replace(":", "x"))}</option>)}</select>
          <small dir="ltr">{p.width}×{p.height} · {tc360(duration(p), p.fps)}</small>
        </label>
        <Btn icon="folder" ghost label={t("top.projects")} onClick={() => ui.set({ projectsOpen: true })} testid="projects" />
        <ReviewBtn />
        <Btn icon="export" primary onClick={() => ui.set({ exportOpen: true })} testid="export">{t("top.export")}</Btn>
      </div>
    </header></>
  );
}
