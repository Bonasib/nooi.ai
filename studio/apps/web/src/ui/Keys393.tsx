// (v393) the command list and the shortcuts sheet, both read from the one list of actions (registry393.ts)
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "@nooi/ui";
import { ACTIONS, runAction, showKey, whyNot } from "../registry393";
import type { Group } from "../registry393";
import { ui } from "../state";
import { Modal } from "./Dialogs";
import { RAILS } from "./Panels";

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[\u064b-\u065f\u0300-\u036f]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي");
export function Palette() {
  const { t } = useTranslation(); const [q, setQ] = useState(""), [i, setI] = useState(0);
  const items = useMemo(() => {
    const acts = ACTIONS.filter((a) => a.id !== "commands").map((a) => ({ id: a.id, icon: a.icon, title: (a.group === "tool" ? t("tool.label") + ": " : "") + t(a.name), key: a.keys?.[0], why: whyNot(a.id), run: () => { runAction(a.id); } }));
    const pan = RAILS.map(([x, icon]) => ({ id: "rail." + x, icon, title: t("palette.panel") + ": " + t("rail." + x), key: undefined as string | undefined, why: null as string | null, run: () => ui.set({ rail: x, panelOpen: true }) }));
    const s = norm(q.trim()), all = [...acts, ...pan]; return s ? all.filter((x) => norm(x.title).includes(s)) : all;
  }, [q, t]);
  const go = (k: number) => { const x = items[k]; if (!x || x.why) return; ui.set({ paletteOpen: false }); setTimeout(x.run, 0); };
  const cur = items[i]?.id;
  return (<Modal title={t("palette.open")} onClose={() => ui.set({ paletteOpen: false })}>
    <input className="ns-input" autoFocus value={q} placeholder={t("palette.search")} onChange={(e) => { setQ(e.target.value); setI(0); }} data-testid="palette-q" role="combobox" aria-expanded="true" aria-controls="pal393" aria-activedescendant={cur ? "pal-" + cur : undefined}
      onKeyDown={(e) => { const to = (n: number) => { e.preventDefault(); setI(n); document.getElementById("pal-" + items[n]?.id)?.scrollIntoView({ block: "nearest" }); }; if (e.key === "ArrowDown") to(Math.min(items.length - 1, i + 1)); if (e.key === "ArrowUp") to(Math.max(0, i - 1)); if (e.key === "Enter") go(i); }} aria-label={t("palette.search")} />
    <ul className="pal p393" role="listbox" id="pal393">{items.map((x, k) => <li key={x.id} id={"pal-" + x.id} role="option" aria-selected={k === i} aria-disabled={!!x.why}><button type="button" tabIndex={-1} disabled={!!x.why} onClick={() => go(k)} data-testid={"pal-" + x.id}><Icon name={x.icon} size={16} /><span>{x.title}{x.why && <small>{t(x.why)}</small>}</span>{x.key && <kbd dir="ltr">{showKey(x.key)}</kbd>}</button></li>)}</ul>
    {!items.length && <p className="hint">{t("lib.none")}</p>}
  </Modal>);
}
const GROUPS: Group[] = ["edit", "play", "tool", "view", "file"];
export function KeysSheet() {
  const { t } = useTranslation();
  return (<Modal title={t("s393.k.sheet")} onClose={() => ui.set({ keysOpen: false })} wide><div className="keys393" data-testid="keys-sheet">{GROUPS.map((g) => <section key={g}><h3>{t("s393.g." + g)}</h3><dl>{ACTIONS.filter((a) => a.group === g && a.keys?.length).map((a) => <div key={a.id}><dt>{t(a.name)}</dt><dd dir="ltr">{a.keys!.map((k) => <kbd key={k}>{showKey(k)}</kbd>)}</dd></div>)}</dl></section>)}</div></Modal>);
}
