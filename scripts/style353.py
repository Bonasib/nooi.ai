import cv2, numpy as np, sys, os
from scipy.spatial import Delaunay
S="/home/claude/nooi.ai/public/cine284/"; O="/home/claude/nooi.ai/public/style353/"; os.makedirs(O,exist_ok=True)
W,H=360,270
def rd(f): return cv2.imread(S+f)
def fit(im,cx=.5):
    h,w=im.shape[:2]; t=W/H
    if w/h>t: nw=int(h*t); x=int(max(0,min(w-nw,cx*w-nw/2))); im=im[:,x:x+nw]
    else: nh=int(w/t); y=int(max(0,(h-nh)*.3)); im=im[y:y+nh]
    return cv2.resize(im,(W,H),interpolation=cv2.INTER_CUBIC)
base=fit(rd("e_today.webp"))
def save(k,im): cv2.imwrite(O+k+".webp",im,[cv2.IMWRITE_WEBP_QUALITY,82])
def kmeans(im,n):
    Z=im.reshape(-1,3).astype(np.float32); _,l,c=cv2.kmeans(Z,n,None,(cv2.TERM_CRITERIA_EPS+cv2.TERM_CRITERIA_MAX_ITER,20,1),3,cv2.KMEANS_PP_CENTERS)
    return c.astype(np.uint8)[l.flatten()].reshape(im.shape)
def edges(im,lo=60,hi=140,th=2):
    g=cv2.cvtColor(smooth(im,8),cv2.COLOR_BGR2GRAY); e=cv2.Canny(g,lo,hi)
    if th>1: e=cv2.dilate(e,np.ones((th,th),np.uint8))
    return 255-e
def smooth(im,n=6):
    im=cv2.edgePreservingFilter(im,flags=1,sigma_s=40,sigma_r=.35)
    for _ in range(n): im=cv2.bilateralFilter(im,9,50,9)
    return im
def cartoon(im,n=9,lo=60,hi=140,sat=1.25):
    q=kmeans(smooth(im),n); hsv=cv2.cvtColor(q,cv2.COLOR_BGR2HSV).astype(np.float32); hsv[...,1]=np.clip(hsv[...,1]*sat,0,255); q=cv2.cvtColor(hsv.astype(np.uint8),cv2.COLOR_HSV2BGR)
    e=edges(im,lo,hi); return cv2.bitwise_and(q,q,mask=e)
save("realistic",base); save("photo",base)
save("cinematic",fit(rd("g_anamorphic.webp"),.42)); save("still",fit(rd("g_anamorphic.webp"),.42))
save("vintage",fit(rd("g_vintage.webp"),.45))
save("cyberpunk",fit(rd("g_f35.webp"),.42))
save("portrait",fit(rd("g_f85.webp"),.45)); save("concept",fit(rd("e_farfuture.webp")))
an=cartoon(base,10,70,150,1.6); save("anime",an)
save("anim2d",cartoon(base,7,50,120,1.7))
cel=kmeans(smooth(base),5); e=255-edges(base,40,100,3); cel[e>0]=(20,20,20); save("an205cel",cel)
# comic: cartoon + halftone in shadows
cm=cartoon(base,7,50,120,1.9); g=cv2.cvtColor(base,cv2.COLOR_BGR2GRAY)
yy,xx=np.mgrid[0:H,0:W]; dots=((xx%6-3)**2+(yy%6-3)**2)< ((255-g)/255*3.2)**2
cm[dots&(g<150)]=(cm[dots&(g<150)]*.45).astype(np.uint8); save("comic",cm)
wc=cv2.stylization(base,sigma_s=60,sigma_r=.45); paper=np.random.default_rng(3).normal(0,7,(H,W,1)); wc=np.clip(wc*.9+30+paper,0,255).astype(np.uint8); save("watercolor",wc)
g0=cv2.cvtColor(cv2.edgePreservingFilter(base,flags=1,sigma_s=30,sigma_r=.3),cv2.COLOR_BGR2GRAY); inv=cv2.GaussianBlur(255-g0,(0,0),6); dodge=np.clip(g0.astype(float)*255/(256-inv.astype(float)),0,255)
dodge=np.clip((dodge-255)*1.6+255,0,255); paper=np.random.default_rng(7).normal(0,4,dodge.shape); sk=np.clip(dodge+paper,0,255).astype(np.uint8)
save("an205sketch",cv2.cvtColor(sk,cv2.COLOR_GRAY2BGR))
oil=cv2.xphoto.oilPainting(base,5,1); save("an205oil",oil)
px=cv2.resize(kmeans(base,14),(60,45),interpolation=cv2.INTER_AREA); px=kmeans(px,12); save("an205pixel",cv2.resize(px,(W,H),interpolation=cv2.INTER_NEAREST))
ed=255-edges(base,70,150,1); ed=cv2.dilate(ed,np.ones((2,2),np.uint8))
hue=(xx/W*120+150).astype(np.uint8)%180; col=cv2.cvtColor(np.dstack([hue,np.full_like(hue,220),np.full_like(hue,255)]),cv2.COLOR_HSV2BGR)
glow=cv2.GaussianBlur((col*(ed[...,None]/255)).astype(np.float32),(0,0),3)*2.2+col*(ed[...,None]/255)
ne=np.clip((base*.12)+glow,0,255).astype(np.uint8); save("an205neon",ne)
rt=cv2.cvtColor(cartoon(base,4,60,140,1),cv2.COLOR_BGR2GRAY); rt=np.clip(rt.astype(float)*1.05+np.random.default_rng(1).normal(0,10,rt.shape),0,255).astype(np.uint8)
rt=cv2.cvtColor(rt,cv2.COLOR_GRAY2BGR); cv2.rectangle(rt,(0,0),(W-1,H-1),(10,10,10),10); save("an205retro",rt)
sb=cv2.stylization(smooth(base,3),sigma_s=90,sigma_r=.3); sb=np.clip(sb.astype(float)*[0.92,1.0,1.08]+12,0,255).astype(np.uint8); save("an205paint",sb)
pp=kmeans(cv2.GaussianBlur(base,(9,9),0),5); m=np.zeros((H,W,3),np.uint8)
lab=cv2.cvtColor(pp,cv2.COLOR_BGR2GRAY); out=np.full_like(pp,235)
for v in sorted(set(lab.flatten()),reverse=True):
    mk=(lab<=v).astype(np.uint8); sh=np.roll(np.roll(mk,3,0),3,1); out[(sh>0)&(mk==0)]=(out[(sh>0)&(mk==0)]*.78).astype(np.uint8)
    c=pp[lab==v][0]; out[mk>0]=c
save("an205paper",out)
rng=np.random.default_rng(5); pts=np.vstack([rng.integers(0,[W,H],(380,2)),[[0,0],[W-1,0],[0,H-1],[W-1,H-1]]])
cn=cv2.Canny(base,80,160); ey,ex=np.nonzero(cn); idx=rng.choice(len(ex),min(500,len(ex)),replace=False); pts=np.vstack([pts,np.c_[ex[idx],ey[idx]]])
tri=Delaunay(pts); lp=np.zeros_like(base)
for s in tri.simplices:
    p=pts[s].astype(np.int32); mk=np.zeros((H,W),np.uint8); cv2.fillConvexPoly(mk,p,1); c=cv2.mean(base,mask=mk)[:3]
    cv2.fillConvexPoly(lp,p,c)
save("an205lowpoly",lp)
il=cartoon(cv2.stylization(base,sigma_s=40,sigma_r=.35),10,80,160,1.4); save("illustration",il)
print(sorted(os.listdir(O)))
