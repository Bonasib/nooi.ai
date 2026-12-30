// Parts every contract is made of. Everything is strict: an unknown key is refused, a number is finite and has limits.
import { z } from "zod"; import { exprProblem } from "./expr.ts";
export const Id = z.string().regex(/^[A-Za-z0-9_][A-Za-z0-9_.:-]{0,79}$/, "letters, digits, _ . : - (80 at most)");
export const Color = z.string().regex(/^#[0-9a-fA-F]{6}$/, "a colour like #1a2b3c");
export const Num = z.number().min(-1e5).max(1e5);
export const Unit = z.number().min(0).max(1);
export const Frame = z.number().int().min(0).max(36_000);
export const Vec2 = z.tuple([Num, Num]);
export const Vec3 = z.tuple([Num, Num, Num]);
/** A file: a relative path under the project's folder. Never an address, never out of the folder. */
export const RelPath = z.string().min(1).max(300).refine((p) => !/^([a-z][a-z0-9+.-]*:|[\\/])/i.test(p) && !p.includes("\\") && !p.includes("\0") && !p.split("/").some((s) => s === ".." || s === "." || s === ""), "a relative path inside the project");
export const Bezier = z.tuple([Unit, Num, Unit, Num]);
export const EaseName = z.enum(["linear", "hold", "easeIn", "easeOut", "easeInOut", "backOut", "backIn", "elasticOut", "bounceOut", "expoOut", "expoInOut"]);
/** The way from this key to the next one. */
export const Ease = z.union([EaseName, Bezier]);
export const SpringConfig = z.strictObject({ mass: z.number().min(0.01).max(100).default(1), stiffness: z.number().min(0.1).max(10_000).default(120), damping: z.number().min(0).max(1000).default(14), velocity: z.number().min(-10_000).max(10_000).default(0) });
const forward = (keys: { f: number }[]) => keys.every((k, i) => !i || k.f > keys[i - 1]!.f);
/** A value that may move: the value itself · keyframes · a spring from one value to another. */
export const animated = <T extends z.ZodTypeAny>(value: T) => z.union([value,
  z.strictObject({ keys: z.array(z.strictObject({ f: z.number().min(-36_000).max(36_000), v: value, ease: Ease.default("easeInOut") })).min(1).max(5000).refine(forward, "keys go forward in time, one a frame") }),
  z.strictObject({ spring: SpringConfig, from: value, to: value, at: z.number().min(-36_000).max(36_000) })]);
/** A formula (expr.ts) in place of keyframes, or over them: `of` is what it is given as `value`. Numbers and points only. */
export const Formula = z.string().min(1).max(600).superRefine((s, c) => { const m = exprProblem(s); if (m) c.addIssue({ code: "custom", message: m }); });
export const moving = <T extends z.ZodTypeAny>(value: T) => { const a = animated(value); return z.union([a, z.strictObject({ expr: Formula, of: a })]); };
export type EaseT = z.infer<typeof Ease>; export type SpringT = z.infer<typeof SpringConfig>;
export type Keyed<V> = V | { keys: { f: number; v: V; ease: EaseT }[] } | { spring: SpringT; from: V; to: V; at: number }; export type Animated<V> = Keyed<V> | { expr: string; of: Keyed<V> };
export const SCHEMA_VERSION = 1 as const;
