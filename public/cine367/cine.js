// v367: a character on a film set, drawn on the visitor's device (WebGL). The person is cut out of their picture (c-<view>.webp) and has a relief
// (n-<view>.webp: which way each point faces, how near it is), so a key light travels over the face, a coloured light traces the edge, the camera
// drifts with real depth, and smoke and out-of-focus lights move behind them. Each cut to the next shot is a sweep of light with a fast dolly.
const VS = `attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}`;
const FS = `precision highp float;varying vec2 v;
uniform sampler2D c0,n0,c1,n1;uniform vec2 res,s0,s1,ptr;uniform vec4 cam0,cam1;uniform vec4 k0,k1;uniform float t,p,seed,fine;uniform vec3 KEY,RIM,BG;
float h(vec2 q){q=fract(q*vec2(123.34,456.21));q+=dot(q,q+45.32);return fract(q.x*q.y);}
float ns(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 q){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*ns(q);q=q*2.03+7.1;a*=.5;}return s;}
vec3 set(vec2 u,vec2 cam,float sw){float asp=res.x/res.y;vec2 q=vec2((u.x-.5)*asp,u.y-.5)-cam*.35;
 float back=exp(-dot(q-vec2(0.,.12),q-vec2(0.,.12))*4.2);vec3 c=BG*(.05+.24*u.y)+RIM*back*.085;
 vec2 o=vec2(-.62*sw,.74),d=q-o;float an=atan(d.x,-d.y)-sw*.52;float beam=exp(-an*an*13.)*exp(-length(d)*.55);
 float sm=fb(q*2.2+vec2(t*.045,-t*.02)+seed);c+=KEY*beam*(.03+.42*sm*sm);
 c+=mix(KEY,RIM,.6)*pow(sm,3.)*.12*(1.-u.y);
 for(int i=0;i<9;i++){float f=float(i)+seed*3.1;vec2 b=vec2(h(vec2(f,1.7))*2.-1.,h(vec2(f,9.2))*1.15-.5)*vec2(asp*.62,1.);b+=vec2(sin(t*.11+f*2.),cos(t*.09+f))*.035-cam*(.35+h(vec2(f,3.))*.5);float r=.03+.075*h(vec2(f,5.5));float L=length(q-b);
  c+=mix(KEY,RIM,h(vec2(f,7.)))*(smoothstep(r,r*.35,L)*.07+smoothstep(r,r*.8,L)*smoothstep(r*.55,r*.9,L)*.045)*(.45+.55*sin(t*.5+f*4.));}
 return c;}
// s = picture shape against the frame, k = (whole picture, no cut-out | body | 0 | 0), cam = (x, y, zoom, light angle)
vec4 one(sampler2D C,sampler2D N,vec2 s,vec4 k,vec4 cam,vec2 u){vec2 q=u-vec2(.5,k.y>.5?.5:.56);q=q/cam.z*s;q+=vec2(.5,k.y>.5?.5:1.-(.44*s.y));q.y+=(k.y>.5?0.:0.);
 q+=cam.xy*.06;vec2 e=vec2(q.x,1.-q.y);vec3 n=texture2D(N,clamp(e,.002,.998)).rgb;if(k.x>.5)n=vec3(.5,.5,.5);vec2 off=(cam.xy+ptr*.6)*(n.b-.45)*.052;e+=vec2(-off.x,off.y);n=texture2D(N,clamp(e,.002,.998)).rgb;
 float inb=step(0.,e.y)*step(e.y,1.)*smoothstep(0.,.004,e.x)*smoothstep(1.,.996,e.x);vec4 c=texture2D(C,clamp(e,.001,.999))*inb;c*=k.x>.5?1.:smoothstep(.1,.7,c.a);if(c.a<.004)return vec4(0.);
 vec3 al=pow(c.rgb/c.a,vec3(2.2));if(k.x>.5)return vec4(al*1.05*c.a,c.a);
 vec2 nx=(n.rg*2.-1.);float nz=sqrt(max(.02,1.-min(.98,dot(nx,nx))));vec3 m=normalize(vec3(nx,nz));
 float a=cam.w;vec3 L=normalize(vec3(sin(a)*1.05,.42,.62)),R=normalize(vec3(-sin(a)*1.3,.35,-.32));
 float d=max(0.,dot(m,L)*.86+.14),soft=smoothstep(0.,1.,d);float lum=dot(al,vec3(.3,.6,.1));
 float edge=1.-smoothstep(.0,.9,nz);float r=pow(max(0.,dot(m,R)*.8+.2),2.2)*(.25+1.6*edge);
 vec3 H=normalize(L+vec3(0,0,1));float sp=pow(max(0.,dot(m,H)),26.)*.11*(.4+lum);
 vec3 o=al*(mix(BG*1.1+.035,RIM*.45,.4)*.42+mix(KEY,vec3(1.),.18)*soft*1.62)+RIM*r*(al*1.5+.075)+KEY*sp;
 return vec4(o*c.a,c.a);}
vec4 shot(int w,vec2 u,float bl){vec4 s=vec4(0.);float tot=0.;for(int i=0;i<7;i++){float f=(float(i)+h(u*res*.37+t)*.95)/7.;if(bl<.002)f=0.;if(bl<.002&&i>0)break;float z=1.-bl*f;vec2 q=(u-vec2(.5,.55))*z+vec2(.5,.55);float g=1.-.55*f;s+=g*(w==0?one(c0,n0,s0,k0,cam0,q):one(c1,n1,s1,k1,cam1,q));tot+=g;}return s/tot;}
vec3 film(vec3 x){x*=1.12;return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){vec2 u=v;float asp=res.x/res.y,b=sin(3.14159*p);b*=b;float sw=mix(sign(cam0.w+.001),sign(cam1.w+.001),smoothstep(.3,.7,p));
 vec2 cam=mix(cam0.xy,cam1.xy,smoothstep(0.,1.,p));vec3 bg=set(u,cam+ptr*.2,sw);
 // the sweep of light that carries one shot into the next
 float dir=sw>0.?u.x:1.-u.x;float w=dir*.72+(1.-u.y)*.28+(fb(u*vec2(3.*asp,3.)+t*.25)-.5)*.5;float at=mix(-.35,1.35,p);float m=p<=0.?0.:p>=1.?1.:smoothstep(at+.09,at-.09,w);
 vec4 A=m<.999?shot(0,u,b*.24*fine):vec4(0.),B=m>.001?shot(1,u,b*.34*fine):vec4(0.);vec4 P=mix(A,B,m);P.rgb*=1.-.5*b*(1.-smoothstep(0.,.5,abs(p-.5)));bg*=1.-.45*b;
 float body=mix(k0.y,k1.y,m);vec2 fl=vec2((u.x-.5)*asp,(u.y-.075)*3.4);bg+=body*KEY*exp(-dot(fl,fl)*7.)*.3;
 vec3 c=bg*(1.-P.a)+P.rgb;
 float gl=p>0.&&p<1.?exp(-pow((w-at)*13.,2.))+.13*exp(-pow((w-at)*3.6,2.)):0.;c+=(KEY*vec3(1.,.72,.45)*.9+RIM*.4)*gl*b*.42;c*=1.-b*.12;
 // the lamp just out of frame: its glow and the long streak of the lens
 vec2 lp=vec2(.5-.47*sw,.93+.015*sin(t*.4)),ld=(u-lp)*vec2(asp,1.);float pw=.75+.25*sin(t*.7+seed)+b*1.6;c+=KEY*exp(-length(ld)*6.5)*.2*pw;c+=mix(KEY,RIM,.7)*exp(-abs(ld.y)*115.)*exp(-abs(ld.x)*2.1)*.22*pw;
 float haze=fb(vec2(u.x*asp,u.y)*2.6+vec2(-t*.06,t*.025)+seed*2.);c+=KEY*haze*haze*.02*(1.2-u.y);
 vec2 vg=(u-.5)*vec2(.92,1.05);c*=1.-smoothstep(.28,.78,length(vg))*.62;
 c=film(c);c=pow(c,vec3(1./2.2));c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,1.06);c=mix(c,c*c*(3.-2.*c),.17);
 c+=(h(u*res+fract(t)*91.7)-.5)*.045*(1.-.5*dot(c,vec3(.33)));gl_FragColor=vec4(c,1.);}`;
// the colours of the set: lamp, edge light, dark of the room (linear light)
export const SETS = [[[1, .72, .47], [.08, .48, .8], [.03, .07, .1]], [[1, .78, .52], [.5, .22, .85], [.07, .04, .12]], [[.62, .8, 1], [1, .36, .12], [.03, .055, .11]], [[1, .7, .44], [.06, .62, .45], [.03, .08, .07]], [[1, .76, .56], [.95, .1, .16], [.1, .035, .04]], [[.95, .92, .8], [.3, .62, .16], [.04, .065, .04]]];
/** which set a character stands on: always the same one */
export const setOf = (id) => SETS[[...String(id)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % SETS.length];
export const seedOf = (id) => [...String(id)].reduce((a, c) => (a * 17 + c.charCodeAt(0)) >>> 0, 3) % 97 / 9;
const SHOTS = [{ z: [1, 1.07], x: [-.4, .4], y: [0, .1], a: [.9, .35] }, { z: [1.13, 1.05], x: [.5, -.2], y: [.35, .1], a: [-1.05, -.4] }, { z: [1.02, 1.12], x: [.3, -.3], y: [-.1, .25], a: [.35, 1.15] }, { z: [1.1, 1.01], x: [-.5, .3], y: [.2, 0], a: [-.4, -1.1] }];
const BODY = [{ z: [1.0, 1.05], x: [-.3, .3], y: [0, 0], a: [.95, .45] }, { z: [1.04, 1.0], x: [.3, -.3], y: [0, 0], a: [-.95, -.45] }];
export class Cine {
  constructor(canvas) {
    this.cv = canvas; const gl = this.gl = canvas.getContext("webgl", { alpha: false, antialias: false, preserveDrawingBuffer: true, powerPreference: "low-power" }); if (!gl) throw new Error("no webgl");
    const sh = (k, s) => { const o = gl.createShader(k); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o) || "shader"); return o; };
    const P = this.pr = gl.createProgram(); gl.attachShader(P, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(P, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(P); if (!gl.getProgramParameter(P, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(P) || "link"); gl.useProgram(P);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); const l = gl.getAttribLocation(P, "p"); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0);
    this.u = {}; for (const n of ["c0", "n0", "c1", "n1", "res", "s0", "s1", "ptr", "cam0", "cam1", "k0", "k1", "t", "p", "seed", "fine", "KEY", "RIM", "BG"]) this.u[n] = gl.getUniformLocation(P, n);
    ["c0", "n0", "c1", "n1"].forEach((n, i) => gl.uniform1i(this.u[n], i)); this.tx = new Map(); this.flat = this.tex(null);
  }
  tex(img) { const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    if (img) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([128, 128, 128, 255]));
    for (const [a, b] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, a, b); return t; }
  /** view = {c, n, body, full} → loaded once, the oldest let go after 26 */
  async load(v) { let e = this.tx.get(v.c); if (e) { this.tx.delete(v.c); this.tx.set(v.c, e); return e; }
    const get = (u) => new Promise((ok, no) => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => ok(i); i.onerror = () => no(new Error("picture")); i.src = u; });
    const [a, b] = await Promise.all([get(v.c), v.n ? get(v.n) : null]); if (this.gone) throw new Error("gone"); e = this.tx.get(v.c); if (e) return e;
    e = { c: this.tex(a), n: b ? this.tex(b) : this.flat, w: a.naturalWidth, h: a.naturalHeight }; this.tx.set(v.c, e);
    if (this.tx.size > 26) { const [k, o] = this.tx.entries().next().value; this.tx.delete(k); this.gl.deleteTexture(o.c); if (o.n !== this.flat) this.gl.deleteTexture(o.n); } return e; }
  shape(e, body, w, h) { const pic = e.w / e.h, fr = w / h; return body ? [fr / pic * 1.04, 1.04] : fr >= pic ? [1, pic / fr] : [fr / pic, 1]; }
  cam(i, body, k) { const s = (body ? BODY : SHOTS)[i % (body ? 2 : 4)], m = (a) => a[0] + (a[1] - a[0]) * k; return [m(s.x), m(s.y), m(s.z), m(s.a)]; }
  /** a, b = {e, body, full, i (which shot), k (0…1 through it)}; p = 0…1 from a to b */
  draw({ a, b = a, p = 0, t = 0, seed = 0, set = SETS[0], ptr = [0, 0], fine = 1 }) { const gl = this.gl, u = this.u, w = this.cv.width, h = this.cv.height; gl.viewport(0, 0, w, h);
    [a.e.c, a.e.n, b.e.c, b.e.n].forEach((x, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, x); });
    gl.uniform2f(u.res, w, h); gl.uniform2fv(u.s0, this.shape(a.e, a.body, w, h)); gl.uniform2fv(u.s1, this.shape(b.e, b.body, w, h)); gl.uniform4fv(u.cam0, this.cam(a.i, a.body, a.k)); gl.uniform4fv(u.cam1, this.cam(b.i, b.body, b.k));
    gl.uniform4f(u.k0, a.full ? 1 : 0, a.body ? 1 : 0, 0, 0); gl.uniform4f(u.k1, b.full ? 1 : 0, b.body ? 1 : 0, 0, 0); gl.uniform2fv(u.ptr, ptr); gl.uniform1f(u.t, t); gl.uniform1f(u.p, p); gl.uniform1f(u.seed, seed); gl.uniform1f(u.fine, fine);
    gl.uniform3fv(u.KEY, set[0]); gl.uniform3fv(u.RIM, set[1]); gl.uniform3fv(u.BG, set[2]); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  free() { this.gone = true; const x = this.gl.getExtension("WEBGL_lose_context"); if (x) x.loseContext(); }
}
