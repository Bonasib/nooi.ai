# What drawing by code taught us

Short notes for whoever builds the next look in `scene-forge-studio/packages/motion-engine`. No client's frame or film is described here.

## Ice
- Worked: a block is one shape with a bright rim, a few straight cracks lit from inside, and a slow refraction of what stands behind it. Splinters as real 3D crystals, thrown by a formula of number and time.
- Failed: noise alone (reads as cloud or marble), and equal cracks everywhere. One big crack and three small ones read as ice; twenty equal ones don't.

## Fire
- Worked: tongues that rise and get thinner (stretch the noise along y, move it up, sharpen with a power), three colours by heat only, and light on what stands near. Sparks are their own layer.
- Failed: fire without light around it. It looks glued on. Add `bloom` or a lamp at the same place, flickering with the same formula.

## Skin, metal, hair
- Metal is what it reflects: a dark band and a bright one are worth more than any texture. Skin needs a warm edge where the light turns away; without it, bodies look like plastic. This is still our weakest point in 3D figures: they are smooth.
- Sorting a picture into skin / metal / hair by colour was wrong on real scenes. It needs a net that knows people, or the client's finger.
- Flat drawing hides all this. When a body has to act, a cartoon (`cartoon.ts`, or a 3D world with `look: "toon"`) is more alive than a half-real one.

## Motion
- The cut and the sound come first. A shot with the right length and a hit on the cut survives a poor picture; the opposite doesn't.
- Hold, then move fast, then hold. Things that move all the time at one speed read as a screen saver.
- One leader in a shot. The rest follows 2–6 frames later and moves less.
- Overshoot a little (8–12 %), and squash before a jump. A walk needs its speed from the stride (`STRIDE`), or the feet slide.
- An outline belongs under all the limbs, not round each one: first everything thicker in the line's colour, then everything in its own.

## Numbers that held
| What | Value |
|---|---|
| Entrance of a word | 10–14 frames at 30 |
| From one pose to the next | about ⅓ s |
| Blink | 0.14 s, every 2–4 s |
| Letters said a second | 13 |
| Motion blur | half the frame (180°) |
| Shake on a hit | gone in 8–12 frames |
| Bloom | from 0.7, strength 0.3–0.5; more eats the drawing |

## Formulas
- Everything is a function of the frame (and a seed). Never a step from the frame before: exports are drawn in pieces, out of order.
- A hit that dies: `exp(-t*9) * sin(t*60)`. A pulse on the beat: `exp(-fract(t*bpm/60)*5)`.
- A seed must reach the drawing through the noise. A knob that changes nothing is found by the test, not by eye.

## Reading a film before making one
- Guessing shapes by eye and building them from boxes and balls gave a film with the right timing and the wrong everything else. Measure first.
- Cuts judged by eye were 2–3 frames off in a fast film. Take the camera's move out, then look for what rises out of the usual level around it.
- One level of detail for a whole film wastes strokes on calm pictures and starves the busy ones. Add strokes until each picture is close enough.

## The graphics driver
- `fwidth` isn't there in our drawing code on every machine: make edges from the size of the picture (`d * min(res.x, res.y)`).
- A name in our shader can clash with one in a client's code: ours are in capitals with `_`.
- Loops with a changing limit: a fixed limit and `break`.
- Bending a picture by solving it in the shader hung the driver. Use a real net of triangles.
- When memory runs out the picture is black or an old one, with no error. Read a pixel, or ask `Compositor.lost`, and draw again.
- Look at the average AND the worst place when comparing two pictures: a median hides one wrongly coloured thing.

## Comparing with a reference
- Measure 8 frames spread over the film (`measure.ts`), then look at them side by side. A number alone has called a bad film good.
- Time first (which frame of the other fits best), then place, then colour, then detail. The other way round everything is done twice.
- Strokes (`painter.ts`) copy a film closely, but nobody can edit a stroke. A scene of named layers is less alike and is what a client can use. Say which one it is.
