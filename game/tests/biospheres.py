"""Offline geometry, palette, catalogue and LOD checks."""
from collections import Counter
import json
from pathlib import Path
import struct
import numpy as np
from PIL import Image

root=Path(__file__).resolve().parents[1]
worlds=json.loads((root/'data/planet_biospheres.json').read_text())
assert len(worlds)==34 and not any(k.endswith('_giant') for k in worlds)
seen={}
stats=[]
collisions=[]
for key,doc in worlds.items():
    folder=root/'assets/planets'/key
    assert doc==json.loads((folder/'manifest.json').read_text())
    sheet=Image.open(root/doc['atlas'])
    assert sheet.size==(2048,1024)
    assert Image.open(root/doc['albedo']).size==(256,256)
    for channel in ('normal','roughness'):
        assert Image.open(root/doc[channel]).size==(256,256)
    count=Counter()
    for slot,a in enumerate(doc['assets']):
        ident=a['id']
        count[a['category']]+=1
        assert ident.startswith(key+'_') and 1<=a['rationale'].count('.')<=3,ident
        assert a['spawn']['bands'] and a['scale_range'][0]<a['scale_range'][1]
        spawn=a['spawn']
        assert spawn['biomes'] and spawn['cluster']>=1 and spawn['spacing']>0
        if 'shelf' in spawn['biomes']:
            assert doc['rules']['aquatic'] and spawn['depth'][1]<=4 and spawn['exposure']<1
        if 'snow' in spawn['biomes'] and key not in ('glacial','frozen'):
            assert a['category']!='flora' and spawn['biomes']==['snow']
        icon=Image.open(root/a['sprite'])
        assert icon.size==(128,128) and icon.getchannel('A').getextrema()==(0,255),ident
        x,y=128*(slot%16),128*(slot//16)
        assert sheet.crop((x,y,x+128,y+128)).getbbox(),ident
        data=(root/a['model']).read_bytes()
        magic,version,length,jlen,tag=struct.unpack_from('<4s4I',data)
        assert (magic,version,length,tag)==(b'glTF',2,len(data),0x4e4f534a)
        meta=json.loads(data[20:20+jlen])
        assert len(meta['meshes'])==3
        def read(index):
            attr=meta['accessors'][index]
            view=meta['bufferViews'][attr['bufferView']]
            dtype={5126:'<f4',5123:'<u2',5121:'u1'}[attr['componentType']]
            return np.frombuffer(data,dtype,view['byteLength']//np.dtype(dtype).itemsize,
                                 28+jlen+view['byteOffset']).reshape(attr['count'],-1)
        tris=[]
        for lod,mesh in enumerate(meta['meshes']):
            assert mesh['name']==ident+'-'+str(lod)
            prim=mesh['primitives'][0]
            idx=read(prim['indices']).reshape(-1,3)
            attrs={name:read(j) for name,j in prim['attributes'].items()}
            p=attrs['POSITION']
            assert idx.max()<len(p) and len(idx)>0 and p[:,1].min()==0,ident
            assert all(len(value)==len(p) and np.isfinite(value).all() for value in attrs.values())
            assert np.allclose(np.linalg.norm(attrs['NORMAL'],axis=1),1,atol=.0001),ident
            if lod!=2:
                assert np.isclose(p[:,1].max(),a['height'])
                tris.append(len(idx))
            if lod==0:
                shape=((p-p.min(axis=0))/np.maximum(np.ptp(p,axis=0),.00001)*10000).round().astype('<i2')
                signature=hash(shape.tobytes())
                if signature in seen:collisions.append((ident,seen[signature]))
                seen[signature]=ident
        stats.append(tris)
    assert all(count[k]>=30 for k in ('flora','rocks','formations'))
    print(key,*[count[k] for k in ('flora','rocks','formations')])
print('Models',len(stats),'mean / max triangles at high and medium',np.mean(stats,0),np.max(stats,0))
print('Normalized position duplicates',len(collisions),collisions[:15])
assert not collisions
