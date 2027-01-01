// RenderJob, RenderResult, CampaignSpec, MotionStylePreset, AuditReport, and the commands an agent may give.
import { z } from "zod";
import { Color, Ease, Formula, Frame, Id, Num, RelPath, SCHEMA_VERSION, Unit, Vec2 } from "./common.ts";
import { SceneGraph } from "./scene.ts";
import { Effect, Layer, TimelineGraph } from "./timeline.ts";
export const STAGES = ["prep", "ai_mask", "blender_render", "motion_composite", "audio_mix", "upload"] as const;
export const MotionStylePreset = z.strictObject({ schemaVersion: z.literal(SCHEMA_VERSION), id: Id, name: z.strictObject({ en: z.string().max(80), ar: z.string().max(80) }), effects: z.array(Effect).max(8), animator: z.enum(["rise", "pop", "slam", "blur", "slide", "none"]).default("rise"), palette: z.array(Color).min(2).max(6) });
export const CampaignSpec = z.strictObject({ schemaVersion: z.literal(SCHEMA_VERSION), id: Id, brief: z.string().min(1).max(4000), language: z.enum(["ar", "en"]), headline: z.string().min(1).max(140), subline: z.string().max(200).default(""), cta: z.string().max(60).default(""), palette: z.array(Color).min(2).max(6), stylePreset: Id, seconds: z.number().min(1).max(180), aspects: z.array(z.enum(["9:16", "1:1", "16:9", "4:5"])).min(1).max(4) });
/** What an AI mask is asked for: the clip, and what to keep. */
export const MaskRequest = z.strictObject({ input: RelPath, method: z.enum(["matting", "segment", "track"]).default("matting"), points: z.array(z.strictObject({ frame: Frame, at: Vec2, keep: z.boolean().default(true) })).max(50).default([]), box: z.tuple([Unit, Unit, Unit, Unit]).optional(), feather: z.number().min(0).max(50).default(0), assetId: Id });
export const RenderRequest = z.strictObject({
  schemaVersion: z.literal(SCHEMA_VERSION), projectId: Id, timeline: TimelineGraph, comp: Id.optional(),
  /** Rendered by Blender first; each arrives in the timeline as the sequence `assetId`. */
  scenes: z.array(z.strictObject({ assetId: Id, scene: SceneGraph, engine: z.enum(["cycles", "eevee"]).default("cycles"), samples: z.number().int().min(1).max(4096).default(64) })).max(20).default([]),
  masks: z.array(MaskRequest).max(20).default([]),
  output: z.strictObject({ format: z.enum(["mp4", "webm", "mov", "png"]).default("mp4"), scale: z.number().min(0.1).max(4).default(1), crf: z.number().int().min(0).max(40).default(16), fromFrame: Frame.optional(), toFrame: Frame.optional(), alpha: z.boolean().default(false) }).prefault({}),
  webhookUrl: z.url({ protocol: /^https?$/ }).max(500).optional(),
}).superRefine((r, c) => { const bad = (message: string) => c.addIssue({ code: "custom", message }); const id = r.comp ?? r.timeline.main; if (!r.timeline.comps.some((k) => k.id === id)) bad(`no composition called ${id}`);
  for (const x of [...r.scenes, ...r.masks]) if (r.timeline.assets.find((a) => a.id === x.assetId)?.kind !== "sequence") bad(`${x.assetId} must be a sequence in the timeline's files`);
  if (r.output.alpha && r.output.format === "mp4") bad("mp4 has no transparency — use webm, mov or png"); if (r.output.toFrame !== undefined && r.output.toFrame <= (r.output.fromFrame ?? 0)) bad("toFrame comes after fromFrame"); });
export const JobStatus = z.enum(["queued", "running", "completed", "failed", "cancelled"]);
export const RenderJob = z.strictObject({ id: Id, traceId: z.string().min(8).max(64), status: JobStatus, progress: Unit, stage: z.enum(STAGES).nullable(), createdAt: z.number().int(), startedAt: z.number().int().nullable(), finishedAt: z.number().int().nullable(), attempts: z.number().int().min(0), credits: z.strictObject({ reserved: z.number().min(0), charged: z.number().min(0), refunded: z.number().min(0) }), stageMs: z.partialRecord(z.enum(STAGES), z.number().min(0)), logs: z.array(z.strictObject({ at: z.number().int(), stage: z.string().max(30).nullable(), message: z.string().max(500) })).max(200), error: z.strictObject({ code: z.string().max(60), message: z.string().max(1000) }).nullable(), mocked: z.array(z.string().max(60)).default([]) });
export const RenderResult = z.strictObject({ jobId: Id, files: z.array(z.strictObject({ name: z.string().max(200), url: z.string().max(1000), bytes: z.number().int().min(0), sha256: z.string().regex(/^[0-9a-f]{64}$/), mime: z.string().max(100) })), width: z.number().int(), height: z.number().int(), fps: z.number(), frames: z.number().int(), seconds: z.number(), loudness: z.number().nullable() });
export const AuditReport = z.strictObject({ at: z.number().int(), commit: z.string().max(60).nullable(), items: z.array(z.strictObject({ state: z.enum(["done", "missing", "different", "fragile"]), title: z.string().max(200), proof: z.string().max(1000) })) });

// ---- the agent bridge: one JSON command at a time (or a list), the same for a local model, an MCP client, or the studio's own page
const inComp = { comp: Id.optional() };
export const AnimatedProperty = z.enum(["position", "scale", "rotation", "opacity", "anchor", "size", "color", "radius", "strokeWidth", "timeRemap", "tilt", "angle", "skew", "squash", "stretch", "drawn", "brush", "boil", "relief", "light"]);
export const AgentCommand = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("create_layer"), ...inComp, layer: Layer, index: z.number().int().min(0).max(500).optional() }),
  z.strictObject({ op: z.literal("update_layer"), ...inComp, layer: Id, set: z.record(z.string().max(40), z.unknown()) }),
  z.strictObject({ op: z.literal("delete_layer"), ...inComp, layer: Id }),
  z.strictObject({ op: z.literal("move_layer"), ...inComp, layer: Id, index: z.number().int().min(0).max(500) }),
  z.strictObject({ op: z.literal("apply_mask"), ...inComp, layer: Id, mask: Id.nullable(), mode: z.enum(["alpha", "luma"]).default("alpha"), inverted: z.boolean().default(false), shown: z.boolean().optional() }),
  z.strictObject({ op: z.literal("set_keyframe"), ...inComp, layer: Id, property: AnimatedProperty, frame: z.number().min(-36_000).max(36_000), value: z.union([Num, Vec2, Color]), ease: Ease.default("easeInOut") }),
  z.strictObject({ op: z.literal("remove_keyframe"), ...inComp, layer: Id, property: AnimatedProperty, frame: z.number() }),
  z.strictObject({ op: z.literal("apply_style_preset"), ...inComp, layer: Id, preset: Id }),
  /** A formula in place of (or over) the keyframes: `value` is what they give. null takes it away. */
  z.strictObject({ op: z.literal("set_expression"), ...inComp, layer: Id, property: AnimatedProperty, expr: Formula.nullable() }),
  z.strictObject({ op: z.literal("duplicate_layer"), ...inComp, layer: Id, as: Id }),
  /** Two layers in place of one, cut at a frame of the composition. */ z.strictObject({ op: z.literal("split_layer"), ...inComp, layer: Id, frame: Frame, as: Id }),
  /** Several layers put into a composition of their own, one layer in their place. */ z.strictObject({ op: z.literal("group_layers"), ...inComp, layers: z.array(Id).min(1).max(200), as: Id, name: z.string().max(200).optional() }),
  z.strictObject({ op: z.literal("align_layers"), ...inComp, layers: z.array(Id).min(1).max(200), to: z.enum(["left", "center", "right", "top", "middle", "bottom", "spread_x", "spread_y"]), frame: Frame.default(0) }),
  /** One after another in time, so many frames apart, in the order given. */ z.strictObject({ op: z.literal("stagger_layers"), ...inComp, layers: z.array(Id).min(2).max(200), gap: z.number().int().min(-600).max(600) }),
  /** From one layer to the next: they overlap for `frames`, the first going and the second coming (motion-engine/src/appear.ts, TRANSITIONS). null takes it away. */ z.strictObject({ op: z.literal("set_transition"), ...inComp, from: Id, to: Id, kind: z.string().max(40).nullable(), frames: z.number().int().min(2).max(300).default(16), angle: z.number().min(-360).max(360).optional() }),
  z.strictObject({ op: z.literal("render_preview"), ...inComp, frame: Frame.default(0), width: z.number().int().min(64).max(1920).default(640) }),
]);
export type RenderRequest = z.infer<typeof RenderRequest>; export type RenderJob = z.infer<typeof RenderJob>; export type RenderResult = z.infer<typeof RenderResult>; export type CampaignSpec = z.infer<typeof CampaignSpec>; export type MotionStylePreset = z.infer<typeof MotionStylePreset>; export type MaskRequest = z.infer<typeof MaskRequest>; export type AgentCommand = z.infer<typeof AgentCommand>; export type AgentCommandInput = z.input<typeof AgentCommand>; export type Stage = (typeof STAGES)[number]; export type JobStatus = z.infer<typeof JobStatus>; export type AuditReport = z.infer<typeof AuditReport>;
