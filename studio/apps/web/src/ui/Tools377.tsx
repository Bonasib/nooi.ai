// (v377) The tools beside the timeline: one narrow column of icons — how the pointer edits (select, ripple, roll, slip, slide), then
// what is done to the picked clip. Names show on hover. The column makes a second row of icons when the timeline is short, so
// nothing is ever hidden. On phones the tools stay in the bar above the timeline and in the clip's own bar.
import { useTranslation } from "react-i18next";
import { useLayoutEffect, useRef, useState } from "react";
import { Btn, Icon } from "@nooi/ui";
import { editor, ui, useProject, useUI } from "../state";
import type { Tool } from "../state";
import * as A from "../actions";
import { runAction } from "../registry393";
import { AiHub, SpeedMenu, VoiceButton } from "./Shell";
import { NestButtons } from "./Grade278";
import { keyAll } from "./Timeline";

const TOOLS: Tool[] = ["select", "ripple", "roll", "slip", "slide"];
export function ToolColumn() {
  const { t } = useTranslation(); useProject(); const tool = useUI((s) => s.tool); const pro = useUI((s) => s.level) === "pro"; const none = !editor.selection.length;
  const ref = useRef<HTMLDivElement>(null); const [cols, setCols] = useState(1);
  useLayoutEffect(() => { const el = ref.current; if (!el) return; const fit = () => { const kids = [...el.children] as HTMLElement[]; const h = kids.reduce((n, k) => n + (k.classList.contains("tsep") ? 9 : 34), 0) + 12; setCols(h > el.clientHeight ? 2 : 1); }; fit(); const ro = new ResizeObserver(fit); ro.observe(el); return () => ro.disconnect(); }, [pro]);
  return (
    <div className={"tools377" + (cols > 1 ? " two" : "")} role="toolbar" aria-orientation="vertical" aria-label={t("tl.tools")} ref={ref} data-testid="tools">
      {(pro ? TOOLS : TOOLS.slice(0, 1)).map((k) => <button key={k} type="button" className="ns-btn icon" aria-pressed={tool === k} aria-label={t("tool." + k)} title={t("tool." + k)} onClick={() => ui.set({ tool: k })} data-testid={"tool-" + k}><Icon name={k} /></button>)}
      <i className="tsep" aria-hidden="true" />
      <Btn icon="split" label={t("act.split")} kbd="S" onClick={() => runAction("split")} testid="split" />
      <Btn icon="crop" label={t("rf.title")} onClick={() => ui.set({ reframeOpen: true })} disabled={none} testid="reframe-open" />
      <SpeedMenu />
      <Btn icon="copy" label={t("act.duplicate")} kbd="Ctrl+D" onClick={A.duplicate} disabled={none} />
      {pro && <><Btn icon="freeze" label={t("insp.freeze")} onClick={A.freeze} disabled={none} />
        <Btn icon="keyframe" label={t("tb.keyframe")} onClick={keyAll} disabled={editor.selection.length !== 1} testid="tb-keyframe" />
        <Btn icon="color" label={t("insp.color")} onClick={() => ui.set({ inspector: "color" })} disabled={none} testid="tb-color" />
        <Btn icon="detach" label={t("insp.detach")} onClick={A.detach} disabled={none} /><NestButtons /></>}
      <VoiceButton /><AiHub />
      <i className="tsep" aria-hidden="true" />
      <Btn icon="trash" label={t("act.delete")} kbd="Del" onClick={() => A.del(false)} disabled={none} testid="delete" />
      {pro && <Btn icon="gap" label={t("act.rippleDelete")} kbd="Shift+Del" onClick={() => A.del(true)} disabled={none} testid="ripple-delete" />}
    </div>
  );
}
