// Drawings written as code (GLSL): the helpers they can use, and ready ones that are alive. `p` is the place, its middle at 0, y down, the
// shorter side from -.5 to .5; `t` seconds; c1…c4 the layer's colours; v1…v3 its three knobs (0 … 1). It answers red, green, blue, how opaque.
import { codeProblem } from "@forge/contracts";
export const CODE_HELP = `float rnd(vec2 p); float noise(vec2 p); float fbm(vec2 p); mat2 rot(float radians); vec3 hue(float h); float box(vec2 p, vec2 half); float line(vec2 p, vec2 a, vec2 b); float glow(float distance, float size); const float PI, TAU;`;
const HEADER = `const float PI=3.14159265,TAU=6.2831853; uniform float T_,v1,v2,v3; uniform vec3 c1,c2,c3,c4;
float rnd(vec2 p){return hash(int(floor(p.x)),int(floor(p.y)),7);} float noise(vec2 p){return noise(p,3);} float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*noise(p,11+i);p=p*2.02+vec2(13.7,9.2);a*=.5;}return v/.96875;}
mat2 rot(float r){float c=cos(r),s=sin(r);return mat2(c,s,-s,c);} vec3 hue(float h){return clamp(abs(mod(h*6.+vec3(0.,4.,2.),6.)-3.)-1.,0.,1.);} float box(vec2 p,vec2 b){vec2 d=abs(p)-b;return length(max(d,0.))+min(max(d.x,d.y),0.);}
float line(vec2 p,vec2 a,vec2 b){vec2 q=p-a,d=b-a;return length(q-d*clamp(dot(q,d)/max(dot(d,d),1e-6),0.,1.));} float glow(float d,float s){return s/max(abs(d),s*.12);}\n#line 1\n`;
export const codeShader = (code: string, H: string) => H + HEADER + code + `\nvoid main(){vec2 p=(gl_FragCoord.xy-.5*res)/min(res.x,res.y);vec4 q=draw(p,T_);q=clamp(vec4(isnan(q.x)?0.:q.x,isnan(q.y)?0.:q.y,isnan(q.z)?0.:q.z,isnan(q.w)?0.:q.w),0.,1.);o=vec4(lin(q.rgb)*q.a,q.a);}`;
export { codeProblem };
export interface CodeArt { en: string; ar: string; colors: [string, string, string, string]; v: [number, number, number]; /** what the knobs do */ knobs?: [string, string][]; code: string }
export const CODE_ART: Record<string, CodeArt> = {
  hills: { en: "Green hills", ar: "تلال خضراء", colors: ["#1c6fd0", "#a9d4f4", "#8fb653", "#1f3f1c"], v: [0.5, 0.5, 0.5], knobs: [["How fast you fly", "سرعة الطيران"]], code: `float hh(vec2 q){ return .62 * fbm(q * .55) + .30 * noise(q * 1.1 + 4.) + .05 * noise(q * 4.) ; }
vec4 draw(vec2 p, float t){
  vec2 s = p + vec2(t * .010, 0.); vec3 sky = mix(c1, c2, smoothstep(-.55, .12, p.y)); float a = fbm(s * 2.1 + 3.), puff = fbm(s * 5. + a * 1.6), m = smoothstep(.44, .62, a * .55 + puff * .5 + .30 * smoothstep(-.30, .02, p.y) - .12), lit = fbm(s * 5. + a * 1.6 + vec2(.05, -.07)); sky = mix(sky, mix(vec3(.70, .78, .90), vec3(1.), smoothstep(-.06, .10, puff - lit + .05)), m);
  vec3 ro = vec3(t * .10 * v1, 1.05, t * .12 * v1), rd = normalize(vec3(p.x * 1.05, -p.y * 1.02 - .10, 1.)); float d = .4, hit = 0.; if (rd.y < .16) { for (int i = 0; i < 110; i++) { vec3 q = ro + rd * d; float h = q.y - hh(q.xz); if (h < .0025 * d) { hit = 1.; break; } d += max(h * .46, .010 * d); if (d > 14.) { break; } } if (d <= 14.) { hit = 1.; } }
  if (hit < .5) return vec4(sky, 1.);
  vec3 q = ro + rd * d; float e = .012 * d + .004, h0 = hh(q.xz); vec3 n = normalize(vec3(h0 - hh(q.xz + vec2(e, 0.)), e, h0 - hh(q.xz + vec2(0., e)))), L = normalize(vec3(.62, .52, -.30)); float dif = clamp(dot(n, L), 0., 1.), sh = 1.; for (int i = 1; i < 9; i++) { vec3 r = q + L * (.09 * float(i)); sh = min(sh, .5 + 5. * (r.y - hh(r.xz))); } sh = clamp(sh, .22, 1.);
  float blade = noise(q.xz * vec2(90., 60.)) * smoothstep(5., .8, d), tone = noise(q.xz * 1.7); vec3 g = mix(c4, c3, clamp(dif * sh * 1.25 + .10 * (blade - .5) * 3., 0., 1.)) * (.82 + .30 * tone); g += c3 * pow(clamp(1. - n.y, 0., 1.), 2.) * .25 * sh; g = mix(g, c2, 1. - exp(-max(0., d - 2.) * .10)); return vec4(g, 1.);
}` },
  mountains: { en: "Snowy mountains", ar: "جبال ثلجية", colors: ["#4d93cc", "#cfe4f2", "#4a5568", "#ffffff"], v: [0.5, 0.5, 0.5], code: `float hgt(vec2 p, int n){ float v = 0., a = 1., s = 0.; mat2 m = mat2(1.6, 1.2, -1.2, 1.6); for (int i = 0; i < 9; i++) { if (i >= n) { break; } float r = 1. - abs(2. * noise(p) - 1.); r *= r; v += a * r * (i == 0 ? 1. : .35 + .65 * v / s); s += a; p = m * p; a *= .46; } return v / s * 1.5; }
vec4 draw(vec2 p, float t){
  vec3 sky = mix(c1, c2, smoothstep(-.5, .12, p.y)), ro = vec3(t * .035, .66, 0.), rd = normalize(vec3(p.x * .82, -p.y * .8 + .17, 1.)), c; sky = mix(sky, vec3(1.), .75 * smoothstep(.5, .76, fbm(vec2(p.x * 1.6 - t * .015, p.y * 4.))) * smoothstep(.1, -.4, p.y));
  float d = 1.3, step_ = 0., hit = 0.; for (int i = 0; i < 70; i++) { vec3 q = ro + rd * d; float h = q.y - hgt(q.xz * .62 + 4., 4) * smoothstep(1.2, 3.4, d); if (h < .003 * d) { hit = 1.; break; } d += max(h * .42, .014 * d); if (d > 11.) { break; } } if (d <= 11.) { hit = 1.; }
  if (hit < .5) return vec4(sky, 1.);
  vec3 q = ro + rd * d; vec2 u = q.xz * .62 + 4.; float e = .004 * d, h0 = hgt(u, 8), hx = hgt(u + vec2(e, 0.), 8), hz = hgt(u + vec2(0., e), 8); vec3 n = normalize(vec3((h0 - hx) / e * .62, 1., (h0 - hz) / e * .62)), L = normalize(vec3(-.6, .62, -.55)); float dif = clamp(dot(n, L), 0., 1.), steep = 1. - n.y;
  vec3 snow = mix(vec3(.44, .57, .78), vec3(1.05, 1.02, .97), smoothstep(.0, .75, dif)), rock = c3 * (.45 + .9 * dif); c = mix(snow, rock, smoothstep(.56, .74, steep + .16 * (noise(u * 40.) - .5))); c = mix(c, c2, 1. - exp(-max(0., d - 2.) * .10)); return vec4(c, 1.);
}` },
  sky: { en: "Sky and clouds", ar: "سماء وغيوم", colors: ["#4fb0dd", "#bfe6f2", "#ffffff", "#ffffff"], v: [0.5, 0.5, 0.5], code: `vec4 draw(vec2 p, float t){ vec2 q = p + vec2(t * .012, 0.); float a = fbm(q * 1.5 + 3.), b = fbm(q * 3.4 + a * 1.4 - t * .02), d = smoothstep(.40, .80, a * .62 + b * .48); float lit = fbm(q * 3.4 + a * 1.4 + vec2(.06, -.09) - t * .02); vec3 sky = mix(c1, c2, smoothstep(-.6, .7, p.y)); vec3 cl = mix(vec3(.80, .83, .92), vec3(1.), smoothstep(-.12, .14, b - lit + .06)); return vec4(mix(sky, cl, d * .95), 1.); }` },
  fire: { en: "Wall of fire", ar: "جدار من نار", colors: ["#5a0a02", "#e8420c", "#ffab2e", "#fff3c0"], v: [0.4, 0.4, 0.5], knobs: [["Speed", "السرعة"], ["Height", "الارتفاع"]], code: `vec4 draw(vec2 p, float t){
  float y = .5 - p.y, s = 1. + 1.6 * v1; vec2 q = vec2(p.x * 2.6, y * 1.7 - t * .9 * s); float w = fbm(q * 1.2 + vec2(0., -t * .5)); q.x += (w - .5) * 1.3 * y; float f = fbm(q * vec2(2.1, 1.25) + w), g = f * 1.45 - y * (2.3 - 1.2 * v2) + .10, k = clamp(g * 1.6, 0., 1.);
  vec3 c = mix(c1, c2, smoothstep(.0, .45, k)); c = mix(c, c3, smoothstep(.35, .75, k)); c = mix(c, c4, smoothstep(.70, 1., k)); float a = smoothstep(.02, .30, k);
  for (int i = 0; i < 40; i++) { float n = float(i), l = fract(t * (.18 + .3 * rnd(vec2(n, 1.))) * s + rnd(vec2(n, 2.))); vec2 o = vec2((rnd(vec2(n, 3.)) - .5) * 1.9 + .07 * sin(t * 2.6 + n * 3. + l * 7.), .55 - l * 1.15); float e = smoothstep(.006 * (1.3 - l), 0., length(p - o)) * (1. - l); c = mix(c, c3 * 1.4, e); a = max(a, e); }
  return vec4(c, a);
}` },
  snow: { en: "Falling snow", ar: "ثلج يتساقط", colors: ["#ffffff", "#cfeeff", "#ffffff", "#ffffff"], v: [0.4, 0.5, 0.5], knobs: [["Speed", "السرعة"], ["How much", "الكثافة"]], code: `// flakes at five distances
vec4 draw(vec2 p, float t){ float a = 0.; vec3 c = c1; for (int k = 0; k < 5; k++) { float f = float(k), n = 16. - f * 2.6; vec2 q = p * n; q.y += -t * (1.1 + f * .25) * (.6 + v1); q.x += sin(t * .5 + f * 2. + p.y * 3.) * .5 + f * 5.3; vec2 id = floor(q), g = fract(q) - .5, o = vec2(rnd(id + f * 17.) - .5, rnd(id + f * 31.) - .5) * .7; float on = step(.72 - v2 * .3, rnd(id + f * 7.)), r = .05 + .07 * rnd(id + f * 3.); a = max(a, on * smoothstep(r, r * .25, length(g - o)) * (.45 + f * .12)); } return vec4(mix(c2, c1, a), a); }` },
  aurora: { en: "Northern lights", ar: "شفق قطبي", colors: ["#02060f", "#5cf08a", "#36b3ff", "#c1ff72"], v: [0.5, 0.5, 0.5], code: `vec4 draw(vec2 p, float t){
  vec3 c = mix(c1, c1 * 2.2, .5 - p.y);
  for (int i = 0; i < 5; i++) {
    float f = float(i), x = p.x * (1.2 + f * .3) + f * 3.1;
    float y = p.y + .12 - f * .05 + .22 * (fbm(vec2(x * 1.6 + t * .12, f * 7. + t * .07)) - .5);
    float ray = .55 + .45 * noise(vec2(x * 26. + t * 1.4, f * 3.));
    float a = smoothstep(.0, .04, -y + .06) * exp(y * (5. + f)) * ray;
    c += mix(c2, c3, f / 4. + .3 * sin(t * .3 + x)) * a * (.22 + .3 * v1);
  }
  c += step(.996, rnd(p * 260.)) * .6 * smoothstep(.1, -.5, p.y);
  return vec4(c, 1.);
}` },
  tunnel: { en: "Tunnel of light", ar: "نفق ضوئي", colors: ["#04050a", "#c1ff72", "#6a5cf5", "#ff7a45"], v: [0.5, 0.5, 0.5], code: `vec4 draw(vec2 p, float t){
  float r = length(p) + .001, a = atan(p.y, p.x) / TAU, z = .28 / r + t * (.4 + 1.4 * v1);
  a += .06 * sin(z * .7 + t * .3);
  vec2 g = vec2(a * 16., z * 3.), f = abs(fract(g) - .5), id = floor(g);
  float e = max(glow(.5 - f.x, .012), glow(.5 - f.y, .014)), on = step(.72, rnd(id + floor(t * 3.) * .0));
  vec3 k = mix(c2, c3, .5 + .5 * sin(z * .5));
  vec3 c = c1 + k * e * .30 + mix(c4, k, rnd(id + 4.)) * on * (.45 + .4 * sin(t * 4. + id.x * 9.));
  return vec4(c * smoothstep(.0, .32, r) + k * exp(-r * 13.) * .8, 1.);
}` },
  road: { en: "Endless grid", ar: "شبكة بلا نهاية", colors: ["#0a0618", "#ff5f8f", "#ffb23e", "#6a5cf5"], v: [0.5, 0.5, 0.5], code: `vec4 draw(vec2 p, float t){
  float h = -.02; vec3 c = mix(c1, c4 * .55, smoothstep(-.6, h, p.y));
  float s = length(p - vec2(0., -.16)), cut = step(.02, abs(fract((p.y + .2) * 17. ) - .5) - .32 + (h - p.y) * -.7 + .12);
  c = mix(c, mix(c3, c2, smoothstep(-.4, .05, p.y)), smoothstep(.232, .228, s) * mix(1., cut, step(-.16, p.y)) * step(p.y, h));
  c += c2 * exp(-max(0., s - .23) * 7.) * .35 * step(p.y, h);
  if (p.y > h) { float z = .13 / (p.y - h); vec2 g = vec2(p.x * z * 3.2, z * 1.6 + t * (1. + 3. * v1)); vec2 f = abs(fract(g) - .5); float w = .015 * z + .012; float e = glow(.5 - f.x, w * .6) + glow(.5 - f.y, w * .8); c = c1 + c2 * min(e, 5.) * .19 * exp(-z * .11) + c4 * exp(-(p.y - h) * 9.) * .7; }
  return vec4(c, 1.);
}` },
  rain: { en: "Rain on glass", ar: "مطر على زجاج", colors: ["#0b1220", "#ffb23e", "#5fa8ff", "#ff5f8f"], v: [0.5, 0.5, 0.5], code: `vec3 city(vec2 q, float blur){ vec3 c = mix(c1, c3 * .35, smoothstep(.6, -.5, q.y)); for (int i = 0; i < 26; i++) { float f = float(i); vec2 o = vec2(rnd(vec2(f, 1.)) * 2. - 1., rnd(vec2(f, 2.)) * .9 - .35); float r = .05 + .10 * rnd(vec2(f, 3.)); vec3 k = mix(c2, mix(c3, c4, step(.6, rnd(vec2(f, 5.)))), step(.45, rnd(vec2(f, 4.)))); c += k * smoothstep(r, r - .004 - blur, length(q - o)) * .34; } return c; }
vec4 draw(vec2 p, float t){
  vec2 off = vec2(0.); float shine = 0., wet = 0.;
  for (int k = 0; k < 3; k++) {
    float n = 5. + float(k) * 4.; vec2 g = p * vec2(n, n * .5); float col = floor(g.x), go = rnd(vec2(col, float(k) + 40.));
    g.y -= t * (.16 + .5 * go * go) * (.4 + 1.2 * v1) + go * 9.; vec2 id = floor(g), f = fract(g) - .5; if (rnd(id + float(k) * 7.) < .4) { continue; }
    f.x += (rnd(id + 3.) - .5) * .5 + .05 * sin(g.y * 9.); vec2 q = vec2(f.x, (f.y - .22) * 2.); float r = .13 + .12 * rnd(id + 9.), d = length(vec2(q.x, q.y * (q.y < 0. ? .62 : 1.))), m = smoothstep(r, r * .8, d);
    float tr = smoothstep(r * .55, r * .35, abs(f.x)) * smoothstep(-.5, .1, f.y) * step(f.y, .22) * .6;
    if (m > wet) { off = -q / r * .20 * m; wet = m; shine = pow(max(0., 1. - length(q / r - vec2(-.35, -.4)) * 1.5), 2.) + .35 * smoothstep(.75, 1., d / r) * step(0., q.y); } else if (tr > wet) { wet = tr; off = vec2(f.x * .5, 0.); shine = .03; }
  }
  vec3 c = mix(city(p, .035), city(p * .55 + off, .0) * 1.25, wet); return vec4(c + shine * .8 * wet, 1.);
}` },
  warpstars: { en: "Through the stars", ar: "بين النجوم", colors: ["#02030a", "#ffffff", "#8fd0ff", "#c1ff72"], v: [0.5, 0.5, 0.5], code: `vec4 draw(vec2 p, float t){
  vec3 c = c1; float s = .25 + 1.3 * v1;
  for (int i = 0; i < 260; i++) {
    float f = float(i), z = fract(rnd(vec2(f, 1.)) - t * s * .5); vec2 o = (vec2(rnd(vec2(f, 2.)), rnd(vec2(f, 3.))) - .5) * 2.6;
    vec2 a = o * (.12 / (z + .02)), b = o * (.12 / (z + .02 + .09 * s));
    float d = line(p, a, b); c += mix(c3, c2, rnd(vec2(f, 4.))) * smoothstep(.0045 * (1.2 - z), 0., d) * (1. - z);
  }
  return vec4(c + c3 * exp(-length(p) * 6.) * .22, 1.);
}` },
  web: { en: "Living network", ar: "شبكة حيّة", colors: ["#060a08", "#c1ff72", "#ffffff", "#36b3ff"], v: [0.5, 0.5, 0.5], code: `vec2 at(float f, float t){ return vec2(.86 * sin(f * 12.9 + t * (.11 + .1 * rnd(vec2(f, 1.)))), .48 * cos(f * 7.3 + t * (.13 + .1 * rnd(vec2(f, 2.))))); }
vec4 draw(vec2 p, float t){
  vec3 c = c1 + c2 * .05 * fbm(p * 3. + t * .1);
  for (int i = 0; i < 20; i++) { vec2 a = at(float(i), t); float d = length(p - a); c += c3 * smoothstep(.009, .004, d) + c2 * .0005 / (d * d + .0016);
    for (int j = 0; j < 20; j++) { if (j <= i) continue; vec2 b = at(float(j), t); float l = length(a - b), w = smoothstep(.62, .16, l); if (w <= 0.) continue; float q = line(p, a, b), run = fract(t * .5 + float(i) * .37); c += mix(c2, c4, .5 + .5 * sin(float(i + j))) * smoothstep(.0035, 0., q) * w * .75 + c3 * smoothstep(.011, 0., length(p - mix(a, b, run))) * w; } }
  return vec4(c, 1.);
}` },
  chrome: { en: "Liquid chrome", ar: "كروم سائل", colors: ["#07080c", "#dfe7f2", "#6a5cf5", "#ff7a45"], v: [0.5, 0.5, 0.5], code: `float H(vec2 p, float t){ p *= 1.1 + 1.4 * v1; for (int i = 0; i < 3; i++) { float f = float(i) + 1.; p += .45 / f * vec2(sin(p.y * 1.7 * f + t * .5 + f), cos(p.x * 1.5 * f - t * .4 + f * 1.7)); } return .5 + .25 * sin(p.x * 2.2) + .25 * sin(p.y * 1.9 + p.x); }
vec4 draw(vec2 p, float t){
  float e = .004, h = H(p, t); vec3 n = normalize(vec3(H(p + vec2(e, 0.), t) - h, H(p + vec2(0., e), t) - h, e * 1.5)); vec3 r = reflect(vec3(0., 0., -1.), n);
  float y = r.y * .5 + .5; vec3 c = mix(c1, c2, smoothstep(.35, .02, y)); c = mix(c, c2, smoothstep(.50, .53, y) * (1. - smoothstep(.55, .95, y)) * .85);
  c = mix(c, c3, .55 * smoothstep(.15, .9, r.x)); c = mix(c, c4, .5 * smoothstep(.2, .95, -r.x)); c += pow(max(0., dot(n, normalize(vec3(.35, -.5, .8)))), 60.) * .9;
  return vec4(c, 1.);
}` },
  silk: { en: "Silk waves", ar: "أمواج حرير", colors: ["#1b0b2e", "#ff5f8f", "#ffb23e", "#6a5cf5"], v: [0.5, 0.5, 0.5], code: `vec4 draw(vec2 p, float t){
  vec3 c = c1; p = rot(-.35) * p;
  for (int i = 0; i < 9; i++) { float f = float(i), y = p.y + .42 - f * .105 + .10 * sin(p.x * (2.2 + f * .16) + t * (.45 + .06 * f) + f * .9) + .05 * sin(p.x * 5. - t * .6 + f);
    float m = smoothstep(.0, .004, y), sh = exp(-max(y, 0.) * (7. + 5. * v1)); vec3 k = mix(mix(c4, c2, smoothstep(0., 5., f)), c3, smoothstep(4., 9., f)); c = mix(c, mix(k * .42, k, 1. - sh * .9), m); c += vec3(1.) * m * sh * .20 * smoothstep(.02, .0, y); }
  return vec4(c, 1.);
}` },
  rays: { en: "Turning rays", ar: "أشعة تدور", colors: ["#c1ff72", "#a4ee4c", "#ffffff", "#0d1405"], v: [0.5, 0.5, 0.5], code: `vec4 draw(vec2 p, float t){
  float n = floor(8. + 20. * v1), a = atan(p.y, p.x) / TAU * n + t * .35, r = length(p); a += .25 * sin(r * 5. - t);
  float s = smoothstep(.0, fwidth(a) * 1.5, abs(fract(a) - .5) - .25); vec3 c = mix(c1, c2, s);
  float d = abs(r - .22 - .02 * sin(t * 2.)); c = mix(c, c3, smoothstep(.012, .006, d)); return vec4(c + c3 * .22 * exp(-r * 4.), 1.);
}` },
  rings: { en: "Sound rings", ar: "حلقات صوت", colors: ["#080a10", "#36f1ff", "#ff3d6e", "#ffb23e"], v: [0.5, 0.5, 0.5], code: `vec4 draw(vec2 p, float t){
  float r = length(p), a = atan(p.y, p.x), beat = pow(1. - fract(t * 2.), 3.); vec3 c = c1;
  for (int i = 0; i < 7; i++) { float f = float(i), w = .02 + .05 * v1; float q = .13 + f * .062 + (noise(vec2(a * 2.5 + 20., t * 1.6 + f * 4.)) - .5) * w * (1. + 2. * beat) * cos(a * .5) * 1.4; c += mix(mix(c2, c3, f / 6.), c4, step(5.5, f)) * min(1.6, glow(r - q, .0022 + .002 * beat)) * (.55 - f * .045); }
  return vec4(c + c2 * exp(-r * 11.) * (.25 + .7 * beat), 1.);
}` },
  bars: { en: "Equaliser", ar: "أعمدة صوت", colors: ["#0a0c0a", "#c1ff72", "#36b3ff", "#ffffff"], v: [0.5, 0.5, 0.5], code: `vec4 draw(vec2 p, float t){
  float n = 34., x = floor(p.x * n), f = fract(p.x * n) - .5, h = .04 + .36 * pow(noise(vec2(x * .55, t * (2. + 3. * v1))), 1.6) * (1. - .7 * smoothstep(.2, .8, abs(p.x)));
  float y = abs(p.y), cell = step(.18, fract(y * 46.)), on = step(y, h) * step(abs(f), .34) * cell; vec3 k = mix(c2, c3, y / .36);
  vec3 c = c1 + k * on * (p.y < 0. ? 1. : .35) + k * .10 * exp(-y * 7.); float cap = floor(h * 46. + 2.) / 46.; c += c4 * step(abs(y - cap), .007) * step(abs(f), .34) * step(p.y, 0.); return vec4(c, 1.);
}` },
  topo: { en: "Contour map", ar: "خطوط خريطة", colors: ["#f1efe9", "#29272a", "#8d0b18", "#c1ff72"], v: [0.5, 0.5, 0.5], code: `vec4 draw(vec2 p, float t){
  float h = (.62 * noise(p * (1.7 + 2.4 * v1) + vec2(t * .06, t * .04)) + .3 * noise(p * (3.6 + 4. * v1) - t * .05 + 9.) + .08 * noise(p * 9.)) * 12., w = fwidth(h), l = abs(fract(h) - .5), big = abs(fract(h / 5.) - .5) * 5.;
  float a = 1. - smoothstep(w * .5, w * 1.6, .5 - l), b = 1. - smoothstep(w * .9, w * 2.4, 2.5 - big); vec3 c = mix(c1, c2, max(a * .45, b * .9));
  c = mix(c, c4, smoothstep(7.2, 7.25, h) * .8 * (1. - b)); return vec4(c, 1.);
}` },
  fireflies: { en: "Fireflies", ar: "يراعات", colors: ["#050d0a", "#ffe27a", "#1f5d3b", "#c1ff72"], v: [0.5, 0.5, 0.5], code: `vec4 draw(vec2 p, float t){
  vec3 c = mix(c1, c3 * .6, fbm(p * 2.4 + t * .04) * smoothstep(-.5, .6, p.y));
  for (int i = 0; i < 46; i++) { float f = float(i), r = rnd(vec2(f, 1.)); vec2 o = vec2(rnd(vec2(f, 2.)) * 1.9 - .95, rnd(vec2(f, 3.)) * 1.9 - .95) + .12 * vec2(sin(t * (.3 + r) + f), cos(t * (.4 + .5 * r) + f * 2.)); float d = length(p - o), b = pow(.5 + .5 * sin(t * (1. + 2. * r) + f * 5.), 3.); c += mix(c2, c4, r) * b * (.00026 * (.6 + r)) / (d * d + .00016); }
  return vec4(c, 1.);
}` },
  petals: { en: "Falling petals", ar: "بتلات تتساقط", colors: ["#fff3f6", "#ff9db8", "#ffd1dd", "#d94f7a"], v: [0.5, 0.5, 0.5], code: `vec4 draw(vec2 p, float t){
  vec3 c = mix(c1, c3, smoothstep(-.6, .8, p.y));
  for (int i = 0; i < 46; i++) {
    float f = float(i), r = rnd(vec2(f, 1.)), s = .022 + .05 * r * r + .012 * f / 46.; vec2 o = vec2(rnd(vec2(f, 2.)) * 2.1 - 1.05 + .12 * sin(t * (.6 + r) + f), mod(rnd(vec2(f, 3.)) * 1.5 + t * (.06 + .12 * r) * (.5 + v1), 1.5) - .75);
    vec2 q = rot(t * (.4 + r * .5) + f * 2.) * (p - o) / s; q.x /= .35 + .65 * abs(cos(t * (.8 + r) + f)); q.y += .1; float w = .62 * sqrt(max(0., 1. - q.y * q.y)) * (1. + .45 * q.y), notch = .16 * (1. - smoothstep(0., .22, abs(q.x)));
    float m = smoothstep(.0, .06 + .25 * step(.8, r), w - abs(q.x)) * smoothstep(.0, .08, .96 - notch - q.y); c = mix(c, mix(mix(c2, c4, .5 * smoothstep(.2, -1., q.y)), vec3(1.), .25 * smoothstep(.0, .9, q.y) + .18 * smoothstep(.05, .0, abs(q.x))), m * .95);
  }
  return vec4(c, 1.);
}` },
  circuit: { en: "Circuit", ar: "دائرة إلكترونية", colors: ["#04110c", "#36e07a", "#c1ff72", "#ffffff"], v: [0.5, 0.5, 0.5], code: `vec4 draw(vec2 p, float t){
  vec3 c = c1; for (int k = 0; k < 2; k++) { float n = 7. + float(k) * 6.; vec2 g = p * n + float(k) * 3.3, id = floor(g), f = fract(g) - .5; float r = rnd(id + float(k) * 20.), d; if (r < .4) d = abs(f.y); else if (r < .7) d = abs(f.x); else if (r < .85) d = abs(length(f - vec2(.5, .5)) - .5); else d = abs(length(f + vec2(.5, .5)) - .5); float w = smoothstep(.05, .03, d), run = fract((r < .4 ? g.x : g.y) * .12 - t * (.25 + .5 * v1) + rnd(id.yy) * .0 + r); c += c2 * w * (.16 + .1 * float(1 - k)) + c3 * w * pow(run, 14.) * 1.3; float pad = length(f); c += c2 * step(.86, rnd(id + 7.)) * (smoothstep(.2, .17, pad) - smoothstep(.12, .09, pad)) * .7; }
  return vec4(c, 1.);
}` },
  paint: { en: "Moving paint", ar: "ألوان تتموج", colors: ["#ff7a45", "#6a5cf5", "#c1ff72", "#ff5f8f"], v: [0.5, 0.5, 0.5], code: `vec4 draw(vec2 p, float t){
  vec2 q = p * (1.2 + v1 * 2.); for (int i = 0; i < 5; i++) { float f = float(i) + 1.; q += .42 / f * vec2(sin(q.y * f * 1.6 + t * .5 + f), cos(q.x * f * 1.5 - t * .43 + f * 2.)); }
  float a = .5 + .5 * sin(q.x * 2.4), b = .5 + .5 * sin(q.y * 2.1 + 1.), d = .5 + .5 * sin((q.x + q.y) * 1.7 + 2.); vec3 c = mix(mix(c1, c2, smoothstep(.2, .8, a)), mix(c3, c4, smoothstep(.2, .8, b)), smoothstep(.35, .75, d));
  return vec4(c * (.86 + .25 * noise(q * 3.)), 1.);
}` },
};
