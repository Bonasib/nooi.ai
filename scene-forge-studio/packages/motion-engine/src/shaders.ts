// The compositor's shaders. Pictures travel as premultiplied linear light in 16-bit floats; only the last pass turns them into sRGB numbers.
const H = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler3D;
in vec2 uv; out vec4 o; uniform sampler2D a; uniform vec2 res; uniform float px;
vec3 lin(vec3 c){return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c));}
vec3 enc(vec3 c){c=max(c,0.);return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));}
float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
uint h1(uint h,int v){h=(h^uint(v))*0x85ebca6bu;h^=h>>13;h*=0xc2b2ae35u;h^=h>>16;return h;}
float hash(int x,int y,int z){return float(h1(h1(h1(0x9e3779b9u,x),y),z))/4294967296.;}
float noise(vec2 p,int s){ivec2 i=ivec2(floor(p));vec2 f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i.x,i.y,s),hash(i.x+1,i.y,s),f.x),mix(hash(i.x,i.y+1,s),hash(i.x+1,i.y+1,s),f.x),f.y);}
vec4 un(vec4 c){return c.a>0.?vec4(c.rgb/c.a,c.a):vec4(0.);}
`;
export const VERT_FULL = `#version 300 es
out vec2 uv; void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=p;gl_Position=vec4(p*2.-1.,0.,1.);}`;
/** A layer's own picture put where its matrix says (row 0 of every picture is its top). */
export const VERT_QUAD = `#version 300 es
uniform mat3 m; uniform vec2 res; uniform vec2 sz; uniform vec3 tl; uniform vec2 piv; out vec2 uv; void main(){vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1);uv=p;vec2 l=p*sz;float w=1.;if(tl.z>0.){vec2 v=l-piv;float z=-v.y*sin(tl.x),X=v.x*cos(tl.y)+z*sin(tl.y),Z=z*cos(tl.y)-v.x*sin(tl.y);w=max((tl.z+Z)/tl.z,.02);l=vec2(X,v.y*cos(tl.x))/w+piv;}vec2 q=(m*vec3(l,1.)).xy/res;gl_Position=vec4((q*2.-1.)*w,0.,w);}`;
export const FRAG: Record<string, string> = {
  // what comes from outside (sRGB numbers, any kind of alpha) → premultiplied linear light, pixel for pixel
  ingest: H + `uniform int mode; void main(){vec4 c=texelFetch(a,ivec2(gl_FragCoord.xy),0); if(mode==2)c.a=1.; else if(mode==1)c=un(c); o=vec4(lin(clamp(c.rgb,0.,1.))*c.a,c.a);}`,
  // edges are softened by how much of the pixel the picture covers
  quad: H + `uniform float opacity; uniform vec2 sz; uniform float lod; uniform vec2 crop; uniform float radius; void main(){vec2 q=(uv-.5)*crop+.5;vec4 c=lod>.5?texture(a,q):textureLod(a,q,0.);vec2 w=fwidth(uv);float k;if(radius>0.){float r=min(radius,min(sz.x,sz.y)*.5);vec2 g=abs((uv-.5)*sz)-(sz*.5-r);float d=length(max(g,0.))+min(max(g.x,g.y),0.)-r;vec2 z=w*sz;k=clamp(.5-d/max(max(z.x,z.y),1e-6),0.,1.);}else{vec2 e=clamp(min(uv,1.-uv)/max(w,1e-6)+.5,0.,1.);k=e.x*e.y;}o=c*k*opacity;}`,
  color: H + `uniform vec4 color; void main(){vec2 w=fwidth(uv);vec2 e=clamp(min(uv,1.-uv)/max(w,1e-6)+.5,0.,1.);o=color*e.x*e.y;}`,
  // living colour: mixed as the eye sees it (not in linear light), with a grain too fine to see that keeps the bands away
  gradient: H + `uniform vec2 sz; uniform float opacity; uniform float radius; uniform int kind; uniform int n; uniform float ang; uniform float t; uniform float soft; uniform float seed; uniform vec3 k0; uniform vec3 k1; uniform vec3 k2; uniform vec3 k3; uniform vec3 k4; uniform vec3 k5; float hh(float n){return fract(sin(n*127.1)*43758.5453);}
    vec3 K(int i){return enc(i==0?k0:i==1?k1:i==2?k2:i==3?k3:i==4?k4:k5);}
    void main(){vec2 p=(uv-.5)*sz;float m=min(sz.x,sz.y);vec3 c;
    if(kind==0){vec2 q=p/m;vec2 half_=sz/m*.5;float e=mix(9.,1.6,soft);q+=.06*vec2(sin(q.y*3.1+t*.7+seed),cos(q.x*2.7-t*.6+seed));c=K(0)*.35;float W=.35;for(int i=0;i<n;i++){float a=hh(seed+float(i)*3.7),b=hh(seed+float(i)*5.3+1.);vec2 at=half_*vec2(sin(t*(.23+.31*a)+a*6.28+float(i)*2.4),cos(t*(.27+.29*b)+b*6.28+float(i)*1.7));vec2 d=(q-at)/(.55+.45*a);float w=exp(-dot(d,d)*e);c+=K(i)*w;W+=w;}c/=W;}
    else{float x;if(kind==1){float r=radians(ang);vec2 d=vec2(cos(r),sin(r));x=dot(p,d)/(abs(d.x)*sz.x+abs(d.y)*sz.y)+.5;}else x=length(p/sz)*1.4142;x=clamp(x,0.,1.)*float(n-1);int i=min(int(x),n-2);c=mix(K(i),K(i+1),smoothstep(0.,1.,x-float(i)));}
    c+=(hash(int(gl_FragCoord.x),int(gl_FragCoord.y),7)-.5)/200.;vec2 w=fwidth(uv)*sz;float r=min(radius,m*.5);vec2 g=abs(p)-(sz*.5-r);float d=length(max(g,0.))+min(max(g.x,g.y),0.)-r;float k=clamp(.5-d/max(w.x,w.y),0.,1.)*opacity;o=vec4(lin(clamp(c,0.,1.))*k,k);}`,
  // what is behind (b), blurred (a), through the shape of the glass (c)
  glass: H + `uniform sampler2D b; uniform sampler2D c; uniform float k; uniform float light; void main(){ivec2 p=ivec2(gl_FragCoord.xy);vec4 s=texelFetch(b,p,0);vec4 g=texture(a,uv);o=mix(s,vec4(g.rgb*light,g.a),clamp(texelFetch(c,p,0).a*k,0.,1.));}`,
  edge: H + `uniform sampler2D b; uniform sampler2D c; uniform float width; uniform float strength; uniform float ang; uniform vec2 mid; uniform int n; uniform vec3 k0; uniform vec3 k1; uniform vec3 k2; uniform vec3 k3; uniform vec3 k4; vec3 K(int i){i=i%n;return enc(i==0?k0:i==1?k1:i==2?k2:i==3?k3:k4);}
    void main(){ivec2 p=ivec2(gl_FragCoord.xy);vec4 s=texelFetch(a,p,0);vec2 q=gl_FragCoord.xy-mid;float x=fract(atan(q.y,q.x)/6.2831853+ang/360.)*float(n);vec3 col=lin(mix(K(int(x)),K(int(x)+1),smoothstep(0.,1.,fract(x))));float d=distance(gl_FragCoord.xy,texelFetch(b,p,0).xy);float line=clamp(width+.5-d,0.,1.);float g=clamp(1.7*texture(c,uv).a*strength,0.,1.);float k=max(line*min(strength,1.),g);o=s+vec4(col,1.)*k*(1.-s.a);}`,
  copy: H + `uniform float k; void main(){o=texelFetch(a,ivec2(gl_FragCoord.xy),0)*k;}`,
  // two pictures → one, the way the blend mode says (W3C compositing, in linear light)
  blend: H + `uniform sampler2D b; uniform int mode; void main(){ivec2 p=ivec2(gl_FragCoord.xy);vec4 s=texelFetch(a,p,0),d=texelFetch(b,p,0);vec3 S=un(s).rgb,D=un(d).rgb,B=S;
    if(mode==1)B=S*D; else if(mode==2)B=S+D-S*D; else if(mode==3)B=mix(2.*S*D,1.-2.*(1.-S)*(1.-D),step(.5,D)); else if(mode==4)B=min(S,D); else if(mode==5)B=max(S,D); else if(mode==6)B=abs(D-S);
    if(mode==7)o=vec4(s.rgb+d.rgb,min(1.,s.a+d.a)); else o=vec4((1.-d.a)*s.rgb+(1.-s.a)*d.rgb+s.a*d.a*B,s.a+d.a-s.a*d.a);}`,
  // luma is read as the number a mask file holds (128 = half), so it is taken after encoding
  mask: H + `uniform sampler2D b; uniform int luma; uniform int inv; void main(){ivec2 p=ivec2(gl_FragCoord.xy);vec4 m=texelFetch(b,p,0);float k=luma==1?lum(enc(un(m).rgb))*m.a:m.a;if(inv==1)k=1.-k;o=texelFetch(a,p,0)*clamp(k,0.,1.);}`,
  mixin: H + `uniform sampler2D b; uniform sampler2D c; uniform float k; uniform int hasMask; uniform int luma; uniform int inv; void main(){ivec2 p=ivec2(gl_FragCoord.xy);float w=k;if(hasMask==1){vec4 m=texelFetch(c,p,0);float q=luma==1?lum(enc(un(m).rgb))*m.a:m.a;w*=inv==1?1.-q:q;}o=mix(texelFetch(b,p,0),texelFetch(a,p,0),clamp(w,0.,1.));}`,
  // the last pass: 8-bit numbers, straight alpha, first row on top
  out: H + `uniform int opaque; void main(){vec4 c=texelFetch(a,ivec2(gl_FragCoord.xy),0);if(opaque==1)o=vec4(enc(min(c.rgb,1.)),1.);else{vec4 u=un(c);o=vec4(enc(min(u.rgb,1.)),clamp(u.a,0.,1.));}}`,
  gauss: H + `uniform vec2 dir; uniform float sigma; void main(){float s=max(sigma,1e-3);int n=int(ceil(s*3.));vec4 c=texture(a,uv);float w=1.;for(int i=1;i<=n;i+=2){float x=float(i),g1=exp(-x*x/(2.*s*s)),g2=exp(-(x+1.)*(x+1.)/(2.*s*s)),g=g1+g2,t=(x*g1+(x+1.)*g2)/max(g,1e-9);vec2 d=dir*t/res;c+=(textureLod(a,uv+d,0.)+textureLod(a,uv-d,0.))*g;w+=2.*g;}o=c/w;}`,
  // distance to the shape, exactly, in log steps (jump flooding): where the nearest edge pixel is
  seed: H + `void main(){ivec2 p=ivec2(gl_FragCoord.xy);float v=texelFetch(a,p,0).a;o=v>.5?vec4(gl_FragCoord.xy-vec2(0.),v,1.):vec4(-1e4,-1e4,0.,0.);}`,
  jump: H + `uniform float step_; void main(){vec2 p=gl_FragCoord.xy;vec4 best=texelFetch(a,ivec2(p),0);float bd=distance(p,best.xy);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 q=p+vec2(x,y)*step_;if(q.x<0.||q.y<0.||q.x>=res.x||q.y>=res.y)continue;vec4 s=texelFetch(a,ivec2(q),0);float d=distance(p,s.xy);if(d<bd){bd=d;best=s;}}o=best;}`,
  glow: H + `uniform sampler2D b; uniform vec3 color; uniform float strength; void main(){vec4 s=texelFetch(a,ivec2(gl_FragCoord.xy),0);float g=(texture(b,uv).a)*strength;float k=1.-s.a*.75;o=vec4(s.rgb*(1.+.25*strength)+color*g*k,min(1.,s.a+g*k*.6));}`,
  shadow: H + `uniform sampler2D b; uniform vec3 color; uniform float opacity; uniform vec2 off; void main(){vec4 s=texelFetch(a,ivec2(gl_FragCoord.xy),0);float g=texture(b,uv-off/res).a*opacity;o=s+vec4(color,1.)*g*(1.-s.a);}`,
  stroke: H + `uniform sampler2D b; uniform vec3 color; uniform float width; void main(){vec4 s=texelFetch(a,ivec2(gl_FragCoord.xy),0);float d=distance(gl_FragCoord.xy,texelFetch(b,ivec2(gl_FragCoord.xy),0).xy);float k=clamp(width+.5-d,0.,1.);o=s+vec4(color,1.)*k*(1.-s.a);}`,
  paper: H + `uniform sampler2D b; uniform sampler2D c; uniform vec3 color; uniform float border; uniform float rough; uniform float shadow; uniform int seed; void main(){vec2 p=gl_FragCoord.xy;vec4 s=texelFetch(a,ivec2(p),0);float d=distance(p,texelFetch(b,ivec2(p),0).xy);
    float n=(noise(p/(22.*px),seed)+.5*noise(p/(7.*px),seed+1)-.75)*rough*border*1.1;float k=clamp(border+n+.5-d,0.,1.);float fib=.94+.12*(noise(p*vec2(.9,.12)/px,seed+2)*.5+noise(p/(2.5*px),seed+3)*.5-.5);
    vec4 paper=vec4(color*fib,1.)*k;vec4 r=vec4(s.rgb*mix(1.,fib,.6),s.a);r+=paper*(1.-r.a);float g=texture(c,uv-vec2(.35,1.)*border*.6/res).a*shadow;o=r+vec4(0.,0.,0.,1.)*g*(1.-r.a);}`,
  doodle: H + `uniform sampler2D b; uniform vec3 color; uniform float width; uniform float wobble; uniform float gap; uniform int seed; void main(){vec2 p=gl_FragCoord.xy;vec4 s=texelFetch(a,ivec2(p),0);float k=0.;for(int i=0;i<2;i++){vec2 q=p+(vec2(noise(p/(34.*px),seed+i*7),noise(p/(34.*px)+9.,seed+i*7+1))-.5)*2.*wobble*(1.+float(i)*.8);ivec2 iq=clamp(ivec2(q),ivec2(0),ivec2(res)-1);float d=distance(q,texelFetch(b,iq,0).xy);float w=width*(.65+.7*noise(p/(60.*px),seed+i*7+2))*(i==0?1.:.55);k=max(k,clamp(w*.5+.5-abs(d-gap-float(i)*width*.6),0.,1.)*(i==0?1.:.8));}
    o=s+vec4(color,1.)*k*(1.-s.a);}`,
  halftone: H + `uniform float cell; uniform float angle; uniform vec3 ink; uniform vec3 paper; uniform float k; void main(){vec2 p=gl_FragCoord.xy;float r=radians(angle);mat2 R=mat2(cos(r),sin(r),-sin(r),cos(r));vec2 g=R*p/cell;vec2 c=floor(g)+.5;vec2 w=(transpose(R)*c)*cell;vec4 s=texelFetch(a,ivec2(p),0);vec4 m=textureLod(a,clamp(w/res,0.,1.),0.);float L=m.a>.01?lum(enc(un(m).rgb)):1.;float rad=sqrt(clamp(1.-L,0.,1.))*.72;float d=length(g-c);float dot_=clamp((rad-d)*cell+.5,0.,1.);vec3 h=mix(paper,ink,dot_);o=vec4(mix(s.rgb,h*s.a,k),s.a);}`,
  chroma: H + `uniform vec2 off; void main(){vec4 r=textureLod(a,uv+off/res,0.),g=textureLod(a,uv,0.),b=textureLod(a,uv-off/res,0.);o=vec4(r.r,g.g,b.b,max(g.a,max(r.a,b.a)));}`,
  grain: H + `uniform float amount; uniform float size; uniform int seed; uniform int f; void main(){vec4 s=texelFetch(a,ivec2(gl_FragCoord.xy),0);vec4 u=un(s);vec2 q=gl_FragCoord.xy/(size*px);float n=noise(q,seed+f*13)+noise(q*1.9+3.,seed+f*13+5)-1.;vec3 e=enc(u.rgb);float L=lum(e);e+=n*amount*.55*(1.-abs(2.*L-1.)*.6);o=vec4(lin(clamp(e,0.,1.))*s.a,s.a);}`,
  glitch: H + `uniform float amount; uniform float blocks; uniform int seed; uniform int f; void main(){vec2 q=uv;int row=int(floor(uv.y*blocks));float on=step(1.-amount*.55,hash(row,f,seed));float sh=(hash(row,f,seed+1)-.5)*.22*amount*on;int fine=int(floor(uv.y*blocks*6.));sh+=(hash(fine,f,seed+2)-.5)*.03*amount*step(.7,hash(fine,f,seed+3));q.x=q.x+sh;float s=(.004+.012*on)*amount;vec4 r=textureLod(a,vec2(q.x+s,q.y),0.),g=textureLod(a,q,0.),b=textureLod(a,vec2(q.x-s,q.y),0.);
    vec4 c=vec4(r.r,g.g,b.b,max(g.a,max(r.a,b.a)));if(q.x<0.||q.x>1.)c=vec4(0.);float line=1.-.12*amount*step(.5,fract(gl_FragCoord.y/(4.*px)));o=vec4(c.rgb*line,c.a);}`,
  grade: H + `uniform float exposure; uniform float contrast; uniform float saturation; uniform float temperature; uniform float tint; uniform vec3 lift; uniform vec3 gamma; uniform vec3 gain; void main(){vec4 s=texelFetch(a,ivec2(gl_FragCoord.xy),0);vec3 c=un(s).rgb*exp2(exposure);c*=vec3(1.+temperature*.3,1.-tint*.2,1.-temperature*.3);c=max(c*gain+lift*(1.-min(c,1.)),0.);c=pow(c,1./max(gamma,vec3(.05)));c=.18*pow(c/.18,vec3(max(contrast,0.)));c=max(mix(vec3(lum(c)),c,saturation),0.);o=vec4(c*s.a,s.a);}`,
  lut: H + `uniform sampler3D cube; uniform float n; uniform float k; uniform vec3 lo; uniform vec3 hi; void main(){vec4 s=texelFetch(a,ivec2(gl_FragCoord.xy),0);vec3 c=un(s).rgb;vec3 e=clamp((enc(min(c,1.))-lo)/(hi-lo),0.,1.);vec3 r=lin(clamp(texture(cube,(e*(n-1.)+.5)/n).rgb,0.,1.));o=vec4(mix(c,r,k)*s.a,s.a);}`,
  vignette: H + `uniform float amount; uniform float softness; void main(){vec4 s=texelFetch(a,ivec2(gl_FragCoord.xy),0);float d=length((uv-.5)*2.)/1.41421;float k=1.-amount*smoothstep(1.-softness,1.05,d);o=vec4(s.rgb*k,s.a);}`,
};
