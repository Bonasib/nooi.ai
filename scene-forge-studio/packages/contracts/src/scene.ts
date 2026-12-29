// SceneGraph: a 3D scene. The Python twin is workers/blender-headless/scene_model.py (pydantic) — test/scene.test.ts sends the same
// scenes to both and they must agree. Y up, right-handed, −Z forward; degrees; metres; frames from 0.
import { z } from "zod";
import { Bezier, Color, Id, Num, RelPath, Unit, Vec3 } from "./common.ts";
const Pos = z.number().positive().max(1e4), Zero = z.number().min(0).max(1e4), Seg = z.number().int().min(3).max(256);
export const Transform3 = z.strictObject({ position: Vec3.default([0, 0, 0]), rotation: Vec3.default([0, 0, 0]), scale: Vec3.default([1, 1, 1]) });
export const Material = z.strictObject({ color: Color.default("#cccccc"), metallic: Unit.default(0), roughness: Unit.default(0.5), emission: Color.optional(), emissionStrength: z.number().min(0).max(1000).default(1), opacity: Unit.default(1), transmission: Unit.default(0) });
const PARAMS: Record<string, string[]> = { box: ["width", "height", "depth"], sphere: ["radius", "segments"], cylinder: ["radiusTop", "radiusBottom", "height", "segments"], cone: ["radius", "height", "segments"], torus: ["radius", "tube", "segments"], plane: ["width", "height"], text: [], glb: [], empty: [] };
export const NodeType = z.enum(["box", "sphere", "cylinder", "cone", "torus", "plane", "text", "glb", "empty"]);
export const SceneNode = z.strictObject({
  id: Id, name: z.string().max(200).optional(), type: NodeType, parent: Id.optional(), transform: Transform3.prefault({}), material: Material.optional(),
  text: z.strictObject({ value: z.string().min(1).max(500), size: Pos.default(1), extrude: z.number().min(0).max(100).default(0), bevel: z.number().min(0).max(10).default(0), font: RelPath.optional() }).optional(),
  asset: RelPath.optional(), params: z.strictObject({ width: Pos, height: Pos, depth: Pos, radius: Pos, radiusTop: Zero, radiusBottom: Zero, tube: Pos, segments: Seg }).partial().optional(), visible: z.boolean().default(true),
}).superRefine((n, c) => {
  if ((n.type === "text") !== !!n.text) c.addIssue({ code: "custom", message: "“text” belongs to a node of type text, and such a node needs it" });
  if ((n.type === "glb") !== !!n.asset) c.addIssue({ code: "custom", message: "“asset” belongs to a node of type glb, and such a node needs it" });
  if (n.type === "empty" && n.material) c.addIssue({ code: "custom", message: "an empty has no material" });
  for (const k of Object.keys(n.params || {})) if (!PARAMS[n.type]!.includes(k)) c.addIssue({ code: "custom", message: `“${k}” isn't a size of a ${n.type}` });
});
export const SceneLight = z.strictObject({ id: Id, type: z.enum(["sun", "point", "area", "spot"]), color: Color.default("#ffffff"), power: z.number().min(0).max(1e7), transform: Transform3.prefault({}), size: z.number().min(0).max(1000).optional(), angle: z.number().min(1).max(170).optional() }).superRefine((l, c) => {
  if (l.angle !== undefined && l.type !== "spot") c.addIssue({ code: "custom", message: "angle is for a spot" });
  if (l.type === "area" && l.size === 0) c.addIssue({ code: "custom", message: "an area light needs a size" });
  if (l.type === "sun" && (l.size ?? 0) > 180) c.addIssue({ code: "custom", message: "a sun's size is an angle up to 180 degrees" });
});
export const CameraPath = z.strictObject({ transform: Transform3, focalLength: z.number().min(1).max(2000).default(50), target: z.union([Id, Vec3]).optional(), dof: z.strictObject({ focusDistance: Pos, fStop: z.number().min(0.1).max(128) }).optional() });
const Key3 = z.strictObject({ frame: z.number().min(0).max(36_000), value: z.union([Num, Vec3]), ease: z.union([z.enum(["linear", "hold", "easeIn", "easeOut", "easeInOut"]), Bezier]).default("linear") });
export const SceneTrack = z.strictObject({ target: Id, property: z.enum(["position", "rotation", "scale", "focalLength", "opacity", "power"]), keys: z.array(Key3).min(1).max(5000) }).superRefine((t, c) => {
  const vec = ["position", "rotation", "scale"].includes(t.property), bad = (message: string) => c.addIssue({ code: "custom", message });
  if (t.keys.some((k, i) => i && k.frame <= t.keys[i - 1]!.frame)) bad("keys go forward in time, one a frame");
  for (const k of t.keys) { if (Array.isArray(k.value) !== vec) { bad(`${t.property} takes ${vec ? "three numbers" : "one number"}`); break; } const v = k.value as number;
    if (t.property === "opacity" && (v < 0 || v > 1)) bad("opacity is 0 to 1"); if (t.property === "power" && v < 0) bad("power is 0 or more"); if (t.property === "focalLength" && (v < 1 || v > 2000)) bad("focalLength is 1 to 2000"); }
});
/** The scene as a phone or a laptop without a graphics card can show it (the studio warns above these). */
export const PROXY_BUDGET = { nodes: 300, lights: 12, triangles: 250_000 } as const;
export const SceneGraph = z.strictObject({
  schemaVersion: z.literal(1), id: Id, fps: z.number().min(1).max(240), durationFrames: z.number().int().min(1).max(36_000), resolution: z.strictObject({ width: z.number().int().min(16).max(8192), height: z.number().int().min(16).max(8192) }),
  transparent: z.boolean().default(false), background: z.strictObject({ color: Color.optional(), hdri: RelPath.optional() }).prefault({}), nodes: z.array(SceneNode).max(2000), lights: z.array(SceneLight).max(64).default([]), camera: CameraPath, tracks: z.array(SceneTrack).max(1000).default([]),
  /** What moves is smeared, as a real camera's shutter does. `shutter`: the part of a frame it stays open, around the frame's moment (0.5 = film's 180°). Blender only. */
  motionBlur: z.strictObject({ enabled: z.boolean().default(false), shutter: Unit.default(0.5) }).prefault({}),
}).superRefine((s, c) => {
  const bad = (message: string) => c.addIssue({ code: "custom", message }), node = new Map(s.nodes.map((n) => [n.id, n])), light = new Set(s.lights.map((l) => l.id));
  const ids = [...s.nodes, ...s.lights].map((x) => x.id); if (new Set(ids).size !== ids.length) bad("every id is used once"); if (ids.includes("camera")) bad("“camera” is the camera's own name");
  for (const n of s.nodes) { let p = n.parent, i = 0; if (p && !node.has(p)) { bad(`${n.id}: no node called ${p}`); continue; } while (p) { if (p === n.id || i++ > 2000) { bad(`${n.id} is its own parent`); break; } p = node.get(p)?.parent; } }
  if (typeof s.camera.target === "string" && !node.has(s.camera.target)) bad(`the camera looks at ${s.camera.target}, which isn't there`);
  const seen = new Set<string>(); let keys = 0; for (const t of s.tracks) { keys += t.keys.length; const k = t.target + "\n" + t.property; if (seen.has(k)) bad(`${t.target}.${t.property} has two tracks`); seen.add(k);
    const n = node.get(t.target), ok = t.target === "camera" ? ["position", "rotation", "focalLength"] : light.has(t.target) ? ["position", "rotation", "power"] : n ? ["position", "rotation", "scale", ...(n.type !== "empty" && (n.type !== "glb" || n.material) ? ["opacity"] : [])] : null;
    if (!ok) bad(`a track moves ${t.target}, which isn't there`); else if (!ok.includes(t.property)) bad(`${t.property} of ${t.target} can't move`); }
  if (keys > 50_000) bad("too many keys");
});
export type SceneGraph = z.infer<typeof SceneGraph>; export type SceneNode = z.infer<typeof SceneNode>; export type SceneLight = z.infer<typeof SceneLight>; export type SceneTrack = z.infer<typeof SceneTrack>; export type CameraPath = z.infer<typeof CameraPath>;
