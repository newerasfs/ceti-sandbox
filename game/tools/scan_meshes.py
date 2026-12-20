"""Bake the Poly Haven meshes into metre-independent, indexed LODs.
Position, colour, tissue flag, UV and index buffers go to the GLB writer.
No alpha planes are drawn. Each leaf in the high-poly crown supplies a
botanical attachment point for a new folded, curved blade.
"""
import json,numpy as np
from pathlib import Path
from PIL import Image
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
root=Path('assets/sources')
def read(name,mesh=0,part=0):
    doc=json.loads((root/(name+'.gltf')).read_text())
    raw=(root/(name+'.bin')).read_bytes()
    def data(i):
        item=doc['accessors'][i];view=doc['bufferViews'][item['bufferView']]
        n={'SCALAR':1,'VEC3':3,'VEC2':2}[item['type']]
        t={5123:'<u2',5125:'<u4',5126:'<f4'}[item['componentType']]
        return np.frombuffer(raw,t,item['count']*n,view.get('byteOffset',0)+item.get('byteOffset',0)).reshape(-1,n)
    prim=doc['meshes'][mesh]['primitives'][part]
    p,uv=[data(prim['attributes'][k]).copy() for k in ('POSITION','TEXCOORD_0')]
    tri=data(prim['indices']).reshape(-1,3)
    suffix=['_branch','_leaves',''][part] if name=='tree_small_02' else ''
    rgb=np.asarray(Image.open(root/(name+suffix+'_diff_1k.jpg')).convert('RGB'))
    x,y=np.floor((uv%1)*rgb.shape[0]).astype(int).T
    return p,uv,rgb[y,x]/255.,tri
def save(name,p,uv,col,tri,flag):
    valid=(tri[:,0]!=tri[:,1])&(tri[:,0]!=tri[:,2])&(tri[:,1]!=tri[:,2])
    tri=tri[valid]
    ids,t=np.unique(tri.ravel(),return_inverse=True)
    data=np.column_stack([p[ids],col[ids],uv[ids],np.full(len(ids),flag)])
    with open(root/(name+'.mesh'),'wb') as f:
        np.array([len(data),len(t)],'<u4').tofile(f)
        data.astype('<f4').tofile(f)
        t.astype('<u4').tofile(f)
    print(name,len(data),len(t)//3)
def reduce(name,p,uv,col,tri,flag,cell):
    if not cell:return save(name,p,uv,col,tri,flag)
    x,y,z=np.round((p-p.min(axis=0))/cell).astype('int64').T
    keys=(x<<36)+(y<<18)+z
    _,inv,counts=np.unique(keys,return_inverse=True,return_counts=True)
    def mean(a):return np.array([np.bincount(inv,weights=c)/counts for c in a.T]).T
    save(name,mean(p),mean(uv),mean(col),inv[tri],flag)
for name in ['rock_07','moon_rock_01','grass_medium_01','nettle_plant']:
    p,uv,col,tri=read(name)
    stone='rock' in name
    if stone:
        p=(p-(p.min(axis=0)+p.max(axis=0))*.5)*2/np.ptp(p,axis=0).max()
        p[:,1]-=p[:,1].min()*.31
        col=np.clip(col/col.mean(axis=0)*.79,.17,1)
    else:
        p/=p[:,1].max()
        # Real blade and stem geometry, remove overly dark texture borders.
        col=np.maximum(col,[.16,.22,.059])
        p[:,1]-=.028
        p[:,1]+=.019*np.cos(14*p[:,0]+p[:,2]*7)*np.maximum(0,p[:,1])
    for lod,cell in enumerate([.056,.174,.26] if stone else [0,.061,.16]):
        reduce(name+str(lod),p,uv,col,tri,int(not stone),cell)
for part in [0,2]:
    p,uv,col,tri=read('tree_small_02',part=part)
    p/=4.53264
    col=np.maximum(col,[.15,.095,.047])
    for lod,cell in enumerate([.0045,.014,.038]):
        reduce(('limbs' if part==0 else 'stem')+str(lod),p,uv,col,tri,0,cell)
p,uv,col,tri=read('tree_small_02',part=1)
p/=4.53264
a,b,c=tri.T
adj=coo_matrix((np.ones(len(tri)*2,dtype=np.int8),(np.r_[a,b],np.r_[b,c])),shape=(len(p),len(p)))
n,groups=connected_components(adj,directed=False)
counts=np.bincount(groups)
def centers(v):return np.stack([np.bincount(groups,weights=x)/counts for x in v.T],axis=1)
keep=counts>=3
tips=np.c_[centers(p),centers(col)][keep]
np.random.default_rng(413).shuffle(tips)
tips[:10000].astype('<f4').tofile(root/'buds.mesh')
print('Buds',len(tips))
