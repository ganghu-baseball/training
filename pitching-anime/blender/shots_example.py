
def upq(d,up):
    z=-d.normalized(); x=V(up).cross(z).normalized(); y=z.cross(x); return __import__('mathutils').Matrix((x,y,z)).transposed().to_quaternion()
def shots():
    at=lambda t,b:(P.go(t),P.bone(b).copy())[1]
    L=at(1.1,'spine02'); N=at(1.41,'neck01')+V((.12,0,.04)); P0=P.hd(1.466).copy(); C=at(1.33,'spine02')
    def tele(p,l,k): p,l=V(p),V(l); return tuple(l+(p-l)*k)
    side=dict(plate='side',pos=(L.x+.50,-14.5,2.0),look=(L.x+.30,L.y,1.01),lens=122,f=2.2,focus=L,scale=1.0)
    return dict(
      side={**side,'tm':[(0,0.0)]},
      s1={**side,'dust':1,'tm':[(0,0.0),(1.1,0.0),(1.1001,0.0),(3.85,2.7499),(4.6,2.75)]},
      s2={**side,'dust':1,'tm':[(0,.28),(1.7,.66),(3.8,1.06),(5.6,1.352),(6.5,1.352),(8.9,1.435),(10.9,1.466),(11.4,1.466),(12.4,1.70),(14.0,2.25)]},
      top=dict(pos=(C.x+.10,C.y-.10,8.2),look=(C.x+.10,C.y-.101,.9),up=(0,1,0),lens=84,f=8,focus=(C.x,C.y,1.3),scale=1.0,stands=False,tm=[(0,1.10),(3.2,1.345),(6.6,1.345)]),
      diag=dict(pos=tele((3.0,-2.9,1.75),N,1.5),look=N+V((-.14,0,.0)),lens=106,f=2.8,focus=at(1.41,'head'),scale=1.0,tm=[(0,1.345),(4.4,1.4405),(4.9,1.4405),(6.9,1.466),(7.4,1.469)]),
      hand=dict(pos=(1.25,-1.55,2.05),look=P0+V((-.02,0,-.05)),lens=60,f=4.5,focus=P0,scale=1.0,tm=[(0,1.448),(2.4,1.466),(3.8,1.480)]),
    )
