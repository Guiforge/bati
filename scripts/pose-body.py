"""Pose a real human body (MPFB, CC0) in Blender, for scripts/art-loop.py's `<slug>.body.png`.

    flatpak run --filesystem=$PWD --env=BLENDER_USER_RESOURCES=$PWD/bres org.blender.Blender -b \\
        --python scripts/pose-body.py -- <out dir> <camera angles, 0 = from behind> <one|shift|tips|negative|pike>

Needs the MPFB 2.0.18 extension in that Blender profile. The stick mannequin left the anatomy to the
model, which got the head, the hands and the proportions wrong upside down. The body is posed standing,
arms overhead, then turned over. No floor: the model copies it as a grey box.
Shipped: one, shift, tips at 0, pike at 48, negative at 80, then `magick -modulate 135`.
"""
import bpy, sys, math
import numpy as np
from mathutils import Vector, Matrix
from bl_ext.user_default.mpfb.services.humanservice import HumanService
out = sys.argv[sys.argv.index("--")+1]
az = [float(a) for a in sys.argv[sys.argv.index("--")+2].split(",")]
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
macro = {"gender":1.0,"age":0.5,"muscle":0.72,"weight":0.42,"proportions":0.75,"height":0.5,"cupsize":0.5,"firmness":0.5,
         "race":{"asian":0.33,"caucasian":0.34,"african":0.33}}
body = HumanService.create_human(macro_detail_dict=macro)
rig = HumanService.add_builtin_rig(body, "default")
print("SCALE", body.dimensions, rig.dimensions, rig.scale)
bpy.context.view_layer.update()
P = rig.pose.bones
up = lambda: bpy.context.view_layer.update()
def reset():
    for b in P: b.matrix_basis = Matrix.Identity(4)
    up()
def rot(n, R):
    b=P[n]; h=b.head.copy(); b.matrix = Matrix.Translation(h) @ R.to_4x4() @ Matrix.Translation(-h) @ b.matrix; up()
def aim(n, d, tip=None):
    b=P[n]; v=(P[tip or n].tail-b.head).normalized(); rot(n, v.rotation_difference(Vector(d).normalized()).to_matrix())
def RY(deg): return Matrix.Rotation(math.radians(deg),3,'Y')
H = 1.0
def arm(s, d, fingers, palm, cl):
    # cl: clavicle lift in degrees
    sg = 1 if s=="L" else -1
    rot(f"clavicle.{s}", RY(-sg*cl))
    aim(f"upperarm01.{s}", d, f"upperarm02.{s}")
    aim(f"lowerarm01.{s}", d, f"lowerarm02.{s}")
    hand(s, d, fingers, palm, ("upperarm01","upperarm02","lowerarm01","lowerarm02"))
def bent(s, wrist, pole, fingers, palm, cl):
    """Two-bone reach: the wrist at `wrist`, the elbow pushed toward `pole`."""
    rot(f"clavicle.{s}", RY(-(1 if s=="L" else -1)*cl))
    sh=P[f"upperarm01.{s}"].head.copy(); el=P[f"lowerarm01.{s}"].head; wr=P[f"wrist.{s}"].head
    a=(el-sh).length; b=(wr-el).length; t=Vector(wrist)-sh; L=min(t.length,(a+b)*.995); u=t.normalized()
    ca=(a*a+L*L-b*b)/(2*a*L); p=Vector(pole); p=(p-u*p.dot(u)).normalized()
    e=sh+u*a*ca+p*a*math.sqrt(1-ca*ca)
    print(s,"elbow angle",round(math.degrees(math.acos((a*a+b*b-L*L)/(2*a*b)))))
    aim(f"upperarm01.{s}", e-sh, f"upperarm02.{s}")
    d=sh+u*L-P[f"lowerarm01.{s}"].head; aim(f"lowerarm01.{s}", d, f"lowerarm02.{s}")
    hand(s, d, fingers, palm, ("lowerarm01","lowerarm02"))
def hand(s, d, fingers, palm, share):
    d=Vector(d).normalized()
    # hand frame now: finger direction, and palm normal from the knuckle line
    def frame():
        w=P[f"wrist.{s}"].head; m=P[f"finger3-1.{s}"].head
        f=(m-w).normalized(); k=(P[f"finger2-1.{s}"].head-P[f"finger5-1.{s}"].head)
        n=f.cross(k).normalized()*(1 if s=="L" else -1)   # sign checked on the render
        n=(n-f*n.dot(f)).normalized(); return f,n
    f=Vector(fingers).normalized(); n=Vector(palm).normalized(); n=(n-f*n.dot(f)).normalized()
    f0,n0=frame()
    A=Matrix((f0,n0,f0.cross(n0))).transposed(); B=Matrix((f,n,f.cross(n))).transposed()
    R=B@A.transposed()
    # the twist about the forearm is shared along the arm, the rest is the wrist
    q=R.to_quaternion(); tw=2*math.atan2(Vector((q.x,q.y,q.z)).dot(d), q.w); tw=(tw+math.pi)%(2*math.pi)-math.pi
    for b in share: rot(f"{b}.{s}", Matrix.Rotation(tw/len(share),3,d))
    f0,n0=frame()
    A=Matrix((f0,n0,f0.cross(n0))).transposed(); rot(f"wrist.{s}", B@A.transposed())
def com():
    seg=[(.081,"neck01","head",.8),(.497,"spine05","spine01",.45)]
    for s in "LR": seg+=[(.028,f"upperarm01.{s}",f"upperarm02.{s}",.44),(.022,f"lowerarm01.{s}",f"wrist.{s}",.6),
        (.10,f"upperleg01.{s}",f"upperleg02.{s}",.43),(.061,f"lowerleg01.{s}",f"lowerleg02.{s}",.55)]
    m=sum(a[0] for a in seg); return sum((P[a].head.lerp(P[b].tail,t)*w for w,a,b,t in seg),Vector())/m
def RX(deg): return Matrix.Rotation(math.radians(deg),3,'X')
def press(kind):
    reset()
    lean={"negative":-3,"pike":-14}[kind]          # torso, toward the fingers (+Y)
    rot("root", RX(lean)); up()
    if kind=="pike":
        for b in ("spine05","spine04"): rot(b, RX(-3))
    for s,sg in (("L",1),("R",-1)):
        d=(sg*.02,.09,-1) if kind=="negative" else (sg*.05,-1,.36)
        aim(f"upperleg01.{s}",d,f"upperleg02.{s}"); aim(f"lowerleg01.{s}",d,f"lowerleg02.{s}")
        aim(f"foot.{s}",(sg*.1,-.75,-.75) if kind=="negative" else (sg*.05,.05,1),f"toe1-1.{s}")
        if kind=="pike":
            for n in range(1,6): aim(f"toe{n}-1.{s}",(0,-.75,.65))
    c=(P["upperarm01.L"].head+P["upperarm01.R"].head)/2
    drop={"negative":.41,"pike":.345}[kind]; back={"negative":-.10,"pike":-.10}[kind]
    for s,sg in (("L",1),("R",-1)):
        bent(s,(sg*.27,c.y+back,c.z+drop),(sg*(.75 if kind=="pike" else .55),-.7,0),(-sg*.08,1,0),(0,0,1),24)
    for b in ("neck01","neck02","neck03"): rot(b, RX(4 if kind=="pike" else 3))
    print(kind,"head top z",round(P["head"].tail.z,3),"wrist z",round(P["wrist.L"].head.z,3),"heel y",round(P["foot.L"].head.y,3))
def slab(name,lo,hi,c):
    bpy.ops.mesh.primitive_cube_add(location=[(a+b)/2 for a,b in zip(lo,hi)]); o=bpy.context.object
    o.scale=[(b-a)/2 for a,b in zip(lo,hi)]; o.data.materials.append(mat(name,c)); return o
def pose(kind, t):
    """Standing frame. The hero's right hand (R, -x) carries."""
    reset()
    chest=t if kind=="one" else TILT[kind]; pel=chest*.45 if kind=="one" else t*.5
    rot("root", RY(pel))
    for b in ("spine05","spine04","spine03","spine02"): rot(b, RY((chest-pel)/4))
    v=SPREAD
    for s,sg in (("L",1),("R",-1)):
        a=math.radians(v+(LEAN if kind=="one" else -t*.4)*sg); d=(sg*math.sin(a),0.03,-math.cos(a))
        aim(f"upperleg01.{s}",d,f"upperleg02.{s}"); aim(f"lowerleg01.{s}",d,f"lowerleg02.{s}")
        aim(f"foot.{s}",(d[0],-.35,d[2]),f"toe1-1.{s}" if f"toe1-1.{s}" in P else None)
    up_=(0,0,1); back=(0,1,0)
    arm("R",(0,0,1),(-0.12,1,0),(0,0,1),40)
    if kind=="one": arm("L",(1,0,.10),(1,0,.04),(0,-.2,1),4)
    if kind=="shift": arm("L",FREE,(0.25,1,0),(0,0,1),38)
    if kind=="tips":
        arm("L",FREE_T,(0.20,.80,.56),(.12,-.55,.82),37)
        # a tent: every fingertip straight down, the thumb too
        for n,x in ((1,-.62),(2,-.32),(3,.04),(4,.30),(5,.42)):
            aim(f"finger{n}-1.L",(x,{1:.05,2:.75,3:.85,4:.65,5:.2}[n],{1:1,2:.62,3:.58,4:.7,5:1}[n])); aim(f"finger{n}-2.L",(x*.6,.12,1)); aim(f"finger{n}-3.L",(x*.35,-.02,1))
        print("tips z",[round(P[f"finger{n}-3.L"].tail.z,3) for n in range(1,6)],"support",[round(P[f"finger{n}-3.R"].tail.z,3) for n in range(1,6)])
    for b in ("neck01","neck02","neck03"): rot(b, Matrix.Rotation(math.radians(9),3,'X'))
TILT={"one":0,"shift":2,"tips":5}; SPREAD=34; LEAN=-9; T={"one":19,"shift":36,"tips":26}; GOAL={"one":0,"shift":.07,"tips":.05}
FREE=(0.26,0,0.966); FREE_T=(0.47,0,0.883)
# materials
def mat(n,c):
    m=bpy.data.materials.new(n); m.diffuse_color=(*c,1); return m
body.data.materials.clear()
for n,c in (("skin",(.80,.50,.32)),("cloth",(.06,.075,.12)),("hair",(.02,.015,.012))): body.data.materials.append(mat(n,c))
co=[v.co.copy() for v in body.data.vertices]
wl=rig.matrix_world.inverted()
bh=lambda n: rig.data.bones[n].head_local
hip=bh("upperleg01.L").z; knee=bh("lowerleg01.L").z; sh=bh("upperarm01.L"); neck=bh("neck01"); head=bh("head"); print("head",head,"top",max(c.z for c in co),"front",min(c.y for c in co if c.z>head.z))
for p in body.data.polygons:
    c=sum((co[i] for i in p.vertices),Vector())/len(p.vertices); x=abs(c.x); m=0
    if knee+.06*(hip-knee) < c.z < hip+.16 and x < sh.x*1.6: m=1
    if hip+.1 <= c.z < sh.z+.035 and x < sh.x*.80: m=1
    if (c.z>head.z-.07 and c.y>head.y-.005) or (c.z>head.z+.045 and c.y>head.y-.075) : m=2
    p.material_index=m; p.use_smooth=True
floor=bpy.data.objects.new("floor",None)  # no floor: FLUX copies it as a grey box
sc=bpy.context.scene; sc.render.engine="BLENDER_WORKBENCH"; sh_=sc.display.shading; sh_.light="STUDIO"; sh_.color_type="MATERIAL"
sh_.show_cavity=True; sh_.show_shadows=True; sh_.shadow_intensity=.5; sc.display.light_direction=(.3,-.5,.8)
sh_.show_object_outline=False
sc.render.resolution_x=sc.render.resolution_y=1024; sc.display.render_aa="16"
sc.view_settings.view_transform='Standard'; w=bpy.data.worlds.new("w"); sc.world=w; w.color=(.0033,.0048,.0091); sh_.background_type="WORLD"
cam=bpy.data.objects.new("c",bpy.data.cameras.new("c")); sc.collection.objects.link(cam); sc.camera=cam; cam.data.lens=85
root=bpy.data.objects.new("turn",None); sc.collection.objects.link(root)
top=body
while top.parent: top=top.parent
top.parent=root
for kind in (sys.argv[-1].split("+") if "+" in sys.argv[-1] else [sys.argv[-1]]):
    if kind in ("negative","pike"): press(kind)
    else: pose(kind,T[kind])
    print(kind,"com minus hand",round(com().x-P["wrist.R"].head.x,3),"wrists z",round(P["wrist.R"].head.z,3),round(P["wrist.L"].head.z,3))
    root.matrix_world=Matrix.Rotation(math.pi,4,'Y'); up()
    dg=bpy.context.evaluated_depsgraph_get(); ev=body.evaluated_get(dg); me=ev.to_mesh()
    V=np.array([ev.matrix_world@v.co for v in me.vertices]); zmin=V[:,2].min(); print("height",V[:,2].max()-zmin)
    floor.location.z=zmin+.004
    if kind=="negative":
        w0=V[V[:,2]>V[:,2].max()-.35][:,1].max()+.004
        props=[slab("wall",(-.42,w0,zmin),(.15,w0+.06,V[:,2].max()+.05),(.10,.115,.15)), slab("cushion",(-.12,-.06,zmin),(.12,w0-.01,zmin+.05),(.20,.22,.27))]
    if kind=="pike":
        F=V[V[:,1]<V[:,1].min()+.16]; top=F[:,2].min()
        props=[slab("box",(-.24,V[:,1].min()-.12,zmin),(.24,V[:,1].min()+.26,top),(.33,.19,.09))]
    if kind in ("negative","pike"):
        up(); V=np.vstack([V]+[np.array([o.matrix_world@Vector(q) for q in o.bound_box]) for o in props])
    c=(V.max(0)+V.min(0))/2; size=max(np.ptp(V[:,0]),np.ptp(V[:,2]),np.ptp(V[:,1])*.98)
    for A in az:
        t=math.radians(A); dist=size*2.75
        cam.location=Vector((c[0]+math.sin(t)*dist, c[1]+math.cos(t)*dist, c[2]+size*(.72 if kind=="negative" else .10)))
        cam.rotation_euler=(Vector(c)-cam.location).to_track_quat("-Z","Y").to_euler()
        sc.render.filepath=f"{out}/{kind}_{int(A)}.png"; bpy.ops.render.render(write_still=True)
    root.matrix_world=Matrix.Identity(4); up()
