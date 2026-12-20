"""Offline metre-scale mesh and impostor exporter."""
import json
import struct
from math import sin, cos, tau, sqrt
from random import Random

import numpy as np
from PIL import Image, ImageDraw

def plus(a,b):
    return tuple(x+y for x,y in zip(a,b))

def ray(a,r,h=0):
    return cos(a)*r,h,sin(a)*r

def mix(a,b,x):
    return tuple(i+(j-i)*x for i,j in zip(a,b))

def shade(c,v):
    return tuple(min(1.,x*v) for x in c)

def color(hexcode):
    return tuple((x/255)**1.85 for x in bytes.fromhex(hexcode))

class Mesh:
    def __init__(self,seed,lod):
        self.v,self.f,self.c,self.uv,self.t=[],[],[],[],[]
        self.random=Random(seed)
        self.r=self.random.uniform
        self.low=lod
        self.seams=[]

    def rings(self,rows,colors,tissue=0,caps=True,closed=False):
        n=len(rows[0])
        base=len(self.v)
        for k,row in enumerate(rows):
            self.v.extend(row)
            self.c.extend([colors[k]]*n)
            self.uv.extend((i/n,k/(len(rows)-1)) for i in range(n))
            self.t.extend([tissue]*n)
            self.seams.append((base+k*n,len(self.v)))
            if k or closed:
                for i in range(n):
                    a=base+((k-1)%len(rows))*n
                    b=base+k*n
                    j=(i+1)%n
                    self.f.extend([(a+i,b+i,a+j),(a+j,b+i,b+j)])
        if caps and not closed:
            top=base+n*(len(rows)-1)
            for i in range(1,n-1):
                self.f.extend([(base,base+i,base+i+1),(top,top+i+1,top+i)])

    def loft(self,p,w,h,c,profile,n=9,rough=.0,flat=1,lean=0,phase=0,tissue=0,flute=0):
        n=max(4,n//2) if self.low else n
        angles=[phase+tau*i/n for i in range(n)]
        offsets=[1+rough*(.6*cos(a*3+phase)+.4*sin(5*a-phase)) for a in angles]
        rows=[]
        for k,(y,r,tone) in enumerate(profile):
            row=[]
            for a,j in zip(angles,offsets):
                d=w*r*j*(1+rough*.25*sin(3*k+a*2)+flute*cos(4*a+2*y))
                row.append(plus(p,(lean*y+d*cos(a),h*(y+.075*rough*sin(a*2+k)),d*flat*sin(a))))
            rows.append(row)
        self.rings(rows,[shade(c,t) for y,r,t in profile],tissue)

    def bud(self,p,w,h,c,**kw):
        prof=[(0,.35,.55),(.41,1,.94),(.86,.64,1.18),(1,.12,1.3)]
        if self.low:prof.pop(2)
        self.loft(p,w,h,c,prof,**kw)

    def stem(self,a,b,w,end,c,n=6,tissue=0):
        x,y,z=(j-i for i,j in zip(a,b))
        length=sqrt(x*x+y*y+z*z)
        if length<1e-6:return
        x,y,z=x/length,y/length,z/length
        d=sqrt(x*x+z*z)
        u,v=(z/d,-x/d) if d>.0001 else (1,0)
        rows=[]
        if self.low:n=max(3,n//2)
        for p,r in [(a,w),(b,end)]:
            row=[]
            for i in range(n):
                s,t=cos(tau*i/n)*r,sin(tau*i/n)*r
                row.append(plus(p,(u*s-v*y*t,(v*x-u*z)*t,v*s+u*y*t)))
            rows.append(row)
        self.rings(rows,[shade(c,.74),shade(c,1.1)],tissue)

    def blade(self,p,a,l,h,w,c,habit,bow=.14):
        rows=[]
        steps=2 if self.low else 5
        for k in range(steps+1):
            t=k/steps
            arc=sin(t*3.14159)
            shape=[arc**.66,arc**.42*(.25+t),1-t*.81,arc**.5*(1+.31*cos(19*t)),.1+t**1.5,.51+.43*arc][habit%6]
            width=w*max(.025,shape)
            center=plus(p,ray(a,t*l,h*t+bow*arc))
            depth=width*(.32 if habit%6==5 else .14)
            rows.append([plus(center,ray(a+tau/4,width)),plus(center,(0,depth,0)),
                         plus(center,ray(a-tau/4,width)),plus(center,(0,-depth,0))])
        self.rings(rows,[shade(c,.57+.74*i/steps) for i in range(steps+1)],255)

    def finish(self,height):
        pos=np.asarray(self.v,dtype='f')
        pos[:,1]-=pos[:,1].min()
        for axis in (0,2):
            bounds=pos[:,axis]
            mid=(bounds.min()+bounds.max())*.5
            if abs(mid)>.28*(bounds.max()-bounds.min()):pos[:,axis]-=mid
        pos*=height/pos[:,1].max()
        faces=np.asarray(self.f,dtype='u2')
        a,b,c=pos[faces].transpose(1,0,2)
        cross=np.cross(b-a,c-a)
        normal=np.zeros_like(pos)
        for i in range(3):np.add.at(normal,faces[:,i],cross)
        lengths=np.linalg.norm(normal,axis=1)
        normal[lengths==0,1]=1
        normal/=np.maximum(1e-24,np.linalg.norm(normal,axis=1))[:,None]
        rgba=np.full((len(pos),4),255,dtype='u1')
        ao=.74+.26*np.sqrt(pos[:,1]/height)
        ao*=.89+.11*normal[:,1]
        rgba[:,:3]=np.clip(np.array(self.c)*ao[:,None]*284,0,255)
        uv=np.array(self.uv,dtype='f')
        seam=np.array([a for a,b in self.seams])
        copy=np.arange(len(pos))
        copy[seam]=np.arange(len(seam))+len(pos)
        assert len(pos)+len(seam)<65536
        cross=uv[faces,0].max(axis=1)-uv[faces,0].min(axis=1)>.5
        faces[cross]=copy[faces[cross]]
        take=np.r_[np.arange(len(pos)),seam]
        uv=uv[take]
        uv[len(pos):,0]=1
        return pos[take],normal[take],rgba[take],uv,np.array(self.t,dtype='u1')[take],faces

def sprite(mesh):
    p,n,c,uv,t,f=mesh
    x=p[:,0]*.91-p[:,2]*.4146
    z=p[:,2]*.91+p[:,0]*.4146
    w,h=2*abs(x).max()/.93,p[:,1].max()/.94
    xy=np.stack((.5+x/w,1-p[:,1]/h),1)
    view=np.rint(xy[f]*255).astype(int).reshape(-1,6).tolist()
    order=np.argsort(z[f].mean(axis=1))
    lighting=np.clip(.76+n@[-.19,.28,.14],.45,1.12)
    colors=np.clip((c[:,:3]*lighting[:,None])[f].mean(axis=1),0,255).astype('u1').tolist()
    canvas=Image.new('RGBA',(256,256))
    draw=ImageDraw.Draw(canvas)
    for i in order:draw.polygon(view[i],tuple(colors[i]))
    return canvas.resize((128,128),Image.Resampling.LANCZOS),[round(float(w),6),round(float(h),6)]

def billboard():
    p=np.array([[-.5,0,0],[.5,0,0],[.5,1,0],[-.5,1,0]],'f')
    uv=p[:,:2].copy()
    uv[:,0]+=.5
    return (p,np.tile(np.array([0,0,1],'f'),(4,1)),np.full((4,4),255,'u1'),uv,
            np.zeros(4,'u1'),np.array([[0,1,2],[0,2,3]],'u2'))

def export(path,meshes):
    doc=dict(asset=dict(version='2.0',generator='Ceti Survey'),scene=0,scenes=[],nodes=[],
             meshes=[],bufferViews=[],accessors=[],materials=[dict(doubleSided=True,
             pbrMetallicRoughness=dict(metallicFactor=0,roughnessFactor=.84))])
    data=bytearray()
    def stream(arr,kind,**extra):
        raw=arr.tobytes()
        slot=len(doc['bufferViews'])
        doc['bufferViews'].append(dict(buffer=0,byteOffset=len(data),byteLength=len(raw),
                                      target=34963 if arr.dtype=='u2' else 34962))
        data.extend(raw)
        data.extend(bytes(-len(data)%4))
        doc['accessors'].append(dict(bufferView=slot,type=kind,count=len(arr),
            componentType={'f':5126,'H':5123,'B':5121}[arr.dtype.char],**extra))
        return slot
    for i,(p,n,c,uv,t,f) in enumerate([*meshes,billboard()]):
        attrs=dict(POSITION=stream(p,'VEC3',min=p.min(axis=0).tolist(),max=p.max(axis=0).tolist()),
                   NORMAL=stream(n,'VEC3'),COLOR_0=stream(c,'VEC4',normalized=True),
                   TEXCOORD_0=stream(uv,'VEC2'),_TISSUE=stream(t.astype('f')/255,'SCALAR'))
        name=path.stem+'-'+str(i)
        doc['meshes'].append(dict(name=name,primitives=[dict(attributes=attrs,indices=stream(f.ravel(),'SCALAR'),material=0)]))
        doc['nodes'].append(dict(mesh=i,name=name))
        doc['scenes'].append(dict(nodes=[i],name=name))
    doc['buffers']=[dict(byteLength=len(data))]
    js=json.dumps(doc,separators=(',',':')).encode()
    js+=b' '*(-len(js)%4)
    path.write_bytes(struct.pack('<4s4I',b'glTF',2,28+len(js)+len(data),len(js),0x4e4f534a)+js+
                     struct.pack('<II',len(data),0x004e4942)+data)
