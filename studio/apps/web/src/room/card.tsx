// (v380) one example as a card: its picture, and under the mouse the seconds that were edited (used by Light and by the full editor)
import { useRef } from "react";
import type { Example } from "./data";
import { slow383 } from "../net383";
import { useWords } from "./words";
export function Card({ x, on, sel }: { x: Example; on: () => void; sel?: boolean }) {
  const { two } = useWords(); const v = useRef<HTMLVideoElement>(null), last = x.edits[x.edits.length - 1], play = () => { const a = v.current; if (!a || matchMedia("(prefers-reduced-motion: reduce)").matches || (slow383() && !x.lite)) return; if (!a.src) a.src = last.url || (slow383() && x.lite) || x.src; a.currentTime = last.a; void a.play().catch(() => undefined); };
  return <button type="button" className="rex" aria-pressed={sel} onClick={on} onPointerEnter={play} onPointerLeave={() => v.current?.pause()} data-testid={"ex-" + x.id}><i>{x.poster && <img src={x.poster} alt="" loading="lazy" />}<video ref={v} muted playsInline preload="none" onTimeUpdate={(e) => { if (e.currentTarget.currentTime > last.b - 0.05) e.currentTarget.currentTime = last.a; }} onPlaying={(e) => { e.currentTarget.dataset.on = "1"; }} onPause={(e) => { delete e.currentTarget.dataset.on; }} /></i><span>{two(x.name)}</span></button>;
}
