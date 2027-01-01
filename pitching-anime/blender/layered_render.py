# 投球鏡頭：背景一張（高品質、沒有人）＋逐格人物和影子，在 Blender 裡用線性光疊起來
# 需要另外準備的 3D 投手包（pitch3d/，不在這個 repo 裡）和 bpy 4.5（Python 3.11）
# 用法：python -I layered_render.py <pitch3d> <out> <shots.py> plate|frames|bench|look|points 鏡頭名 [a:b] [--step n]
import sys,os,time,json,math
ROOT,OUT_,SHOTS,MODE,CN=sys.argv[1:6]; RNG=sys.argv[6] if len(sys.argv)>6 and ':' in sys.argv[6] else ':'
opt={k:v for k,v in (x[2:].split('=') for x in sys.argv[6:] if x.startswith('--'))}
sys.path.insert(0,ROOT+'/engine'); sys.dont_write_bytecode=True
if 'threads' in opt: os.environ['OMP_NUM_THREADS']=opt['threads']
import bpy, numpy as np, scene, kit, stage, setups, park3
from scene import *
V=Vector; kit.WORD='PLAIN'; T0=time.time(); FPSO=30
load(); M=setups.make('pitch',None); P=M.P
B=kit.ball(); fly(B,M.path,P.n,M.fine)
ns=dict(V=V,math=math,np=np,P=P,M=M,ss=ss); exec(compile(open(SHOTS).read(),SHOTS,'exec'),ns); Q=ns['shots']()[CN]
TM=Q['tm']
def tmf(x):
    X=[k[0] for k in TM]; Y=[k[1] for k in TM]; n=len(X); x=min(max(x,X[0]),X[-1])
    h=[X[i+1]-X[i] for i in range(n-1)]; d=[(Y[i+1]-Y[i])/h[i] for i in range(n-1)]; m=[d[0]]+[0 if d[i-1]*d[i]<=0 else (3*(h[i-1]+h[i]))/((2*h[i]+h[i-1])/d[i-1]+(h[i]+2*h[i-1])/d[i]) for i in range(1,n-1)]+[d[-1]]
    i=max(0,min(n-2,sum(1 for a in X if a<=x)-1)); u=(x-X[i])/h[i]; return (1+2*u)*(1-u)**2*Y[i]+u*(1-u)**2*h[i]*m[i]+u*u*(3-2*u)*Y[i+1]+u*u*(u-1)*h[i]*m[i+1]
N=int(round(TM[-1][0]*FPSO)); SC=Q.get('scale',1.1); W,H=int(1920*SC)//2*2,int(1080*SC)//2*2
S=bpy.context.scene
people=[o for o in bpy.data.objects if o.type=='MESH']
# 鏡頭（固定不動）
c=bpy.data.objects.new('cam',bpy.data.cameras.new('cam')); link(c); S.camera=c; p,l=V(Q['pos']),V(Q['look']); c.location=p; c.rotation_mode='QUATERNION'; d=(l-p); q=d.to_track_quat('-Z','Y')
if Q.get('up'): q=ns['upq'](d,Q['up'])
c.rotation_quaternion=q; c.data.lens=Q['lens']; c.data.dof.use_dof=True; c.data.dof.aperture_blades=9; c.data.dof.aperture_fstop=Q.get('f',2.8); c.data.dof.focus_distance=(V(Q['focus'])-p).dot(d.normalized()); c.data.clip_start=.05
fov=math.degrees(math.atan(18/Q['lens'])); full=MODE=='plate'
park(M.home,M.face,p,look=(l.x,l.y),fov=fov*1.25+5,sun=Q.get('sun',M.sun),stands=full and Q.get('stands',True),**{**M.field,**Q.get('field',{})}); M.extra('park')
stage.engine('cycles',int(opt.get('spp',Q.get('spp',16))),100,(W,H),Q.get('exp',-.45),7100,quality=95); S.cycles.adaptive_threshold=.04; S.cycles.max_bounces=4; S.cycles.diffuse_bounces=2
if 'threads' in opt: S.render.threads_mode='FIXED'; S.render.threads=int(opt['threads'])
if 'golden' in Q: stage.golden(**Q['golden'])
plate=OUT_+'/plate_%s.exr'%Q.get('plate',CN); os.makedirs(OUT_,exist_ok=True)
print('BENCH setup',round(time.time()-T0,1),'frames',N,flush=True)
if full:
    for o in people: o.hide_render=True
    B.hide_render=True; S.cycles.samples=int(opt.get('spp',160)); S.cycles.adaptive_threshold=.02; S.render.image_settings.file_format='OPEN_EXR'; S.render.image_settings.color_depth='16'; S.render.filepath=plate; t0=time.time(); bpy.ops.render.render(write_still=True); print('BENCH plate',round(time.time()-t0,1),flush=True); sys.exit()
# ── 人物層：地面換成簡單的顏色（只負責反光和接影子）──
G=bpy.data.objects['Ground']; XR=-.645; ctr=V((XR+.457,.10,0))
for n in ('Blades','Grit'):
    o=bpy.data.objects.get(n)
    if o: bpy.data.objects.remove(o,do_unlink=True)
def flat(name,col): m=Mat(name,.95,col,spec=.1); return m.m
m=Mat('flatG',.95,(.1,.1,.1),spec=.1); g=m.n('NewGeometry').outputs['Position']; ds=m.n('VectorMath',operation='DISTANCE'); m.l(g,ds.inputs[0]); ds.inputs[1].default_value=(ctr.x,ctr.y,0); m.l(m.mix(m.math('LESS_THAN',ds.outputs['Value'],2.74),(.045,.085,.018),(.16,.066,.034)),m.b.inputs['Base Color']); G.data.materials.clear(); G.data.materials.append(m.m)
G.is_shadow_catcher=True
R_=bpy.data.objects['Rubber']; R_.is_shadow_catcher=True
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
L=bpy.data.objects['Sun']; sd=L.matrix_world.to_quaternion()@V((0,0,-1)); sd.normalize()
from bpy_extras.object_utils import world_to_camera_view as w2c
bones=['head','neck01','upperarm01.L','upperarm01.R','lowerarm01.L','lowerarm01.R','wrist.L','wrist.R','finger3-1.L','finger3-1.R','upperleg01.L','upperleg01.R','lowerleg01.L','lowerleg01.R','foot.L','foot.R','toe2-1.L','toe2-1.R','spine02','spine05']
def border(t):
    pts=[]; P.go(t); J=[P.bone(b) for b in bones]; J.append(P.bone('head',True)+V((0,0,.12)))
    bt=V(M.path(t)[0]); P.go(t); J.append(bt)
    for a in J:
        rr=.30 if a is not bt else .12
        for dx in (-rr,rr):
            for dy in (-rr,rr):
                for dz in (-rr,rr): pts.append(a+V((dx,dy,dz)))
        k=(a.z-.10)/-sd.z; h=a+sd*k
        if a is not bt or t<M.ev['release']+.05: pts+=[h+V((dx,dy,0)) for dx in (-.22,.22) for dy in (-.22,.22)]
    U=[w2c(S,c,a) for a in pts]; U=[u for u in U if u.z>0]; x0,x1=min(u.x for u in U),max(u.x for u in U); y0,y1=min(u.y for u in U),max(u.y for u in U); return max(0,x0),min(1,x1),max(0,y0),min(1,y1)
def frame(i,fn):
    x=i/FPSO; tt=tmf(x); sp=abs(tmf(x+1/60)-tmf(x-1/60))*30; mb=sp>.20; S.render.use_motion_blur=mb; S.render.motion_blur_shutter=max(.001,min(1.0,.8*sp*scene.FPS/(4*FPSO)))
    b=border(tt); S.render.border_min_x,S.render.border_max_x,S.render.border_min_y,S.render.border_max_y=b; P.go(tt); S.render.filepath=fn+'.tmp.jpg'; bpy.ops.render.render(write_still=True); os.replace(fn+'.tmp.jpg',fn); return tt,(b[1]-b[0])*(b[3]-b[2])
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
