# @forge/ai-adapters

Models on our own machines; no paid service. `import { STYLE_PRESETS } from "@forge/ai-adapters/presets"` is safe in a browser.

- **Director** — `directorFrom(process.env)` → `OllamaDirector`, `OpenAICompatibleDirector` (llama.cpp, vLLM), or `null` when nothing is set up.
  `direct({ prompt, language?, aspects?, seconds?, signal })` → `{ timeline, campaign, scene?, plan, attempts, model, mocked }`. The model answers twice with a
  small plan (words, look); each answer is checked and sent back with what is wrong, three times at most; `build(…)` makes the documents, always the
  same ones for the same plan. With 3D objects, `scene` is rendered first and arrives in the timeline as the sequence `scene3d`.
- **ComfyUIAdapter** — `run({ workflow, set: { "6.text": "…" }, signal })`: a workflow saved with “Save (API format)”.
- **RotoscopeMaskAdapter** — the client of `workers/ai-vfx-worker`: `mask()`, `startDepth()`, `wait()`, `cancel()`, `asset()`.

Every failure is an `AdapterError` with a `code` (timeout, aborted, unreachable, http, refused, bad_answer, failed, config) and `retry`.

| Variable | |
|---|---|
| `OLLAMA_URL`, `OLLAMA_MODEL` | both, e.g. `http://127.0.0.1:11434`, `qwen3:4b` (Apache-2.0) |
| `OLLAMA_NUM_THREAD` | on a processor that also does other work, fewer threads than cores is many times faster |
| `LLM_URL`, `LLM_MODEL`, `LLM_API_KEY?` | an OpenAI-shaped server of our own, used when Ollama isn't set |
| `LLM_TIMEOUT_MS` | for one answer, 180000; Node itself gives up waiting after 300000 |
| `COMFYUI_URL` · `AI_VFX_URL`, `AI_VFX_TOKEN?` | |
| `LOCAL_MOCK=1` | a plan from the brief's own words, without a model: warns, `mocked: true` |

`qwen3:4b` writes usable English and simple Arabic; `qwen2.5:1.5b` is too small for Arabic. Try one: `pnpm --filter @forge/ai-adapters try "…"`.
Look at what the test briefs become: `pnpm --filter @forge/ai-adapters exec tsx scripts/frames.ts <folder>`.
