// Who renders a SceneGraph: the Blender program (or its Python module) of this computer, the worker's container, or — once someone writes
// the few lines for their provider — a machine that is made for the job and always destroyed after it (cloud.ts).
import fs from "node:fs"; import path from "node:path"; import type { SceneGraph } from "@forge/contracts"; import type { Config } from "../config.ts"; import { StageError } from "../errors.ts"; import { runProgram } from "../proc.ts";
export interface SceneTask {
  jobId: string; scene: SceneGraph; engine: "cycles" | "eevee"; samples: number; fps: number; frames: number;
  /** Absolute folders. `outDir` is made by the renderer: outDir/frames/frame_000000.png … · `workDir` is this task's own. */
  assetsDir: string; outDir: string; workDir: string; signal: AbortSignal; onProgress(done: number, of: number): void; say(message: string): void;
}
export interface GPUProvider { readonly name: string; readonly configured: boolean; check(): Promise<string | null>; renderScene(t: SceneTask): Promise<{ framesDir: string; frames: number }>; /** What a dead worker left behind for this job. */ cleanup?(jobId: string): Promise<void>; recover?(): Promise<void> }

/** The arguments of render_scene.py, the same everywhere; only the folders differ. */
export const sceneArgs = (t: Pick<SceneTask, "engine" | "samples" | "fps" | "frames" | "scene">, at: { scene: string; assets: string; out: string; /** finished frames, kept from one render to the next */ cache?: string; cacheMb?: number }, device: string, threads: number) => ["--scene-json", at.scene, "--assets-dir", at.assets, "--out-dir", at.out, "--engine", t.engine, "--samples", String(t.samples), "--frames", `0-${t.frames - 1}`, ...(t.fps !== t.scene.fps ? ["--fps", String(t.fps)] : []), "--device", device, "--threads", String(threads), ...(at.cache && at.cacheMb ? ["--cache-dir", at.cache, "--cache-max-mb", String(at.cacheMb)] : [])];
/** Its JSON lines, and what each exit code means for the job. */
export function sceneLines(t: SceneTask) { let error = ""; return { error: () => error, line(l: string) { let e: { event?: string; message?: string; done?: number; total?: number; device?: string; notes?: string[]; reused?: number }; try { e = JSON.parse(l); } catch { return; } if (e.event === "error") error = String(e.message ?? "").slice(0, 400); if (e.event === "frame") t.onProgress(Number(e.done) || 0, Number(e.total) || t.frames); if (e.event === "done" && Number(e.reused) > 0) t.say(`${e.reused} of ${t.frames} frames were there already from an earlier render`); if (e.event === "start") { t.say(`Blender renders “${t.scene.id}” on the ${e.device === "cpu" ? "processor" : "graphics card (" + e.device + ")"}`); for (const n of (e.notes ?? []).slice(0, 5)) t.say(String(n)); } } }; }
export function sceneFailure(code: number | null, error: string): StageError {
  if (code === 2) return new StageError("scene_refused", `The 3D scene can't be rendered: ${error || "it was refused"}`);
  if (code === 4) return new StageError("no_gpu", "There is no graphics card for Blender here (BLENDER_DEVICE=gpu)");
  if (code === 3) return new StageError("blender_failed", `Blender couldn't make a frame${error ? ": " + error : ""}`, true);
  return new StageError("blender_stopped", "Blender itself stopped — a crash or not enough memory", true);
}
export function countFrames(outDir: string, want: number) { const dir = path.join(outDir, "frames"); let n = 0; try { n = fs.readdirSync(dir).filter((f) => /^frame_\d{6}\.png$/.test(f)).length; } catch { /* none */ } if (n !== want) throw new StageError("frames_missing", `Blender made ${n} of ${want} frames`, true); return { framesDir: dir, frames: n }; }
const writeScene = (t: SceneTask) => { fs.mkdirSync(t.workDir, { recursive: true }); const f = path.join(t.workDir, "scene.json"); fs.writeFileSync(f, JSON.stringify(t.scene)); return f; };

export class NoGPU implements GPUProvider { readonly name = "none"; readonly configured = false; async check() { return "no Blender is set up (BLENDER_PYTHON, BLENDER_BIN, or FORGE_GPU_PROVIDER=docker)"; } async renderScene(): Promise<never> { throw new StageError("blender_not_configured", "3D scenes can't be rendered here yet: no Blender is set up"); } }

export class LocalProcessProvider implements GPUProvider {
  readonly name = "process"; readonly configured: boolean; constructor(private c: Config["gpu"]) { this.configured = !!(c.python || c.blender); }
  /** Blender gets no secret of ours: only what a program needs to run. */
  private env() { const keep = ["PATH", "HOME", "LANG", "LC_ALL", "TMPDIR", "LD_LIBRARY_PATH", "CUDA_VISIBLE_DEVICES", "NVIDIA_VISIBLE_DEVICES", "NVIDIA_DRIVER_CAPABILITIES", "DISPLAY", "XDG_RUNTIME_DIR", "LIBGL_ALWAYS_SOFTWARE"]; return { ...Object.fromEntries(keep.flatMap((k) => (process.env[k] ? [[k, process.env[k]]] : []))), PYTHONUNBUFFERED: "1", ...(this.c.pythonPath ? { PYTHONPATH: this.c.pythonPath } : {}) } as NodeJS.ProcessEnv; }
  private command(args: string[]): [string, string[]] { return this.c.python ? [this.c.python, [this.c.script, ...args]] : [this.c.blender, ["--quiet", "--background", "--factory-startup", "--python-use-system-env", "--python", this.c.script, "--", ...args]]; }
  async check() { if (!this.configured) return "BLENDER_PYTHON or BLENDER_BIN is empty"; if (!fs.existsSync(this.c.script)) return `there is no ${this.c.script}`; const cmd = this.c.python || this.c.blender; return cmd.includes("/") && !fs.existsSync(cmd) ? `there is no ${cmd}` : null; }
  async renderScene(t: SceneTask) {
    if (!this.configured) return new NoGPU().renderScene(); const seen = sceneLines(t), [cmd, args] = this.command(sceneArgs(t, { scene: writeScene(t), assets: t.assetsDir, out: t.outDir, cache: this.c.cacheDir, cacheMb: this.c.cacheMb }, this.c.device, this.c.threads)); let r;
    try { r = await runProgram({ cmd, args, cwd: t.workDir, env: this.env(), signal: t.signal, pidDir: t.workDir, onLine: seen.line }); } catch (e) { t.signal.throwIfAborted(); if ((e as { code?: string }).code === "ENOENT" || (e as { code?: string }).code === "EACCES") throw new StageError("blender_not_configured", "Blender can't be started here", false, { cause: e }); throw e; }
    t.signal.throwIfAborted(); if (r.code !== 0) throw Object.assign(sceneFailure(r.code, seen.error()), { cause: new Error(r.stderr.slice(-2000)) }); return countFrames(t.outDir, t.frames);
  }
}

export class LocalDockerProvider implements GPUProvider {
  readonly name = "docker"; readonly configured = true; constructor(private c: Config["gpu"]) {}
  private docker(args: string[], signal: AbortSignal, pidDir?: string, onLine?: (l: string) => void) { return runProgram({ cmd: this.c.docker, args, signal, pidDir, onLine }); }
  async check() { try { const r = await this.docker(["image", "inspect", "--format", "{{.Id}}", this.c.image], AbortSignal.timeout(10_000)); return r.code === 0 ? null : `there is no container image ${this.c.image} (or Docker isn't running)`; } catch { return "Docker can't be started here"; } }
  async cleanup(jobId: string) { const ids: string[] = []; await this.docker(["ps", "-aq", "--filter", `label=forge.job=${jobId}`], AbortSignal.timeout(20_000), undefined, (l) => ids.push(l.trim())).catch(() => {}); const ok = ids.filter((x) => /^[0-9a-f]{6,64}$/.test(x)); if (ok.length) await this.docker(["rm", "-f", ...ok], AbortSignal.timeout(60_000)).catch(() => {}); }
  async renderScene(t: SceneTask) {
    writeScene(t); fs.mkdirSync(t.outDir, { recursive: true }); const seen = sceneLines(t), c = this.c, me = process.getuid ? ["--user", `${process.getuid()}:${process.getgid!()}`] : [];
    const keep = c.cacheMb > 0; if (keep) fs.mkdirSync(c.cacheDir, { recursive: true });   // (made here: Docker would make it as root)
    // no network, nothing writable but its own output folder and the kept frames, no rights of the system, limited memory
    const args = ["run", "--rm", "--init", "--label", `forge.job=${t.jobId}`, "--network", "none", "--read-only", "--tmpfs", "/tmp:rw,size=2g", "--cap-drop", "ALL", "--security-opt", "no-new-privileges", "--pids-limit", "512", "--memory", c.memory, ...(c.cpus ? ["--cpus", c.cpus] : []), ...(c.gpus ? ["--gpus", c.gpus] : []), ...me,
      "-v", `${path.join(t.workDir, "scene.json")}:/job/scene.json:ro`, "-v", `${t.assetsDir}:/job/assets:ro`, "-v", `${t.outDir}:/job/out:rw`, ...(keep ? ["-v", `${c.cacheDir}:/job/cache:rw`] : []), c.image, ...sceneArgs(t, { scene: "/job/scene.json", assets: "/job/assets", out: "/job/out/made", cache: "/job/cache", cacheMb: c.cacheMb }, c.device, c.threads)];
    // (stopping `docker run` doesn't always stop the container: it is also removed by its label)
    try { const r = await this.docker(args, t.signal, t.workDir, seen.line); t.signal.throwIfAborted(); if (r.code === 125 || r.code === 127) throw new StageError("docker_failed", "The Blender container can't be started", true, { cause: new Error(r.stderr.slice(-2000)) }); if (r.code !== 0) throw Object.assign(sceneFailure(r.code, seen.error()), { cause: new Error(r.stderr.slice(-2000)) }); return countFrames(path.join(t.outDir, "made"), t.frames); }
    finally { if (t.signal.aborted) await this.cleanup(t.jobId); }
  }
}
export const makeGPU = (c: Config["gpu"]): GPUProvider => (c.provider === "docker" ? new LocalDockerProvider(c) : c.provider === "process" ? new LocalProcessProvider(c) : new NoGPU());
