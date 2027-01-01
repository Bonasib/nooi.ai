# Forge brief (1 January 2027): what is there, what was added, what is missing

Paths are in `scene-forge-studio/`. "Engine" is `packages/motion-engine`.

## Map
- Route: `/forge/` (`apps/web-studio/src/main.tsx`), built into `public/forge`. State and history: `store.ts` (`State`, `past`/`future`, `setTimelineStep`). Saving: IndexedDB `scene-forge`, 250 ms after a change and when the page is left (`save`).
- Contract: `packages/contracts/src/timeline.ts` (`TimelineGraph`). Commands for people, the API and agents: `motion-engine/src/commands.ts`. One evaluation for preview, browser export and server: `evaluate.ts`, drawn by `compositor.ts`.
- Words to changes: `packages/ai-adapters/src/vibe.ts` (`understand`, `vibe`, `applyVibe`).

## Added in v419
| Brief | Where |
|---|---|
| Room: 56 / 226 / 278 / 246, a drawer under 1200, one sheet under 900, time's height dragged and restored | `Shell.tsx`, `app.css` (`.w2`) |
| Flag and rollback | `?shell=1` or "The earlier layout"; `?shell=2` brings the new one back |
| 01 out-of-range notice, never a silent seek; names keep their last words; tools found by search | `Preview.tsx` (`Away`), `Timeline.tsx` (`Name`), `Shell.tsx` |
| 04 target, range, plan on a copy, before / after, Apply / Discard / Make again, stale plans refused | `Say.tsx`, `store.ts` (`Target`, `Staged`, `shown`), `ai-adapters/src/scope.ts` (`beyond`, `changesOf`) |
| 05 mark a start and an end, a scene that only points at a stretch of time | `Say.tsx` (`ByHand`, `MarkScene`), `TimelineGraph.scenes` |
| The test shot: a title 48 px up over 12 frames from behind a façade on a beat | `scope.ts` (`plainMove`), `mask.shown`; `motion-engine/test/v419.test.ts` |
| 02 first key from the empty curves, value and speed, units | `Graph.tsx` |
| 03 fit all, zoom, what each port is, the picked layer's wire | `Graph.tsx` |
| 06 length of the sound, strikes heard against beats counted, half and double | `Rhythm.tsx` (`Facts`) |
| 09 where a ready scene goes in, its shape and length, search | `Sound.tsx` (`BlocksDialog`) |

Old projects: both new fields are optional, so they open unchanged. A server from before v419 refuses a project that uses them: update the motion server after the merge.

## Already there
Keyframes on any property with curves and handles; spatial paths apart from timing; parents, alpha and luma masks, blend modes, trim paths, compositions inside compositions; animation by joined Arabic words; cycles refused for parents, masks and compositions; one evaluation for preview and export; seeded randomness; beats, strikes and three bands; sounds with waveform, level, pan and fades; remaking one scene of a film made from words; comparing with a reference; price before every paid job.

## Partly there
- Time is whole frames at `fps` as a number, not a fraction (30000/1001 isn't exact).
- Each request goes in as one step; the project has no revision number, a plan is tied to the exact state it was made from.
- Saving from two tabs at once: the last one wins; no merge question.
- Mute is there through level; no solo, no peak warning.

## Not there yet
Box selection of keys, copying curves, ripple, locked tracks, minimap and bypass of nodes, tapping a tempo, attack and release of the bands, baking rhythm into keys, shot cards (lens, aperture, alternatives), a pixel comparison of browser and server exports, a measured run with 100 layers.
