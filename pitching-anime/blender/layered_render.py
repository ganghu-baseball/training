# 投球鏡頭：背景一張（高品質、沒有人）＋逐格人物和影子，在 Blender 裡用線性光疊起來
# 用法：python -I pr.py <pitch3d> <out> <shots.py> plate|frames|bench 鏡頭名 [a:b] [--step n]
import sys,os,time,json,math
ROOT,OUT_,SHOTS,MODE,CN=sys.argv[1:6]; RNG=sys.argv[6] if len(sys.argv)>6 and ':' in sys.argv[6] else ':'
opt={k:v for k,v in (x[2:].split('=') for x in sys.argv[6:] if x.startswith('--'))}
sys.path.insert(0,ROOT+'/engine'); sys.dont_write_bytecode=True
if 'threads' in opt: os.environ['OMP_NUM_THREADS']=opt['threads']
import bpy, numpy as np, scene, kit, stage, setups, park3
from scene import *
V=Vector; kit.WORD='PLAIN'; T0=time.time(); FPSO=30
ns=dict(V=V,math=math,np=np,ss=ss,kit=kit,scene=scene,bpy=bpy,Mat=Mat,mesh=mesh,link=link,Quaternion=Quaternion); exec(compile(open(SHOTS).read(),SHOTS,'exec'),ns)
MO=ns['MOTION'].get(CN,'pitch'); FIST=ns.get('FINGERS',{}).get(MO)
if FIST:          # 這個動作的手指（握把手、貼著球）
    class Player_(scene.Player):
        def __init__(s,*a,**k): k['fingf']=lambda t: FIST(s.R,t); super().__init__(*a,**k)
    setups.Player=Player_
load(); M=setups.make(MO,None); P=M.P; HAS=M.path is not None
B=kit.ball()
if HAS: fly(B,M.path,P.n,M.fine)
else: B.location=(0,-90,-5); B.hide_render=True; M.path=lambda t:(P.hd(t),(0,0,0))
ns.update(P=P,M=M); Q=ns['shots']()[CN]
def flight(tgt,step=.001):          # 球過了本壘繼續飛、落地彈起來、滾到後面的牆
    tr=M.ev['release']; P0=V(P.hd(tr)); tg=V(tgt); f0=setups.throw(P0,tr,tg,41.5,5.4); T_=float((tg-P0).length)/41.5; v=(V(f0(tr+T_-1e-5))-V(f0(tr+T_-step-1e-5)))*(1/step); q=V(tg); TAB=[V(q)]; w=V(setups.back((1,0,0),240))+V((0,0,60)); hd=P.hd
    for _ in range(int((P.T+.1-tr-T_)/step)):
        v.z-=9.81*step; q=q+v*step
        if q.z<.037 and v.z<0: q.z=.037; v.z*=-.42; v.x*=.72; v.y*=.72
        if q.x>M.home[0]+13 and v.x>0: v.x*=-.28
        TAB.append(V(q))
    def path(t):
        if t<tr: return hd(t),(0,0,0)
        return (V(f0(t)) if t<tr+T_ else V(TAB[min(len(TAB)-1,int(round((t-tr-T_)/step)))])),w
    return path
if MO=='pitch': M.path=flight(Q.get('target',(M.home[0]-.43,M.home[1]-.05,.72))); B.animation_data_clear(); fly(B,M.path,P.n,M.fine)
TM=Q['tm']
def tmf(x):
    X=[k[0] for k in TM]; Y=[k[1] for k in TM]; n=len(X); x=min(max(x,X[0]),X[-1])
    h=[X[i+1]-X[i] for i in range(n-1)]; d=[(Y[i+1]-Y[i])/h[i] for i in range(n-1)]; m=[d[0]]+[0 if d[i-1]*d[i]<=0 else (3*(h[i-1]+h[i]))/((2*h[i]+h[i-1])/d[i-1]+(h[i]+2*h[i-1])/d[i]) for i in range(1,n-1)]+[d[-1]]
    i=max(0,min(n-2,sum(1 for a in X if a<=x)-1)); u=(x-X[i])/h[i]; return (1+2*u)*(1-u)**2*Y[i]+u*(1-u)**2*h[i]*m[i]+u*u*(3-2*u)*Y[i+1]+u*u*(u-1)*h[i]*m[i+1]
N=int(round(TM[-1][0]*FPSO)); SC=Q.get('scale',1.1); EXT=int(opt.get('ext',0)); W,H=int(1920*SC)//2*2+EXT,int(1080*SC)//2*2; W0=W-EXT
S=bpy.context.scene
people=[o for o in bpy.data.objects if o.type=='MESH']
# 鏡頭（固定不動）
c=bpy.data.objects.new('cam',bpy.data.cameras.new('cam')); link(c); S.camera=c; p,l=V(Q['pos']),V(Q['look']); c.location=p; c.rotation_mode='QUATERNION'; d=(l-p); q=d.to_track_quat('-Z','Y')
if Q.get('up'): q=ns['upq'](d,Q['up'])
c.rotation_quaternion=q; c.data.lens=Q['lens']; c.data.dof.use_dof=True; c.data.dof.aperture_blades=9; c.data.dof.aperture_fstop=Q.get('f',2.8); c.data.dof.focus_distance=(V(Q['focus'])-p).dot(d.normalized()); c.data.clip_start=.05
if EXT: k=W0/W; c.data.lens*=k; c.data.dof.aperture_fstop*=k; c.data.shift_x=EXT/2/W; CN+='_x'   # 多看右邊 EXT 個像素，比例和景深不變
fov=math.degrees(math.atan(18/Q['lens'])); full=MODE=='plate'
park(Q.get('home',M.home),Q.get('face',M.face),p,look=(l.x,l.y),fov=fov*1.25+5,sun=Q.get('sun',M.sun),stands=(full or opt.get('stands')=='1') and Q.get('stands',True),**{**M.field,**Q.get('field',{})}); M.extra('park')
if Q.get('fixed') and (full or MODE=='look'): Q['fixed'](ns)
if Q.get('live'): Q['live'](ns)
stage.engine('cycles',int(opt.get('spp',Q.get('spp',16))),100,(W,H),Q.get('exp',-.45),7100,quality=95); S.cycles.adaptive_threshold=.04; S.cycles.max_bounces=4; S.cycles.diffuse_bounces=2
if 'threads' in opt: S.render.threads_mode='FIXED'; S.render.threads=int(opt['threads'])
if 'golden' in Q: stage.golden(**Q['golden'])
plate=OUT_+'/plate_%s.exr'%(CN if EXT else Q.get('plate',CN)); os.makedirs(OUT_,exist_ok=True)
print('BENCH setup',round(time.time()-T0,1),'frames',N,flush=True)
if full:
    for o in people+ns.get('LIVE',[]): o.hide_render=True
    B.hide_render=True; S.cycles.samples=int(opt.get('spp',160)); S.cycles.adaptive_threshold=.02; S.render.image_settings.file_format='OPEN_EXR'; S.render.image_settings.color_depth='16'; S.render.filepath=plate; t0=time.time(); S.render.use_border=bool(EXT); S.render.border_min_x=(W0-8)/W; bpy.ops.render.render(write_still=True); print('BENCH plate',round(time.time()-t0,1),flush=True); sys.exit()
# ── 人物層：地面換成簡單的顏色（只負責反光和接影子）──
G=bpy.data.objects['Ground']; XR=-.645; ctr=V((XR+.457,.10,0))
for n in ('Blades','Grit'):
    o=bpy.data.objects.get(n)
    if o: bpy.data.objects.remove(o,do_unlink=True)
def flat(name,col): m=Mat(name,.95,col,spec=.1); return m.m
m=Mat('flatG',.95,(.1,.1,.1),spec=.1); g=m.n('NewGeometry').outputs['Position']; ds=m.n('VectorMath',operation='DISTANCE'); m.l(g,ds.inputs[0]); ds.inputs[1].default_value=(ctr.x,ctr.y,0); m.l(m.mix(m.math('LESS_THAN',ds.outputs['Value'],2.74 if MO=='pitch' else -1.),(.045,.085,.018),(.16,.066,.034)),m.b.inputs['Base Color']); G.data.materials.clear(); G.data.materials.append(m.m)
G.is_shadow_catcher=True
R_=bpy.data.objects.get('Rubber') or G; R_.is_shadow_catcher=True; G.data.update()
S.render.film_transparent=True; S.render.use_border=True; S.render.use_crop_to_border=False
if Q.get('dust') and MODE in ('frames','bench'):
    old=set(bpy.data.objects); ft=(P.go(1.36),P.bone('toe2-1.L').copy())[1]; h=.254-max(0,ft.x-XR-.16)/12
    kit.dust((ft.x-.03,ft.y,0),1.345,scene.FPS,power=.75,dirv=(.35,0),seed=4,n=60)
    for o in set(bpy.data.objects)-old:
        for fc in o.animation_data.action.fcurves:
            if fc.data_path=='location' and fc.array_index==2:
                for k in fc.keyframe_points: k.co.y+=h; k.handle_left.y+=h; k.handle_right.y+=h
# 合成
S.use_nodes=True; nt=S.node_tree; nt.nodes.clear(); rl=nt.nodes.new('CompositorNodeRLayers'); im=nt.nodes.new('CompositorNodeImage'); im.image=bpy.data.images.load(plate) if os.path.exists(plate) else None; ov=nt.nodes.new('CompositorNodeAlphaOver'); co=nt.nodes.new('CompositorNodeComposite'); nt.links.new(im.outputs[0],ov.inputs[1]); nt.links.new(rl.outputs[0],ov.inputs[2]); nt.links.new(ov.outputs[0],co.inputs[0])
L=bpy.data.objects['Sun']; bpy.context.view_layer.update(); sd=L.matrix_world.to_quaternion()@V((0,0,-1)); sd.normalize()
from bpy_extras.object_utils import world_to_camera_view as w2c
# 只框看得到的部分：沿著骨頭取樣，畫面外的樣本不算；影子在畫面外時地面不進鏡頭
SEG=[('head','neck01',.24),('neck01','spine02',.27),('spine02','spine05',.27),('neck01','upperarm01.L',.22),('neck01','upperarm01.R',.22),('upperarm01.L','lowerarm01.L',.19),('upperarm01.R','lowerarm01.R',.19),('lowerarm01.L','wrist.L',.17),('lowerarm01.R','wrist.R',.17),('wrist.L','finger3-1.L',.28),('wrist.R','finger3-1.R',.20),('spine05','upperleg01.L',.25),('spine05','upperleg01.R',.25),('upperleg01.L','lowerleg01.L',.21),('upperleg01.R','lowerleg01.R',.21),('lowerleg01.L','foot.L',.18),('lowerleg01.R','foot.R',.18),('foot.L','toe2-1.L',.22),('foot.R','toe2-1.R',.22)]
def ubox(pts):
    U=[w2c(S,c,a) for a in pts]; U=[u for u in U if u.z>0]
    if not U: return None
    x0,x1,y0,y1=min(u.x for u in U),max(u.x for u in U),min(u.y for u in U),max(u.y for u in U)
    return None if x1<0 or x0>1 or y1<0 or y0>1 else (max(0,x0),min(1,x1),max(0,y0),min(1,y1))
def border(t):
    P.go(t); B={n:P.bone(n).copy() for s in SEG for n in s[:2]}; top=P.bone('head',True).copy(); bt=V(M.path(t)[0]); P.go(t); body=[]; shad=[]
    sm=[(top+V((0,0,.06)),.20),(bt,.12)]+[(V(a),b) for a,b in (Q['reach'](t) if Q.get('reach') else [])]
    for p,q,r in SEG: sm+=[(B[p].lerp(B[q],u/4),r) for u in range(5)]
    for a,r in sm:
        body.append(ubox([a+V((x,y,z)) for x in (-r,r) for y in (-r,r) for z in (-r,r)]))
        if a is bt and (not HAS or t>=M.ev['release']+.05): continue
        h=a+sd*((a.z-.10)/-sd.z); shad.append(ubox([h+V((x,y,0)) for x in (-.24,.24) for y in (-.24,.24)]))
    body=[b for b in body if b]; shad=[b for b in shad if b]; G.visible_camera=R_.visible_camera=bool(shad); A=body+shad
    return (min(b[0] for b in A),max(b[1] for b in A),min(b[2] for b in A),max(b[3] for b in A)) if A else (0,.02,0,.02)
def frame(i,fn):
    x=i/FPSO; tt=tmf(x); sp=abs(tmf(x+1/60)-tmf(x-1/60))*30; mb=sp>.20; S.render.use_motion_blur=mb; S.render.motion_blur_shutter=max(.001,min(1.0,.8*sp*scene.FPS/(4*FPSO)))
    b=border(tt); S.render.border_min_x,S.render.border_max_x,S.render.border_min_y,S.render.border_max_y=(max(b[0],(W0-8)/W),max(b[1],(W0-4)/W),b[2],b[3]) if EXT else b; P.go(tt); S.render.filepath=fn+'.tmp.jpg'; bpy.ops.render.render(write_still=True); os.replace(fn+'.tmp.jpg',fn); return tt,(b[1]-b[0])*(b[3]-b[2])
if MODE=='points':
    BN=dict(stage.BONES); out=dict(t=[],p={k:[] for k in list(BN)+['ball','fing2','fing3']},w={k:[] for k in list(BN)+['ball']}); lean()
    for i in range(N):
        tt=tmf(i/FPSO); P.go(tt); bpy.context.view_layer.update(); J={k:P.bone(b) for k,b in BN.items()}; J['fing2']=P.bone('finger2-3.R',True); J['fing3']=P.bone('finger3-3.R',True); J['ball']=V(M.path(tt)[0]); out['t'].append(round(tt,5))
        for k,a in J.items():
            u=w2c(S,c,a); out['p'][k].append([round(u.x,5),round(1-u.y,5)])
            if k in out['w']: out['w'][k].append([round(z,4) for z in a])
    json.dump(out,open(OUT_+'/points_%s.json'%CN,'w')); print('BENCH points',CN,N); sys.exit()
if MODE=='look':
    nt.links.new(rl.outputs[0],co.inputs[0]); S.use_nodes=False; S.render.use_border=False; S.render.film_transparent=False; G.is_shadow_catcher=R_.is_shadow_catcher=False; G.visible_camera=True; S.render.resolution_percentage=36; S.cycles.samples=6; S.render.use_motion_blur=False
    S.render.resolution_percentage=int(opt.get('pct',36)); S.cycles.samples=int(opt.get('spp',6))
    for t in [float(x) for x in opt['t'].split(',')]: P.go(t); S.render.filepath=OUT_+'/look_%s_%04d.jpg'%(CN,int(round(t*1000))); bpy.ops.render.render(write_still=True)
    print('BENCH look',CN,round(time.time()-T0,1)); sys.exit()
if MODE=='bench':
    for i in [int(x) for x in opt['at'].split(',')]: t0=time.time(); r=frame(i,OUT_+'/bench_%s_%04d.jpg'%(CN,i)); print('BENCH',CN,i,'t=%.3f area=%.2f'%r,round(time.time()-t0,1),flush=True)
    sys.exit()
a,b=(int(x) if x else None for x in RNG.split(':')); D=OUT_+'/'+CN; os.makedirs(D,exist_ok=True); k=int(opt.get('mod',1)); z=int(opt.get('rem',0))
for i in range(a or 0,min(N,b or N)):
    fn=D+'/%04d.jpg'%i
    if i%k!=z or os.path.exists(fn): continue
    import shutil; key=round(tmf(i/FPSO),5); prv=next((j for j in range(i-1,-1,-1) if abs(tmf(j/FPSO)-key)>2e-5),-1)+1
    if prv<i and os.path.exists(D+'/%04d.jpg'%prv): shutil.copy(D+'/%04d.jpg'%prv,fn); continue
    t0=time.time(); r=frame(i,fn); print('F',CN,i,'t=%.3f area=%.2f'%r,round(time.time()-t0,1),flush=True)
