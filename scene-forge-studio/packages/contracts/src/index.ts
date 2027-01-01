export * from "./parts.ts"; export * from "./expr.ts"; export * from "./rhythm.ts"; export * from "./common.ts"; export * from "./scene.ts"; export * from "./timeline.ts"; export * from "./jobs.ts";
import type { z } from "zod";
/** The first problems of a refused document, in words with their place (also what the AI is shown to repair its own answer). */
export const problems = (e: z.ZodError, max = 12): string[] => e.issues.slice(0, max).map((i) => (i.path.length ? i.path.join(".") + ": " : "") + i.message);

export { CODE_MAX, codeProblem } from "./code.ts";
