// (v360, N01) The editor never stays a blank page. If something in the editor fails while it is drawn, this screen shows instead,
// with what happened in plain words and three ways out: try again, open a new empty project (the last one stays saved, nothing is
// overwritten) or open the project list. A part of the app that couldn't download (after an update, a slow connection) reloads
// once by itself; if it fails again the same screen offers to clear the editor's cached files.
import { Component } from "react";
import type { ErrorInfo, ReactNode } from "react";
import i18n from "../i18n";

const NOGL = /WebGL2/i;   // (v375) the browser has no graphics acceleration: said plainly, with how to turn it on
const T = (k: string) => i18n.t("x360.rc." + k);
export async function clearCaches360() {
  try { const rs = await navigator.serviceWorker?.getRegistrations?.(); for (const r of rs || []) await r.unregister(); } catch { /* */ }
  try { for (const k of await caches.keys()) await caches.delete(k); } catch { /* */ }
}
export class Recover360 extends Component<{ children: ReactNode }, { err: Error | null; id: string }> {
  state = { err: null as Error | null, id: "" };
  static getDerivedStateFromError(err: Error) { return { err, id: "E-" + Date.now().toString(36).toUpperCase().slice(-6) }; }
  componentDidCatch(err: Error, info: ErrorInfo) { console.error("editor failed", err, info.componentStack); try { void fetch("/v1/client-errors", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ message: String(err?.message || err).slice(0, 300), stack: String(err?.stack || "").slice(0, 1500), page: "/studio/" }) }); } catch { /* */ } }
  render() {
    if (!this.state.err) return this.props.children;
    const go = (q: string) => { location.href = location.pathname + q; };
    return (<div className="rc360" role="alert" data-testid="recover">
      <div className="rc360b">
        <h1>{T(NOGL.test(this.state.err.message) ? "glTitle" : "title")}</h1>
        <p>{T(NOGL.test(this.state.err.message) ? "glBody" : "body")}</p>
        <p className="rcid" dir="ltr">{T("id")} {this.state.id}</p>
        <div className="rcrow">
          <button type="button" className="ns-btn primary" onClick={() => location.reload()} data-testid="rc-retry">{T("retry")}</button>
          <button type="button" className="ns-btn" onClick={() => go("?new=1")} data-testid="rc-new">{T("new")}</button>
          <button type="button" className="ns-btn" onClick={() => go("?projects=1")} data-testid="rc-projects">{T("projects")}</button>
          <button type="button" className="ns-btn" onClick={() => void clearCaches360().then(() => location.reload())} data-testid="rc-clear">{T("clear")}</button>
        </div>
        <p className="hint">{T("safe")}</p>
      </div>
    </div>);
  }
}
/** a part of the app that couldn't download: reload once (an update replaced it), then let the recovery screen speak */
export function watchChunks360() {
  addEventListener("vite:preloadError", (e) => {
    const k = "nooi.reload360", last = +(sessionStorage.getItem(k) || 0);
    if (Date.now() - last > 60000) { sessionStorage.setItem(k, String(Date.now())); e.preventDefault(); location.reload(); }
  });
}
