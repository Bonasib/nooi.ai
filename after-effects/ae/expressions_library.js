// Reusable After Effects expressions. Each block between "@expr name" and "@end" can be pasted into a property as it stands.
// build_pipeline.jsx reads the blocks by name; a line "var x = 1; // @param" is a setting it may change.
// They look for markers that the pipeline writes: "IMPACT <id>" (its strength is the marker's "strength" parameter) and "SFX <tag>".

// @expr overshoot
// On any keyframed property: after each key it runs past the value and settles.
var amp = 0.06;   // @param how far past, in seconds of its speed
var freq = 2.6;   // @param swings a second
var decay = 6.5;  // @param how soon it is still
var n = 0;
if (numKeys > 0) { n = nearestKey(time).index; if (key(n).time > time) n--; }
if (n > 0) {
  var t = time - key(n).time;
  var v = velocityAtTime(key(n).time - thisComp.frameDuration / 10);
  value + v * amp * Math.sin(freq * t * 2 * Math.PI) / Math.exp(decay * t);
} else value;
// @end

// @expr elastic_in
// On Scale: the layer comes in from nothing like rubber, squashing one way while it stretches the other.
var freq = 2.4;     // @param
var decay = 7;      // @param
var squash = 0.35;  // @param 0: none
var t = time - inPoint;
if (t < 0) { [0, 0]; } else {
  var w = Math.cos(freq * t * 2 * Math.PI) / Math.exp(decay * t);
  [value[0] * (1 - w * (1 - squash)), value[1] * (1 - w)];
}
// @end

// @expr decay_shake
// On a camera null's Position: every IMPACT marker of the comp shakes it, hard at once and then less.
var amount = 1;    // @param 0 to 1
var reach = 46;    // @param pixels at 1080 lines
var freq = 17;     // @param
var decay = 8;     // @param
var k = thisComp.height / 1080, x = 0, y = 0, m = thisComp.marker;
for (var i = 1; i <= m.numKeys; i++) {
  var q = m.key(i); if (q.time > time) break;
  if (q.comment.indexOf("IMPACT ") !== 0) continue;
  var t = time - q.time; if (t > 1.5) continue;
  var s = parseFloat(q.parameters && q.parameters.strength); if (isNaN(s)) s = 0.6;
  var e = reach * k * amount * s * Math.exp(-decay * t);
  x += e * Math.sin(t * freq * 6.283 + i * 1.7); y += e * Math.cos(t * freq * 1.27 * 6.283 + i * 2.9);
}
value.length > 2 ? value + [x, y, 0] : value + [x, y];
// @end

// @expr velocity_kick
// On Scale: the faster the layer moves, the more it stretches along its way and thins across it.
var much = 0.00009;  // @param stretch for each pixel a second
var most = 0.45;     // @param the largest stretch
var v = transform.position.velocity, k = Math.min(most, Math.sqrt(v[0] * v[0] + v[1] * v[1]) * much);
var along = Math.abs(v[0]) >= Math.abs(v[1]);
along ? [value[0] * (1 + k), value[1] * (1 - k * 0.55)] : [value[0] * (1 - k * 0.55), value[1] * (1 + k)];
// @end

// @expr velocity_blur
// On a blur's length: as long as the layer named in `who` is fast.
var who = "CAM";      // @param
var much = 0.012;     // @param
var most = 140;       // @param
var v = thisComp.layer(who).transform.position.velocity;
Math.min(most, Math.sqrt(v[0] * v[0] + v[1] * v[1]) * much);
// @end

// @expr marker_pulse
// On Scale or Opacity: a beat at every marker of the comp whose text begins with `word`.
var word = "SFX ";   // @param
var amount = 0.08;   // @param
var decay = 9;       // @param
var m = thisComp.marker, p = 0;
for (var i = 1; i <= m.numKeys; i++) {
  var q = m.key(i); if (q.time > time) break;
  if (q.comment.indexOf(word) === 0) p = Math.exp(-decay * (time - q.time));
}
value * (1 + amount * p);
// @end

// @expr paper_boil
// On Rotation: paper held by a hand, twelve pictures a second.
var degrees = 0.6;  // @param
posterizeTime(12);
seedRandom(index, true);
value + (noise([index * 3.1, time * 12]) * 2 * degrees);
// @end

// @expr parallax
// On Position: near layers follow the PARALLAX null more than far ones.
var depth = 0.5;  // @param 0 far, 1 near
var c = thisComp.layer("PARALLAX").transform.position, o = [thisComp.width / 2, thisComp.height / 2];
value.length > 2 ? value + [(c[0] - o[0]) * depth, (c[1] - o[1]) * depth, 0] : value + [(c[0] - o[0]) * depth, (c[1] - o[1]) * depth];
// @end
