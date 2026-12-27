import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ReviewDialog, VersionsDialog } from "./ui/Send378";   // (v378)
import type React from "react";
import { useTranslation } from "react-i18next";
import { TopBar } from "./ui/TopBar";
import { Library, Panel, RailBar } from "./ui/Panels";
import { Preview } from "./ui/Preview";
import { Inspector } from "./ui/Inspector";
import { Timeline } from "./ui/Timeline";
import { ExportDialog, Palette, Projects, Toasts } from "./ui/Dialogs";
import { ui, useUI, editor, pickedNow, useProject } from "./state";
import { Btn } from "@nooi/ui";
import { ClipBar } from "./ui/ClipBar";
import { RecOverlay, ReframeDialog, SettingsDialog } from "./ui/Shell";
import { ImportDialog } from "./ui/Interchange355";
import { AgentChat, AgentColumn, AgentCursor } from "./ui/Agents377";
import { ToolColumn } from "./ui/Tools377";
import { Room380 } from "./ui/Room380";   // (v380) the simple editor
import { InsideDialog } from "./ui/Inside375";
import { AppendDialog, CutListDialog, useBin } from "./ui/Bin360";

// One editor, three arrangements of the same parts:
//  · full (computers and tablets, v377): the agents in a narrow column at the edge; above, the picture and beside it the settings of
//    the picked clip; below, the library, a column of tools and the timeline. The same on a tablet, whichever way it is held
//  · compact (phones held sideways, screens under 600 px high): rail · a full-width preview over the timeline; the library and the
//    clip settings slide in over the preview as drawers
//  · phone (held upright): preview / timeline / the tool bar at the foot; a tool or the clip settings take the middle, between
//    a smaller preview and the timeline, so the timeline always stays in view
const phoneQ = "(max-width: 767px) and (min-height: 501px)";
const compactQ = "(max-height: 600px)";   // only short screens (phones held sideways); tablets get the full computer layout
type Mode = "full" | "compact" | "phone";
const modeNow = (): Mode => (matchMedia(phoneQ).matches ? "phone" : matchMedia(compactQ).matches ? "compact" : "full");
const TLH = "nooi.tlh360";
const tlh0 = () => { try { const v = +(localStorage.getItem(TLH) || 0); return v >= 120 ? v : 0; } catch { return 0; } };

export function App() {
  const { t } = useTranslation(); const exp = useUI((s) => s.exportOpen); const ix = useUI((s) => !!s.ixOpen); const ver = useUI((s) => s.verOpen); const rev = useUI((s) => s.revOpen); const pal = useUI((s) => s.paletteOpen); const prj = useUI((s) => s.projectsOpen); const open = useUI((s) => s.panelOpen); const ws = useUI((s) => s.workspace); const setOpen = useUI((s) => s.settingsOpen); const rf = useUI((s) => s.reframeOpen); const mate = useUI((s) => s.mate); const big = useUI((s) => s.libBig);
  const [mode, setMode] = useState<Mode>(modeNow); const binApp = useBin((s) => s.append); const binCuts = useBin((s) => s.cuts);
  const [insp, setInsp] = useState(false);
  useLayoutEffect(() => { (window as unknown as { __boot360?: boolean }).__boot360 = true; document.getElementById("boot360")?.remove(); }, []);   // (v360) the frame is drawn: the boot screen goes
  // (v360) the timeline's height: dragged on its top edge, "Fit tracks", or the layout's own; kept on this device
  const [tlh, setTlh] = useState(tlh0); useEffect(() => { const f = (e: Event) => setTlh((e as CustomEvent<number>).detail || 0); addEventListener("nooi-tlh", f); return () => removeEventListener("nooi-tlh", f); }, []);
  useEffect(() => {
    const ms = [matchMedia(phoneQ), matchMedia(compactQ)]; const f = () => setMode(modeNow());
    ms.forEach((m) => m.addEventListener("change", f)); return () => ms.forEach((m) => m.removeEventListener("change", f));
  }, []);
  // a newly picked clip opens its settings; nothing picked closes them (on a computer they are always there)
  // (on a phone the clip's tool bar shows instead; its Edit opens the settings — the preview stays big)
  const modeRef = useRef(mode); modeRef.current = mode;
  useEffect(() => { let last = editor.selection.join(); return editor.subscribe(() => { const now = editor.selection.join(); if (now !== last) { last = now; if (!now) setInsp(false); else if (modeRef.current === "phone") { if (pickedNow()) ui.set({ panelOpen: false }); } else if (pickedNow() || !ui.get().panelOpen) { setInsp(true); if (pickedNow()) ui.set({ panelOpen: false }); } } }); }, []);
  const closeAll = () => { ui.set({ panelOpen: false }); setInsp(false); };
  const sheet = open || (insp && editor.selection.length > 0);
  useProject();   // (re-render when the selection changes: the phone's bottom bar follows it)
  const simple = useUI((s) => s.level) === "simple" && mode !== "compact";   // (v380) Simple is a screen of its own (a phone held sideways keeps the compact one)
  const phoneSel = mode === "phone" && editor.selection.length === 1;
  return (
    <div className={"app " + mode + " ws-" + ws + (mate ? " mated" : "") + (mode === "phone" && sheet && !simple ? " sheeted" : "") + (simple ? " simple380" : "")} data-testid="studio">
      <TopBar phone={mode === "phone"} />
      {simple ? <Room380 phone={mode === "phone"} /> : mode === "phone" ? (<>
        <main className="mmain">
          <Preview />
          {sheet && <div className={"msheet" + (insp && editor.selection.length ? " insp" : "")} role="dialog" aria-label={t("app.sheet")}>
            <div className="mgrab"><Btn icon="close" ghost label={t("insp.close")} onClick={closeAll} testid="sheet-close" /></div>
            {insp && editor.selection.length ? <Inspector /> : <Panel />}
          </div>}
          <Timeline />
        </main>
        {phoneSel ? <ClipBar openSettings={(tab) => { ui.set({ inspector: tab, panelOpen: false }); setInsp(true); }} /> : <RailBar mobile />}
      </>) : mode === "compact" ? (
        <main className={"workspace compact" + (tlh ? " tlh" : "")} style={tlh ? ({ "--tlh": tlh + "px" } as React.CSSProperties) : undefined}>
          <RailBar toggle />
          <Preview />
          <Timeline />
          {open && <div className="drawer start" role="dialog" aria-label={t("app.sheet")}><div className="mgrab"><Btn icon="close" ghost label={t("insp.close")} onClick={() => ui.set({ panelOpen: false })} testid="drawer-close" /></div><Panel /></div>}
          {insp && editor.selection.length > 0 && <div className="drawer end" role="dialog" aria-label={t("insp.label")}><div className="mgrab"><Btn icon="close" ghost label={t("insp.close")} onClick={() => setInsp(false)} testid="insp-close" /></div><Inspector /></div>}
        </main>
      ) : (
        <main className={"workspace w377" + (tlh ? " tlh" : "") + (mate ? " talk" : "") + (big ? " big" : "")} style={tlh ? ({ "--tlh": tlh + "px" } as React.CSSProperties) : undefined}>
          <AgentColumn /><AgentChat docked />
          <Library />
          <Preview full />
          <Inspector />
          <ToolColumn />
          <Timeline lean />
        </main>
      )}
      {exp && <ExportDialog />}{pal && <Palette />}{prj && <Projects />}{setOpen && <SettingsDialog />}{rf && <ReframeDialog />}{ix && <ImportDialog />}{ver && <VersionsDialog />}{rev && <ReviewDialog />}{binApp && <AppendDialog />}{binCuts && <CutListDialog />}
      <InsideDialog />
      {(mode !== "full" || simple) && <AgentChat />}<AgentCursor /><RecOverlay />
      <Toasts />
    </div>
  );
}
