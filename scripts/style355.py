# v355: the style pictures from the owner's own board (one woman in twelve looks) — cropped here, and the
# looks with no tile on the board made from that same portrait (sketch, oil, pixel, low-poly), so every
# style picture shows the same person.  Usage: python3 scripts/style355.py <board.jpg>
import cv2, numpy as np, sys, os
from scipy.spatial import Delaunay
O=os.path.join(os.path.dirname(__file__),"..","public","style353"); W,H=360,270
src=cv2.imread(sys.argv[1])
ROWS=[(76,267),(325,511),(570,742)]; COLS=[(21,297),(316,622),(642,932),(951,1244)]
NAMES=[["realistic","cinematic","anime","anim3d"],["anim2d","clay","comic","watercolor"],["vintage","cyberpunk","an205paint","an205chibi"]]
def tile(r,c,cx=.5,cy=.38,z=1.0):
    y0,y1=ROWS[r]; x0,x1=COLS[c]; im=src[y0+3:y1-3,x0+3:x1-3]; h,w=im.shape[:2]
    nh=int(min(h,w*H/W)/z); nw=int(nh*W/H)
    x=int(max(0,min(w-nw,cx*w-nw/2))); y=int(max(0,min(h-nh,cy*h-nh/2)))
    return cv2.resize(im[y:y+nh,x:x+nw],(W,H),interpolation=cv2.INTER_LANCZOS4)
def save(k,im): cv2.imwrite(os.path.join(O,k+".webp"),im,[cv2.IMWRITE_WEBP_QUALITY,84])
CY={"cyberpunk":.22,"vintage":.32}
for r,row in enumerate(NAMES):
    for c,k in enumerate(row): save(k,tile(r,c,.5,CY.get(k,.38)))
base=tile(0,0)
save("photo",base); save("still",tile(0,1)); save("portrait",tile(0,0,.5,.4,1.35))
save("render3d",tile(0,3)); save("illustration",tile(1,0)); fo=cv2.imread(os.path.join(O,"..","cine284","e_farfuture.webp")); h,w=fo.shape[:2]; nw=int(h*W/H); x=(w-nw)//2
save("concept",cv2.resize(fo[:,max(0,x):max(0,x)+nw] if w*H>h*W else fo,(W,H),interpolation=cv2.INTER_AREA))
def kmeans(im,n):
    Z=im.reshape(-1,3).astype(np.float32); _,l,c=cv2.kmeans(Z,n,None,(cv2.TERM_CRITERIA_EPS+cv2.TERM_CRITERIA_MAX_ITER,20,1),3,cv2.KMEANS_PP_CENTERS)
    return c.astype(np.uint8)[l.flatten()].reshape(im.shape)
g0=cv2.cvtColor(cv2.edgePreservingFilter(base,flags=1,sigma_s=30,sigma_r=.3),cv2.COLOR_BGR2GRAY); inv=cv2.GaussianBlur(255-g0,(0,0),6)
dodge=np.clip(g0.astype(float)*255/(256-inv.astype(float)),0,255); dodge=np.clip((dodge-255)*1.6+255,0,255)
sk=np.clip(dodge+np.random.default_rng(7).normal(0,4,dodge.shape),0,255).astype(np.uint8); save("an205sketch",cv2.cvtColor(sk,cv2.COLOR_GRAY2BGR))
oil=cv2.xphoto.oilPainting(cv2.resize(base,(W*2,H*2),interpolation=cv2.INTER_CUBIC),7,1); oil=cv2.resize(oil,(W,H),interpolation=cv2.INTER_AREA)
oil=cv2.addWeighted(oil,1.5,cv2.GaussianBlur(oil,(0,0),2),-.5,0); save("an205oil",oil)
px=kmeans(cv2.resize(kmeans(base,14),(60,45),interpolation=cv2.INTER_AREA),12); save("an205pixel",cv2.resize(px,(W,H),interpolation=cv2.INTER_NEAREST))
rng=np.random.default_rng(5); pts=np.vstack([rng.integers(0,[W,H],(380,2)),[[0,0],[W-1,0],[0,H-1],[W-1,H-1]]])
cn=cv2.Canny(base,80,160); ey,ex=np.nonzero(cn); idx=rng.choice(len(ex),min(500,len(ex)),replace=False); pts=np.vstack([pts,np.c_[ex[idx],ey[idx]]])
lp=np.zeros_like(base)
for s in Delaunay(pts).simplices:
    p=pts[s].astype(np.int32); mk=np.zeros((H,W),np.uint8); cv2.fillConvexPoly(mk,p,1); cv2.fillConvexPoly(lp,p,cv2.mean(base,mask=mk)[:3])
save("an205lowpoly",lp)
print(sorted(os.listdir(O)))
