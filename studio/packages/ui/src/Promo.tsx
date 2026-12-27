// (v383) A line that sells: its words come in one after another, the ones between *stars* on lime.
import type { CSSProperties } from "react";
export function Promo({ text, as: H = "h1", className = "", id }: { text: string; as?: "h1" | "h2" | "p"; className?: string; id?: string }) {
  return <H className={"ns-promo " + className} id={id} aria-label={text.replace(/\*/g, "")}>{text.split(/\s+/).flatMap((w, i) => [i ? " " : "", <span key={i} aria-hidden="true" className={/^\*.*\*[.!?؟،,]?$/.test(w) ? "hot" : undefined} style={{ "--i": i } as CSSProperties}>{w.replace(/\*/g, "")}</span>])}</H>;
}
