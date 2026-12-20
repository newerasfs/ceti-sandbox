"""Surface succession, growth architecture and lithofacies for each solid world."""
from math import cos, sin, tau
import numpy as np
from PIL import Image

# Architecture, mode of fracture, habit, branch count, strata dip, roughness, transmission.
profiles = {
    'earth': ('broadleaf','granite',0,7,.16,.71,.62),
    'super_earth': ('terrace','slab',5,5,.08,.82,.22),
    'island': ('fan','column',3,8,.35,.64,.59),
    'lacustrine': ('plume','bedded',2,5,.06,.57,.67),
    'marine': ('weeping','granite',1,6,.29,.61,.52),
    'oceanic': ('cup','reef',4,7,.23,.47,.74),
    'superoceanic': ('bladder','column',5,4,.02,.4,.7),
    'venusian': ('chimney','slab',2,4,.39,.79,.09),
    'martian': ('blade','bedded',4,3,.18,.88,.13),
    'titan_like': ('bladder','fluted',1,8,.11,.44,.47),
    'glacial': ('spire','cleavage',3,6,.76,.32,.4),
    'hothouse': ('shelf','reef',1,8,.04,.45,.58),
    'frozen': ('blade','cleavage',2,7,.61,.26,.31),
    'lava': ('chimney','column',3,6,.81,.56,.11),
    'desert': ('rosette','fluted',5,7,.13,.86,.27),
    'airless': ('beam','breccia',2,3,.68,.94,.06),
    'locked': ('fan','cleavage',4,5,.47,.64,.38),
    'beltsea': ('weeping','bedded',3,8,.21,.65,.59),
    'brine': ('terrace','cleavage',1,4,.32,.47,.35),
    'mixed': ('cup','cleavage',3,6,.58,.34,.65),
    'ammonia': ('spire','fluted',4,8,.22,.38,.54),
    'azure': ('antler','reef',1,6,.09,.55,.72),
    'scarlet': ('rosette','slab',0,5,.23,.43,.45),
    'olive': ('plume','fluted',3,9,.14,.67,.7),
    'purple': ('shelf','cleavage',5,5,.8,.42,.53),
    'copper': ('beam','column',4,7,.6,.36,.19),
    'saffron': ('chimney','breccia',1,5,.21,.69,.32),
    'indigo': ('antler','column',5,4,.72,.44,.63),
    'jade': ('terrace','reef',0,8,.05,.59,.65),
    'rose': ('bladder','slab',3,6,.34,.41,.69),
    'rust': ('beam','bedded',5,5,.52,.73,.15),
    'opal': ('shelf','bedded',0,7,.1,.51,.73),
    'ink': ('weeping','slab',2,5,.24,.63,.36),
    'io': ('spire','breccia',5,4,.43,.72,.1),
}
shelves={'earth','marine','island','lacustrine','beltsea','oceanic','superoceanic','azure','jade','olive','opal','rose'}
photophores={'ink','purple','indigo','marine','island','hothouse','olive','earth'}
snow_rocks={13:'hoarfrost spray',21:'stepped ice',24:'ice twins',28:'rime aggregate'}
snow_forms={7:'pressure ridge',16:'sastrugi',26:'frost polygons'}
pools=[
 'meadow steppe','forest fen','forest','meadow steppe','fen shore','upland tundra',
 'steppe upland','forest','forest fen','forest','shelf','shelf','steppe','steppe upland',
 'fen forest','meadow','meadow upland','fen shore','vent','tundra upland','meadow',
 'forest','shore shelf','shore fen','tundra upland','steppe','fen','upland meadow','forest','meadow fen'
]
def habitat(key,env,category,i,spawn,height,polar):
    organic=category=='flora'
    if polar:
        biomes=['snow']
    elif organic:
        biomes=pools[i].split()
        if 'shelf' in biomes and key not in shelves:
            biomes=[['basin','fen'],['basin'],['shore','basin']][(10,11,22).index(i)]
        if env in ('cryo','ice','vacuum','volcanic','lava','hot','dry','thermal','salt'):
            replacements={'forest':'basin','meadow':'steppe','fen':'vent','shore':'basin'}
            biomes=sorted({replacements.get(x,x) for x in biomes})
            if env=='ice' and i in (1,5,19):biomes=['snow','tundra']
    else:
        biomes={
            'vent':['vent'],'high':['upland','steppe','tundra'],
            'basin':['basin','fen','shore'],'shore':['shore','basin'],
            'cold':['tundra','upland'],'open':['steppe','meadow','upland'],
            'plain':['meadow','steppe','forest','basin','tundra','shore','fen','vent']
        }[spawn['biome']]
        if env=='ice':biomes.append('snow')
    spacing=max(.16,min(12,height*(.48 if organic else 1.13)))
    if organic and i in (1,5,17,22):spacing=max(.54,height*2)
    if 'shelf' in biomes:spacing=max(2.4,spacing)
    spread=1 if height>6 else 3 if height>1 else 7
    if category=='formations':spread=1
    temp=spawn['temperature']
    half=max(35,spawn['tolerance']*1.6)
    if organic and env in ('temperate','sea','coast','lake'):
        limits=[252 if 'tundra' in biomes else 263,332]
    else:limits=[max(0,temp-half),temp+half] if organic else [0,9000]
    moisture=[0,1]
    if organic and env in ('temperate','sea','coast','lake'):
        moisture=[max(0,spawn['humidity']-.48),min(1,spawn['humidity']+.48)]
    spawn.update(biomes=biomes,near=['vent'] if biomes==['vent'] else [],
        afloat='shelf' in biomes,spacing=round(spacing,3),cluster=spread,
        kelvin=limits,wet=moisture,altitudeRange=[-.6,.6 if not organic else .35],
        maxLatitude=1 if 'snow' in biomes or not organic else .94,
        glow=.095 if key in photophores and organic and i in (8,9) else 0)
    if 'shelf' in biomes:spawn.update(depth=[.12,3.8 if i==11 else 1.5],exposure=.55)
    if organic and i==11 and key not in shelves:spawn.update(role='ground cover')
    if polar:spawn['collision']=0 if height<1.6 else .14

def textures(base,profile,seed):
    architecture,fabric,habit,count,dip,rough,trans=profile
    v,u=np.indices((256,256))*tau/256
    grain=np.random.default_rng(seed).standard_normal(u.shape)
    distortion=np.sin(count*u+np.sin(v*2))*dip
    veins=np.sin(v*3+distortion+.24*np.cos(u*6))
    ridges=np.cos(u*(9+habit)+.22*veins+.3*np.sin(v*2))
    bark=.39*ridges+.14*np.sin(31*u+veins)+.06*grain
    if architecture in ('spire','beam','chimney'):bark+=.34*np.cos(6*v+distortion)
    if architecture in ('shelf','fan','plume'):bark+=.24*np.sin(17*v+np.abs(np.sin(u))*6)
    dx,dy=[np.roll(bark,-1,axis=j)-np.roll(bark,1,axis=j) for j in (1,0)]
    normal=np.stack([-dx,-dy,np.ones_like(u)],2)
    normal/=np.linalg.norm(normal,axis=2,keepdims=True)
    Image.fromarray(np.uint8(127.5+127.5*normal)).save(base/'normal.png')
    Image.fromarray(np.uint8(255*np.clip(rough-.14*bark+.06*veins,.12,.98))).save(base/'roughness.png')
