# 第二集的鏡頭。相機全部固定；tm＝[(片中秒, 動作秒)]
def upq(d,up):
    z=-d.normalized(); x=V(up).cross(z).normalized(); y=z.cross(x); return __import__('mathutils').Matrix((x,y,z)).transposed().to_quaternion()
MOTION=dict(mc='massage',bc='band',kc='knee',jog='jog',massage='massage',knee='knee',band='band',plane='plane',chest='chest',bandB='band',roll='roll')
def F_(c,th): return lambda R,t: {**kit.fingers(R,'R',c['R'],th['R']),**kit.fingers(R,'L',c['L'],th['L'])}
def grip(R,S_,deg=(30,48,38),tg=(.30,.62,-.72)):          # 大拇指繞過把手扣在手指外面：tg＝往指尖、往掌心、往食指側
    H=R.H; w=H['wrist.'+S_]; hd=(H['finger3-1.'+S_]-w).normalized(); kn=(H['finger2-1.'+S_]-H['finger5-1.'+S_]).normalized(); pal=hd.cross(kn).normalized(); pal*=1 if pal.dot(H['finger1-2.'+S_]-w)>0 else -1
    td=(H['finger1-3.'+S_]-H['finger1-1.'+S_]).normalized(); g=(hd*tg[0]+pal*tg[1]+kn*tg[2]).normalized(); n=td.cross(g).normalized(); print('thumb',round(math.degrees(td.angle(g)))) if not hasattr(grip,'p') else None; grip.p=1
    return {'finger1-%d.%s'%(i+1,S_):Quaternion(n,math.radians(d)) for i,d in enumerate(deg)}
def GR(c,deg=(30,48,38)):
    f=F_(c,dict(R=(0,0),L=(0,0))); return lambda R,t: {**f(R,t),**grip(R,'R',deg)}
RLX=[(17,27,15),(20,31,18),(25,35,20),(28,37,21)]; FISTC=[(68,92,56),(70,94,58),(72,94,58),(74,92,56)]; SOFT=[(30,48,26)]*4; HOLD=[(26,34,20),(28,36,22),(30,38,22),(30,38,22)]
FINGERS=dict(band=GR(dict(R=FISTC,L=RLX)),jog=F_(dict(R=SOFT,L=SOFT),dict(R=(8,14),L=(8,14))),massage=F_(dict(R=RLX,L=HOLD),dict(R=(0,0),L=(6,8))),knee=F_(dict(R=RLX,L=RLX),dict(R=(0,0),L=(0,0))),plane=F_(dict(R=[(4,8,5)]*4,L=[(4,8,5)]*4),dict(R=(0,0),L=(0,0))),chest=F_(dict(R=[(6,10,6)]*4,L=[(6,10,6)]*4),dict(R=(0,0),L=(0,0))))
OUTF=dict(home=(9,-62),face=(0,1))
def warm(look,w,T,step,y=-11.0,h=1.30,f=2.8,**k):          # w＝畫面寬幾公尺；站在外野草地上，背景是外野全壘打牆
    n=int(round(T/step)); return dict(pos=(look[0],y,h),look=look,lens=36*abs(y)/w,f=f,focus=(0,0,1.1),scale=1.0,tm=[(0,0.),(n/30,T)],**OUTF,**k)
LIVE=[]
def solid(name,V_,F,mat,smooth=True): o=mesh(name,V_,F,smooth); o.data.materials.append(mat); return o
def rod(name,r,mat,n=20,caps=True):          # 長 1 公尺、沿 z 的圓柱，之後用縮放和旋轉擺到兩點之間
    P=[(r*math.cos(2*math.pi*i/n),r*math.sin(2*math.pi*i/n),z) for z in (0,1) for i in range(n)]; return solid(name,P,[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)]+([tuple(range(n-1,-1,-1)),tuple(range(n,2*n))] if caps else []),mat)
def put(o,a,b,f=None):
    d=b-a; o.location=a; o.rotation_mode='QUATERNION'; q=V((0,0,1)).rotation_difference(d); o.rotation_quaternion=q if o.rotation_quaternion.dot(q)>=0 else -q; o.scale=(1,1,d.length)
    if f is not None: [o.keyframe_insert(k,frame=f) for k in ('location','rotation_quaternion','scale')]
def palm(S,al=.085,ou=.030):          # 手掌裡的位置（al＝往手指方向、ou＝離掌心多遠）、虎口到小指的方向
    b=P.rig.pose.bones['wrist.'+S]; H=P.R.H; w=H['wrist.'+S]; hd=(H['finger3-1.'+S]-w).normalized(); kn=(H['finger2-1.'+S]-H['finger5-1.'+S]).normalized(); pal=hd.cross(kn).normalized(); pal*=1 if pal.dot(H['finger1-2.'+S]-w)>0 else -1
    M_=P.rig.matrix_world@b.matrix@b.bone.matrix_local.inverted(); return M_@(w+hd*al+pal*ou),(M_.to_3x3()@kn).normalized(),M_
def bake(fn,dt=1/60):
    for k in range(int(round(P.T/dt))+1): t=min(k*dt,P.T); P.go(t); bpy.context.view_layer.update(); fn(t,scene.fr(t))
def live_ball(ns):
    bm=__import__('bmesh').new(); __import__('bmesh').ops.create_uvsphere(bm,u_segments=40,v_segments=24,radius=.034); me=bpy.data.meshes.new('mball'); bm.to_mesh(me); bm.free(); [setattr(p,'use_smooth',True) for p in me.polygons]; o=link(bpy.data.objects.new('mball',me)); me.materials.append(Mat('mball',.55,(.80,.20,.03),spec=.35).m); LIVE.append(o)
    def f(t,fr_): p,ax,M_=palm('L',.108,.050); o.location=p; o.keyframe_insert('location',frame=fr_)
    bake(f)
ANC=V((.98,-.20,1.13))
def fixed_pole(ns):
    m=Mat('pole',.45,(.045,.05,.055),spec=.5).m; o=rod('pole',.028,m,32); put(o,V((ANC.x,ANC.y,0)),V((ANC.x,ANC.y,1.72))); q=rod('pbase',.19,m,48); put(q,V((ANC.x,ANC.y,0)),V((ANC.x,ANC.y,.022))); r=rod('pring',.036,Mat('pr',.6,(.55,.10,.02),spec=.3).m,32); put(r,V((ANC.x,ANC.y,ANC.z-.03)),V((ANC.x,ANC.y,ANC.z+.03)))
def live_band(ns):
    bl=Mat('grip',.7,(.02,.022,.026),spec=.3).m; rd=Mat('tube',.42,(.55,.045,.03),spec=.45).m; O=[rod('grip',.0135,bl)]+[rod('strap%d'%i,.0032,bl,10) for i in (0,1)]+[rod('tube',.0062,rd,14)]; LIVE.extend(O)
    def f(t,fr_):
        p,ax,_=palm('R',.079,.028); a,b=p-ax*.062,p+ax*.062; d=(ANC-p).normalized(); j=p+d*.10; put(O[0],a,b,fr_); put(O[1],a*.97+b*.03,j,fr_); put(O[2],b*.97+a*.03,j,fr_); put(O[3],j,ANC-d*.03,fr_)
    bake(f)
# ── 投球練習的道具：目標框、橫桿、膠帶 ──
XR=-.645; gz=lambda x,y:max(0,min(.254,.254-max(0,x-XR-.16)/12)) if math.hypot(x-XR-.457,y-.10)<1.49 else 0
def ballat(x):          # 球飛到 x 公尺的時候在哪裡
    a=M.ev['release']; b=a+1
    for _ in range(40): m=(a+b)/2; a,b=(m,b) if V(M.path(m)[0]).x<x else (a,m)
    return V(M.path(a)[0])
TG={}
def frame_(ns,x,s_=.30,off=(0,0)):          # 立在地上的目標框，球從中間穿過
    c=ballat(x)+V((0,*off)); TG['target']=c; m=Mat('tf',.42,(.85,.26,.03),spec=.5).m; g=Mat('tp',.5,(.06,.065,.07),spec=.4).m; Y=lambda a,b:V((c.x,c.y+a,c.z+b))
    for a,b in ((Y(-s_,-s_),Y(s_,-s_)),(Y(s_,-s_),Y(s_,s_)),(Y(s_,s_),Y(-s_,s_)),(Y(-s_,s_),Y(-s_,-s_))): put(rod('tf',.019,m),a,b)
    for e in (-1,1): put(rod('tl',.014,g),V((c.x,c.y+e*s_,0)),Y(e*s_,-s_)); put(rod('tb',.016,g),V((c.x-.28,c.y+e*s_,.016)),V((c.x+.28,c.y+e*s_,.016)))
def bar_(ns,x):
    c=ballat(x); TG['target']=V((c.x,c.y,c.z-.17)); m=Mat('tf',.42,(.85,.26,.03),spec=.5).m; g=Mat('tp',.5,(.06,.065,.07),spec=.4).m; z=c.z-.17; put(rod('bar',.021,m),V((x,c.y-.75,z)),V((x,c.y+.75,z)))
    for e in (-1,1): put(rod('tl',.019,g),V((x,c.y+e*.72,0)),V((x,c.y+e*.72,z+.05))); put(rod('tb',.02,g),V((x-.30,c.y+e*.72,.02)),V((x+.30,c.y+e*.72,.02)))
def tape_(ns,y=-.10,w=.05):
    n=60; X=[-.42+1.75*i/n for i in range(n+1)]; z=lambda x,y:gz(x,y)+.006; solid('tape',[(x,y+e*w/2,z(x,y)) for x in X for e in (-1,1)],[(2*i,2*i+2,2*i+3,2*i+1) for i in range(n)],Mat('tape',.6,(.78,.78,.76),spec=.3).m,False); TG['tape']=V((.35,y,gz(.35,y)))
def shots():
    R=(-1.02,0,.98)
    C_=dict(f=8,focus=(0,0,1.2),scale=1.0,tm=[(0,0.),(1,1.)],**OUTF)
    return dict(mc=dict(pos=(-.9,-6,1.5),look=(-.02,0,1.30),lens=36*6/.95,live=live_ball,**C_), bc=dict(pos=(-.9,-6,1.5),look=(-.25,0,1.13),lens=36*6/.95,live=live_band,fixed=fixed_pole,**C_), kc=dict(pos=(3.0,-6,1.5),look=(.22,0,1.12),lens=36*6.6/1.1,**C_),
      cardS=dict(pos=(-1.30,-14.5,1.95),look=(-1.30,.035,1.12),lens=36*14.5/5.4,f=2.2,focus=(-.3,.035,1.1),scale=1.0,dust=1,tm=[(0,0.),(165/30,2.75)]),
      cardF=dict(pos=(7.6,-8.4,1.75),look=(-1.05,-.95,1.14),lens=36*12/5.1,f=2.6,focus=(-.2,0,1.2),scale=1.0,dust=1,tm=[(0,0.),(165/30,2.75)]),
      **{'b34'+k:dict(pos=(-5.6,-2.5,1.85),look=(3.2,.55,.80),lens=46,f=4,focus=(.2,0,1.2),scale=1.0,fixed=lambda ns:frame_(ns,6.0),tm=[(0,0.),(2.75,2.75)],target=V((M.home[0]-.43,M.home[1]-.05+y,.72+z))) for k,y,z in (('',0,0),('b',1.35,1.15),('c',-1.35,-.66))},
      behind=dict(pos=(-7.4,-.55,2.25),look=(9,.05,.98),lens=58,f=5.6,focus=(1.0,0,1.2),scale=1.0,fixed=lambda ns:frame_(ns,18.1,.28),tm=[(0,0.),(2.75,2.75)]),
      wide=dict(pos=(15.5,-17.5,2.4),look=(1.0,1.5,3.55),lens=46,f=5.6,focus=(0,0,1.2),scale=1.0,tm=[(0,0.),(2.75,2.75)]),
      face=dict(pos=(4.6,-4.9,1.72),look=(-.78,-.62,1.50),lens=36*7.0/2.75,f=2.8,focus=(-.5,0,1.65),scale=1.0,tm=[(0,0.),(1.0,.08),(1+61/30,.08+61/60)]),
      feet=dict(pos=(3.1,-4.0,1.25),look=(.55,.0,.26),lens=36*4.9/2.3,f=5.6,focus=(.8,-.1,.2),scale=1.0,dust=1,fixed=tape_,tm=[(0,.95),(2.4,1.30),(3.6,1.40),(4.2,1.46)]),
      bar=dict(pos=(1.55,-15,2.0),look=(1.55,.0,1.30),lens=36*15/7.0,f=4,focus=(0,0,1.2),scale=1.0,fixed=lambda ns:bar_(ns,3.9),tm=[(0,0.),(2.75,2.75)]),
      jog=dict(warm(R,4.45,2.16,1/30),tm=[(0,.72),(21/30,.72*(1+21/22))]), massage=dict(warm((-.72,0,1.22),2.7,3.6,1/30,live=live_ball),tm=[(0,1.8),(53/30,1.8+53/30)]), knee=warm(R,4.45,6.6,1/30), band=warm((-.80,0,.98),4.45,2.4,1/30,live=live_band,fixed=fixed_pole,reach=lambda t:[(ANC,.1)],tm0=1), plane=warm((0,0,.95),4.3,7.5,1/30), chest=dict(warm(R,4.45,3.2,1/30),tm=[(0,1.6),(95/30,1.6+95/30)]),
      roll=dict(warm((-1.30,0,1.0),5.5,2.15,1/30),tm=[(0,.75),(129/30,2.9)]),
      bandB=dict(pos=(2.3,7.6,1.55),look=(1.08,0,1.17),lens=36*7.7/3.3,f=2.8,focus=(0,0,1.2),scale=1.0,tm=[(0,0.),(2.4,2.4)],home=(9,-62),face=(0,1),live=live_band,fixed=fixed_pole,reach=lambda t:[(ANC,.1)],tm0=1))
