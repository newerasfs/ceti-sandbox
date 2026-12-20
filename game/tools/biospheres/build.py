from ecology import profiles, textures, habitat, shelves, photophores, snow_rocks, snow_forms
"""Rebuild one world or the full set from the game directory."""
import sys
from pathlib import Path
from catalog import worlds, flora, rocks, formations, lithology, cloud_causes, cloud_forms, cloud_rocks
from shapes import *

root=Path(__file__).resolve().parents[2]
categories=[('flora',flora,plant),('rocks',rocks,rock),('formations',formations,terrain)]

def mineral_colors(palette,name):
    shades={'basalt':'433d42','pyrite':'e9be68','feldspar':'f9b594','gypsum':'e3cebb',
        'sulfur':'f8dd39','chalcopyrite':'d4a135','malachite':'2cbf90','aragonite':'cce6df',
        'quartz':'d4cfdb','halite':'ffe8df','hematite':'9f4630','magnetite':'343746',
        'olivine':'a3ac51','copper':'d67543','ice':'cce6f9','glass':'434053','obsidian':'302235',
        'iron':'594644','nickel':'a59881','calcite':'e2ce9c','plagioclase':'c2c0c6','frost':'dcebf5'}
    if name not in shades:return palette
    hue=color(shades[name])
    return palette[:4]+[mix(palette[4],hue,.43),mix(palette[5],hue,.65)]

def build(w):
    key,name,g,atm,temp,fluid,pal,env,curve,science=worlds[w]
    palette=list(map(color,pal.split()))
    base=Path('assets/planets')/key
    (root/base/'textures').mkdir(exist_ok=True,parents=True)
    sheet=Image.new('RGBA',(2048,1024))
    atlas=base/'textures'/'impostors.png'
    rules=dict(cover=curve[:3],stone=curve[3],relief=curve[4],patch=curve[5])
    profile=dict(referenceGravity=g,bar=atm,kelvin=temp,solvent=fluid,environment=env,context=science)
    cloud=env=='cloud'
    canopy=[2,25,26,27,23,24,2,26,27,25][traits[w][0]]
    rules.update(dominant=flora[canopy][0],landmark=formations[2+w*7%28][0] if not cloud else cloud_forms[2+w*7%28],
                 gravity=g,air=atm,mode=env)
    doc=dict(id=key,profile=profile,rules=rules,atlas=str(atlas),assets=[])
    shape,fabric,habit,count,dip,rough,trans=profiles[key]
    rules.update(growth=shape,fracture=fabric,dip=dip,roughness=rough,transmission=trans,aquatic=key in shelves)
    textures(root/base/'textures',profiles[key],w)
    for channel in ('normal','roughness'):doc[channel]=str(base/'textures'/(channel+'.png'))
    for category,table,model in categories:
        folder=base/category
        (root/folder).mkdir(exist_ok=True)
        for i,row in enumerate(table):
            label,height,biome,*rest=row
            organic=category=='flora'
            land=category=='formations'
            humidity=rest[0] if organic else (.24 if biome=='high' else .5)
            cause=rest[-1]
            context=science.split('. ')[0 if organic else 1].rstrip('.')+'.'
            near=[]
            if organic:
                support=min(1.34,max(.52,g**(-.34)))
                if env in ('hot','lava','vacuum','volcanic','cryo','ice','dry','thermal'):support*=.55
                if height>1:height*=support
                if i==18 and (env in ('thermal','rift','volcanic','lava')):near=['vent']
                if i in (4,23) and env in ('temperate','sea','coast','lake'):near=['water']
                if env in ('dry','vacuum','lava','hot','volcanic'):humidity*=.5
                if cloud:label='aerostat '+label
            elif not land:
                substance=lithology.get(key,lithology[env]).split()[i]
                if cloud:
                    height*=.09
                    label=cloud_rocks[i]
                    cause=['Collisions in turbulent gas collect condensate grains into loose aggregates.',
                           'Riming adds solid layers around windborne condensation nuclei.',
                           'Anisotropic freezing favours faceted crystals in supersaturated updrafts.'][i%3]
                if env in ('vacuum','lava','hot','volcanic','cryo','ice'):
                    if i==0:cause='Repeated fragmentation and local settling collect worn grains in low pockets.'
                    if i in (2,6,9,10,17,21,23,24):
                        cause='Crystallization along voids or old fractures concentrates a second phase against the host material.'
                label=substance+' '+label
            else:
                height*=min(1.29,max(.58,g**(-.24)))
                if cloud:
                    label=cloud_forms[i]
                    cause=cloud_causes[i]+'.'
                elif env in ('vacuum','lava','hot','volcanic','cryo','ice') and i in (3,15,16,17,19):
                    label=['nested scarps','fault divide','pressure folds','fault steps','collapsed conduit'][[3,15,16,17,19].index(i)]
                    cause='Fracture and local displacement along a brittle layer leave parallel ridges at different elevations.'
                elif i==16:label='dune train'
                elif i==6 and env in ('lava','hot','volcanic'):label='lava tube'
                elif i==6 and env in ('ice','cryo'):label='ice cave'
                elif i==5 and env in ('ice','cryo'):label='cryogeyser throat'
                elif i==5 and env=='thermal':label='geyser throat'
                elif i==4:label='slot canyon'
                elif i==10:label='hoodoo'
                elif i==8:label='collapse sinkhole'
                if i==5 and env in ('thermal','volcanic'):near=['vent']
            polar=not organic and env not in ('hot','lava','vacuum','volcanic','cryo','ice') and i in (snow_forms if land else snow_rocks)
            if polar:
                label=(snow_forms if land else snow_rocks)[i]
                cause='Deposition, ice creep and wind scour sculpt exposed frost at persistently cold sites.'
                context='Snow grains scatter visible light, while dense ice absorbs more red light along long paths.'
                substance='ice'
            colors=palette if not polar else palette[:4]+[color('7796ae'),color('e2f5ff')]
            if organic and i in (8,9) and key in photophores:
                context='A hypothetical luciferin reaction in damp gills could attract dispersers in low light.'
            height=round(height,4)
            layer=0 if height<.85 else 1 if height<4.4 else 2
            ident=f'{key}_{category}_{i+1:03}'
            path=folder/ident
            seed=5953*w+421*i+len(category)
            meshes=[]
            for lod in range(2):
                m=Mesh(seed,lod)
                model(m,i,w,mineral_colors(colors,substance) if not organic and not land else colors)
                if organic:adapt(m,i,w,palette)
                else:geology(m,i,w,colors,land)
                meshes.append(m.finish(height))
            export(root/path.with_suffix('.glb'),meshes)
            image,card=sprite(meshes[0])
            icon=Image.new('RGBA',(128,128))
            size=tuple(max(1,round(124*v/max(card))) for v in card)
            thumb=image.resize(size,Image.Resampling.LANCZOS)
            rgb=np.array(thumb)
            rgb[:,:,:3]=255*(rgb[:,:,:3]/255)**(1/2.2)
            icon.paste(Image.fromarray(rgb),((128-size[0])//2,(128-size[1])//2))
            icon.save(root/path.with_suffix('.png'),compress_level=2)
            slot=len(doc['assets'])
            sheet.paste(image,(128*(slot%16),128*(slot//16)))
            bands=[[0],[0,1],[0,1,2]][layer]
            if land:bands=[0] if height<1 else [0,1] if height<6 else [0,1,2]
            slope=22 if land else 34 if organic else 41
            density=1.0
            if organic:
                if i==canopy:density=5.8
                if i==28:density=.078
                if i==[3,1,5,17,19][w%5]:density=3.8
                if i in (8,18,21):density=.36
            elif land:
                density=.07 if height>15 else .31 if height>5 else 1
                if i==2+w*7%28:density*=3.1
            elif height>1:density=.21
            floating=organic and (i==11 or (env in ('sea','cryo','lake','salt','rift','coast') and i in (10,22)) or (env=='sea' and i in (15,23,27)))
            if cloud:biome='drift' if i%2 else 'open'
            if floating:biome='drift' if i!=10 else 'reef'
            if env in ('hot','lava','volcanic','vacuum','dry') and floating:
                floating=False
                biome='basin'
                cause='This buoyant dispersal form is reconstructed at a former or hypothetical fluid interface.'
            thermal=temp+(-12 if biome in ('cold','high') else 12 if biome in ('arid','vent') else 0)
            collision=0 if cloud or floating or height<1.3 or (land and i in (0,1,3,4,5,6,8,9,13,18,19,28)) else (
                .052 if organic else min(.45,card[0]/height*.23))
            role=('landmark' if i==28 else 'canopy' if layer==2 else 'understory' if layer else 'ground cover') if organic else category
            if floating:role='floating colony'
            if near:role='specialist'
            if cloud:role='suspended '+('colony' if organic else 'condensate' if not land else 'cloud')
            rationale=cause+' '+context
            if organic:
                rationale+=' '+[
                    'Spreading lobes divide light interception across a wide area.',
                    'Steep, narrow surfaces shed condensate or loose frost.',
                    'Low horizontal tiers limit bending moments at the base.',
                    'Separated vanes let moving fluid pass between collectors.',
                    'Cupped growth channels suspended material toward the colony.',
                    'Thick lobes reduce exposed area per unit of stored fluid.',
                    'Flexible margins bend under transient drag.',
                    'Enclosed chambers reserve volume for buoyant gas or stored fluid.',
                    'A flattened fan can orient its collecting area toward the available light.',
                    'Subdivided branches shorten diffusion distances at the margin.'
                ][traits[w][0]]
            if cloud and not organic and not land:
                rationale+=' This '+label+' represents a transient cluster carried by the cloud layer.'
            if floating and cloud:floating=False
            spawn=dict(layer=layer,bands=bands,biome=biome,humidity=humidity,
                 altitude=.85 if biome=='high' else .23,light=.24 if biome=='shade' else .78,
                 temperature=thermal,tolerance=max(22,round(temp*.13)),slope_max=slope,slopeCos=round(cos(slope*tau/360),5),
                 density=density,near=near,afloat=floating,role=role,
                 collision=round(collision,4),
                 flex=round(.18/max(.7,height),4) if organic else 0)
            habitat(key,env,category,i,spawn,height,polar)
            doc['assets'].append(dict(id=ident,category=category,name=name+' '+label,height=height,
                model=str(path)+'.glb',sprite=str(path)+'.png',card=card,scale_range=[.71,1.23],
                spawn=spawn,rationale=rationale))
    sheet.save(root/atlas,compress_level=2)
    y,x=np.indices((256,256))*tau/256
    noise=np.random.default_rng(411+w).normal(0,.034,x.shape)
    waves=np.sin(x*(2+w%4)+np.cos(y*3)*2)
    veins=np.sin((9+w%9)*y+waves*3+np.sin(4*x))
    surface=np.clip(.76+noise+.072*waves+.093*veins+.04*np.sin(29*x-47*y),0,1)
    coat=base/'textures'/'albedo.png'
    detail=np.array(palette[5])*.12+.88
    Image.fromarray((255*surface[:,:,None]*detail).astype('u1')).save(root/coat)
    doc['albedo']=str(coat)
    doc['rules']['landmark']=doc['assets'][60+2+w*7%28]['name']
    doc['rules']['dominant']=doc['assets'][canopy]['name']
    (root/base/'manifest.json').write_text(json.dumps(doc,indent=2))
    assert len(doc['assets'])==90 and len({a['name'] for a in doc['assets']})==90
    assert all((root/a[k]).is_file() for a in doc['assets'] for k in ('model','sprite'))
    print(key,'30 flora / 30 rocks / 30 formations · 90 GLBs + 90 PNGs + atlas + albedo + normal + roughness + manifest · 0 placeholders',flush=True)

if __name__=='__main__':
    for w,row in enumerate(worlds):
        if row[0] in profiles and (len(sys.argv)==1 or row[0] in sys.argv[1:]):build(w)
    data={}
    for path in sorted((root/'assets/planets').glob('*/manifest.json')):
        doc=json.loads(path.read_text())
        data[doc['id']]=doc
    (root/'data/planet_biospheres.json').write_text(json.dumps(data,indent=2))
