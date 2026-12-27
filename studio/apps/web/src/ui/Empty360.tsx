// (v360, QA N34) An empty edit explains itself on the preview: bring your media, open one of your projects, or try a labelled demo
// (a short title that says it is a demo — delete it any time). It goes as soon as anything is on the timeline.
import { useTranslation } from "react-i18next";
import { Btn, Promo } from "@nooi/ui";
import * as C from "@nooi/editor-core";
import { editor, ui, useProject } from "../state";
import * as A from "../actions";
import { Examples380 } from "./Light380";

export function Empty360() {
  const { t } = useTranslation(); const p = useProject();
  if (p.tracks.some((tr) => tr.clips.length)) return null;
  const importNow = () => { ui.set({ rail: "media", panelOpen: true }); setTimeout(() => document.querySelector<HTMLInputElement>('[data-testid="file-input"]')?.click(), 60); };
  const demo = () => { A.run("demo", (d) => { const c = C.textClip(t("x360.demoText"), 0, { dur: 5 } as never); c.dur = 5; c.name = t("x360.demoName"); C.addClip(d, c); }); editor.select([]); };
  return (<div className="empty360" data-testid="empty360">
    <Promo as="h2" text={t("x360.emptyTitle")} />
    <p className="ns-sub">{t("x360.emptyBody")}</p>
    <div className="row">
      <Btn icon="upload" primary onClick={importNow} testid="e360-import">{t("x360.emptyImport")}</Btn>
      <Btn icon="folder" onClick={() => ui.set({ projectsOpen: true })} testid="e360-projects">{t("x360.emptyProjects")}</Btn>
      <Btn icon="text" onClick={demo} testid="e360-demo">{t("x360.emptyDemo")}</Btn>
    </div>
    <Examples380 />
  </div>);
}
