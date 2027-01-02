# The Milliframe kit in the motion studio (v426)

The kit (ten studies, a small timeline core, a tracker, a render script) was read, its own 8 tests were run and pass, and its films were looked at.
Nothing of it is in this repository: no recording, frame, picture, mix, sprite or font. What came in is our own code.

| The brief asks for | Where it is here | State |
|---|---|---|
| Ten studies as editable layers, no video in their place | `packages/motion-engine/src/studies.ts` (`STUDIES`), Ready scenes → Motion studies | done; drawn in our way, with the client's words and pictures. They are studies of the movement, not copies of the frames |
| In the gallery, editable copy, still preview | `Sound.tsx` (`blocks-study`), stills in `src/stills` | done. No side-by-side with the recordings: they are private |
| The grid follows its two words (study 04) | each word is a guide (`null`) and its lines hang on it | done for move, scale and turn. The diagonal lines between the two frames were left out |
| Key, text, colour, audio level, undo, duplicate, render | the studio's own inspector, undo, export | was there |
| Stretch and settle | `stretchSettle` (`tools.ts`), "Living moves" | done: both sizes exact at the peak, one undo step |
| Snap to a sound | `snapTo`; the peak falls on a beat of the music when one is near | done for the music's beats |
| Pulse on sound | `react.ts` (v416) | was there |
| Wipe and iris | `APPEAR` (v399) | was there |
| Colour or brightness key | effect `key` (colour, dark, bright; soft edge, tint cleaned off, edge cut in) | done |
| Polygon matte with keys, feather, inverse | a drawn shape as mask; it goes into one other outline | partly: no many-key polygon editor |
| Tracker, with a word when it is lost | `tracker.ts`, `Track.tsx`; hands by MediaPipe | done. It stops at a cut or when the thing is covered |
| Words behind a person in filmed video | `personMatte` (`sight.ts`), Mixed media | done on the device, up to a minute; people only |
| Whole recordings as they are | a video of the client's is kept untouched and can be laid in | was there; no byte-for-byte "original file" export |
| Milliframes, other time bases | whole frames, formulas between them | not done: keys stand on whole frames |
| Crossfades with the sound overlapping | pictures: `TRANSITIONS`; sounds: fades set by hand | partly |
| The 13 command names and the adapter | the studio has its own commands, permissions and undo | not done on purpose: a second set of the same commands |
| Rebuilding the other 6 minutes of the ten films | | not done |

Turning it off: it is all added, nothing was replaced. An old project opens as before; reverting the merge takes the tools away.
A project that uses the `key` effect or a ducked sound needs the motion server of v426 or later for server exports.
