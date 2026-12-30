// The agent bridge: one list of commands → a new timeline (the old one isn't touched). Every command is checked, and the result too: a
// list with a mistake changes nothing. The same function serves the studio's page, the API and MCP.
import { AgentCommand, type AgentCommandInput, type Composition, type Effect, type Layer, type MotionStylePreset, problems, TimelineGraph } from "@forge/contracts";
export class CommandError extends Error { constructor(public index: number, message: string) { super(`command ${index + 1}: ${message}`); this.name = "CommandError"; } }
export interface Applied { timeline: TimelineGraph; preview: { comp: string; frame: number; width: number } | null; changed: string[] }
const IN_TRANSFORM = new Set(["position", "scale", "rotation", "opacity", "anchor", "tilt"]);
export function applyCommands(t: TimelineGraph, input: AgentCommandInput[], presets: readonly MotionStylePreset[] = []): Applied {
  let timeline = structuredClone(t), preview: Applied["preview"] = null; const changed = new Set<string>();
  input.forEach((raw, i) => { const fail = (m: string): never => { throw new CommandError(i, m); }, p = AgentCommand.safeParse(raw); if (!p.success) return fail(problems(p.error).join("; ")); const c = p.data;
    const comp = timeline.comps.find((x) => x.id === ((c as { comp?: string }).comp ?? timeline.main)) as Composition | undefined; if (!comp) return fail("no composition called " + (c as { comp?: string }).comp);
    const get = (id: string): Layer => comp.layers.find((l) => l.id === id) ?? fail(`no layer called ${id} in ${comp.id}`);
    const host = (l: Layer, prop: string): Record<string, unknown> => { const h = (IN_TRANSFORM.has(prop) ? l.transform : l) as Record<string, unknown>; if (!IN_TRANSFORM.has(prop) && !(prop in l) && prop !== "timeRemap" /* (tilt, not there yet: from flat) */) fail(`a ${l.type} layer has no ${prop}`); return h; };
    switch (c.op) {
      case "create_layer": if (comp.layers.some((l) => l.id === c.layer.id)) fail(`${c.layer.id} is already there`); comp.layers.splice(c.index ?? comp.layers.length, 0, c.layer); changed.add(c.layer.id); break;
      case "update_layer": { const l = get(c.layer) as Record<string, unknown>; for (const [k, v] of Object.entries(c.set)) { if (k === "id" || k === "type") fail(`${k} can't be changed`); if (k === "transform" && v && typeof v === "object") l.transform = { ...(l.transform as object), ...v }; else if (v === null) delete l[k]; else l[k] = v; } changed.add(c.layer); break; }
      case "delete_layer": { get(c.layer); comp.layers = comp.layers.filter((l) => l.id !== c.layer); for (const l of comp.layers) { if (l.parent === c.layer) delete l.parent; if (l.mask?.layer === c.layer) delete l.mask; } changed.add(c.layer); break; }
      case "move_layer": { const l = get(c.layer); comp.layers = comp.layers.filter((x) => x !== l); comp.layers.splice(Math.min(c.index, comp.layers.length), 0, l); changed.add(c.layer); break; }
      case "apply_mask": { const l = get(c.layer); if (c.mask === null) delete l.mask; else { get(c.mask); l.mask = { layer: c.mask, mode: c.mode, inverted: c.inverted }; } changed.add(c.layer); break; }
      case "set_keyframe": { const h = host(get(c.layer), c.property), cur = h[c.property] as unknown, was = cur && typeof cur === "object" && !Array.isArray(cur) && "keys" in cur ? (cur as { keys: { f: number }[] }).keys : [], keys = [...was.filter((k) => k.f !== c.frame), { f: c.frame, v: c.value, ease: c.ease }].sort((a, b) => a.f - b.f); h[c.property] = { keys }; changed.add(c.layer); break; }
      case "remove_keyframe": { const h = host(get(c.layer), c.property), cur = h[c.property] as { keys?: { f: number; v: unknown }[] } | undefined, keys = cur?.keys; if (!keys?.some((k) => k.f === c.frame)) return fail(`${c.property} has no keyframe at ${c.frame}`); const left = keys.filter((k) => k.f !== c.frame); if (left.length) h[c.property] = { keys: left }; else if (c.property === "timeRemap" || c.property === "tilt") delete h[c.property]; else h[c.property] = keys[0]!.v; changed.add(c.layer); break; }
      case "apply_style_preset": { const l = get(c.layer), s = presets.find((x) => x.id === c.preset); if (!s) return fail(`no style called ${c.preset} — there are: ${presets.map((x) => x.id).join(", ") || "none"}`); l.effects = [...l.effects.filter((e) => !e.id.startsWith("style:")), ...s.effects.map((e) => ({ ...structuredClone(e), id: "style:" + e.id }) as Effect)]; changed.add(c.layer); break; }
      case "render_preview": preview = { comp: comp.id, frame: Math.min(c.frame, comp.durationFrames - 1), width: c.width }; break;
    }
    const r = TimelineGraph.safeParse(timeline); if (!r.success) return fail(problems(r.error, 4).join("; ")); timeline = r.data; });
  return { timeline, preview, changed: [...changed] };
}
