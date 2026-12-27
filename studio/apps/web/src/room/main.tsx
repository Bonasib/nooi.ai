// (v380) Edit Room — https://nooi.ai/edit-room. Its own light page: no timeline editor, no motion library, only the player and the tools.
import "@nooi/ui/src/tokens.css";
import "./room.css";
import { createRoot } from "react-dom/client";
import { api } from "../api";
import type { Job } from "../api";
import { ui } from "../state";
import { RoomApp } from "./Room";
import { TOOLS, addEdit, lastId, loadExamples, loadList, openRoom, openSrc, roomOfExample, rs } from "./data";
import type { Tool } from "./data";

const lang = () => { const l = ui.get().lang; document.documentElement.lang = l; document.documentElement.dir = l === "ar" ? "rtl" : "ltr"; document.documentElement.dataset.theme = ui.get().theme; };
lang(); ui.subscribe(lang);
createRoot(document.getElementById("root")!).render(<RoomApp />);
(window as unknown as { __room380?: unknown }).__room380 = { rs, api };
(async () => {
  const q = new URLSearchParams(location.search), tool = TOOLS.find((t) => t.id === q.get("tool"))?.id as Tool | undefined, clean = () => history.replaceState(null, "", location.pathname);
  const ex = await loadExamples(), first = ex.find((x) => x.id === q.get("example")) || ex[0], wants = q.get("job") || q.get("src") || q.get("project"); if (first && !wants && (!lastId() || q.get("example"))) openRoom(roomOfExample(first));
  await api.init(); const job = q.get("job"), src = q.get("src");
  if (job && api.online) { const j = (await api.job(job).catch(() => null)) as (Job & { url?: string }) | null; const u = j && (j.url || j.resultUrl); if (u) { await openSrc({ job: job!, url: u }, j!.title || ""); if (tool) addEdit(tool, 0); clean(); return void loadList(); } }
  if (src && /^\/media\/[\w.-]+$/.test(src)) { await openSrc({ src, url: src }, q.get("name") || ""); if (tool) addEdit(tool, 0); clean(); return void loadList(); }
  const l = await loadList(), id = q.get("project") || (q.get("example") ? null : lastId()), r = l.find((x) => x.id === id); if (r) openRoom(r); else if (!rs.get().room && first) openRoom(roomOfExample(first)); if (wants) clean();
  let was = api.me.signedIn; api.on(() => { if (api.me.signedIn !== was) { was = api.me.signedIn; void loadList(); } });
})().catch((e) => console.error(e));
