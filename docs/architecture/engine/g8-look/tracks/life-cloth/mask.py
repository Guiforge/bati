"""The cloth masks of life-cloth/cloth.py: the painted cloth inside a box, by colour (crimson, its sun and gold trim)."""
import pathlib, sys, numpy as np
from PIL import Image
from scipy import ndimage as nd
R=str(pathlib.Path(__file__).resolve().parents[5])+'/'
def hsv(a):
    rgb=a[...,:3].astype(float)/255
    mx=rgb.max(-1); mn=rgb.min(-1); d=mx-mn+1e-6
    r,g,b=rgb[...,0],rgb[...,1],rgb[...,2]
    h=np.where(mx==r,((g-b)/d)%6,np.where(mx==g,(b-r)/d+2,(r-g)/d+4))*60
    s=d/(mx+1e-6); return h,s,mx
def mask(path, box, gold):
    a=np.array(Image.open(R+path).convert('RGBA'))
    h,s,v=hsv(a)
    x0,y0,x1,y1=box
    inb=np.zeros(a.shape[:2],bool); inb[y0:y1,x0:x1]=True
    red=((h<22)|(h>335))&(s>0.3)&(a[...,3]>128)&inb
    red=nd.binary_opening(red,iterations=2)
    # keep the largest red component
    lab,n=nd.label(red)
    if n>1:
        sz=nd.sum(red,lab,range(1,n+1)); red=np.isin(lab,1+np.nonzero(sz>150)[0])
    # join the halves the sun splits, then take the sun in
    m=nd.binary_fill_holes(nd.binary_closing(red,structure=np.ones((61,1),bool)))
    m=nd.binary_fill_holes(m|red)
    # the painted outline / gold trim round the cloth
    m=nd.binary_dilation(m,iterations=gold)&(a[...,3]>0)&inb
    if gold<=2:  # the pennant: the tower's stone it borders stays in the sprite
        m&=~((s<0.2)&(v>0.3))
    if gold>2:  # a standard: the pole under the notch stays in the sprite
        ys,xs=np.nonzero(red); cx=int(round((xs.min()+xs.max())/2))
        col=red[:,cx-3:cx+4].any(1); apex=int(np.nonzero(col)[0].max())
        raw=((h<22)|(h>335))&(s>0.3)
        # the gold tips of the swallow tail, below the red
        gold_px=(h>25)&(h<55)&(s>0.35)&(v>0.45)&(a[...,3]>128)
        tail=np.zeros_like(m); rb=int(ys.max())
        tail[rb-12:rb+24,xs.min()-8:xs.max()+9]=True
        grown=m.copy()
        for _ in range(30): grown|=nd.binary_dilation(grown)&gold_px&tail
        m=grown
        m[apex+1:,cx-7:cx+8]&=raw[apex+1:,cx-7:cx+8]
        # the bowl in front of the right standard stays in the sprite
        yy,xx=np.mgrid[:a.shape[0],:a.shape[1]]
        m&=((xx-450)/158)**2+((yy-772)/86)**2>1
    return a,m
