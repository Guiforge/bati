# cmp.py out.jpg a.png b.png x0 y0 x1 y1 (fractions): crops side by side
import sys
from PIL import Image
out,a,b=sys.argv[1:4]; f=[float(v) for v in sys.argv[4:8]]
ims=[]
for p in (a,b):
  im=Image.open(p).convert('RGB'); w,h=im.size
  ims.append(im.crop((int(w*f[0]),int(h*f[1]),int(w*f[2]),int(h*f[3]))))
W=sum(i.width for i in ims)+8; s=Image.new('RGB',(W,ims[0].height)); x=0
for i in ims: s.paste(i,(x,0)); x+=i.width+8
s.save(out,quality=88)
