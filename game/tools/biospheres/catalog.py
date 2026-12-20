# ID, local name, design gravity, pressure, K, fluid, seed colours, habitat, density and field scale
worlds = [
('earth','Atlantic',1,1,288,'water','47301f 47752f 93bc42 f9c64b 85796a d6b788','temperate',(1.1,1.05,1.24,.64,.65,52),'Seasonal rainfall supports broad foliage and lignified branches. Running water cuts sedimentary beds and sorts granitic debris.'),
]

flora = [
('starwort',.21,'open',.55,'A short radial flower presents a large target for pollen transfer while keeping its stem below the strongest gusts.'),
('cushion moss',.075,'shade',.77,'A dense cushion traps a humid boundary layer across many short absorbing tips.'),
('vault tree',17,'forest',.64,'A divided woody crown spreads light collection over multiple tiers while a tapered base resists bending.'),
]
rocks = [
('pebble drift',.12,'plain','Repeated contact during transport rounds loose fragments and sorts them into low clusters.'),
('joint block',1.45,'high','Intersecting fractures release angular blocks with steep planar sides.'),
('prism group',.67,'basin','Growth from a supersaturated fluid exposes crystal faces on crowded parallel prisms.'),
]
formations = [
('arch',12,'high','Preferential loss of weak material along joints leaves an overhead bridge supported by two resistant ribs.'),
('rim crater',2.4,'plain','An impact displaces shallow material into a ring of ejecta with a low central floor.'),
('needle',23,'high','Recession along closely spaced fractures isolates a slender resistant core.'),
]

flora += [
('ribbon grass',.36,'open',.4,'Narrow folded blades shed wind load and shade their gas exchange surfaces.'),
('brush reed',1.64,'shore',.89,'Emergent tubes lift dispersal brushes above the wet margin and ventilate buried tissue.'),
('scale lichen',.055,'high',.32,'Overlapping scales shield a thin absorbing film against irradiation and drying.'),
('fork scrub',2.1,'arid',.23,'Multiple low forks divide wind load and allow recovery after a shoot is lost.'),
('twining runner',2.65,'forest',.72,'A climbing axis borrows support and spaces collectors around its host.'),
('gill hood',.42,'shade',.87,'A broad reproductive hood shelters the spore surface of a detritus recycler.'),
('shelf colony',.78,'shade',.65,'Offset shelves intercept falling detritus without covering the entire colony.'),
('antler reef',1.35,'reef',.92,'A branching scaffold presents suspension feeders to several current directions.'),
('bladder raft',.49,'drift',.98,'Gas chambers keep the radial colony at the illuminated fluid interface.'),
('barrel store',.93,'arid',.12,'A ribbed reservoir can expand after a pulse of solvent without tearing the skin.'),
('sword rosette',.65,'arid',.27,'Overlapping thick blades channel condensate towards the protected growing tip.'),
('lace fern',.84,'forest',.83,'Divided fronds intercept scattered light while leaving openings for circulation.'),
('fan shrub',2.32,'open',.46,'A planar crown orients broad collectors towards an oblique light source.'),
('spore mace',.52,'plain',.52,'Elevated fertile clubs release propagules beyond the stagnant surface layer.'),
('creeping cord',.19,'basin',.67,'Nodes along a horizontal runner root independently in disturbed sediment.'),
('cup trap',.79,'vent',.64,'Flared cups collect nutrient particles that settle out around mineral seeps.'),
('needle tuft',.26,'cold',.28,'A compact bundle of upright needles limits exposed area and traps insulating gas.'),
('pollen wand',.98,'open',.49,'A tall flexible axis separates reproductive whorls to intercept airborne particles.'),
('bead vine',1.12,'shade',.76,'Segmented reserves along trailing shoots buffer intermittent access to nutrients.'),
('plate reef',.64,'shore',.96,'Stacked plates spread light collectors across shallow nutrient-rich margins.'),
('stilt tree',6.2,'shore',.8,'Splayed props stabilize a small crown in unconsolidated shoreline sediment.'),
('spire conifer',13,'cold',.45,'A narrow stepped crown diverts settling loads towards the perimeter.'),
('parasol tree',9,'arid',.3,'An expanded upper crown shades the root zone during intense illumination.'),
('pendant tree',11,'forest',.81,'Flexible hanging shoots distribute light through the lower canopy and yield to gusts.'),
('screw tree',7.4,'high',.48,'Spiral leaf insertion reduces self-shading along an exposed central axis.'),
('buttress elder',32,'forest',.74,'Deep triangular flanges brace a tall emergent crown against overturning.'),
('nursery clump',4.2,'basin',.61,'A ring of connected stems shelters younger clones at the centre.'),
]

rocks += [
('rubble fan',.29,'high','Fragments shed from a scarp form a wedge that broadens downslope.'),
('tabular slab',.55,'plain','Closely spaced partings split a coherent layer into thin plates.'),
('split nodule',.81,'basin','A resistant exterior fractures around a finer grained interior.'),
('geode window',1.1,'basin','Crystals grow inwards from the walls of a fluid or vapour filled cavity.'),
('blade cluster',.51,'high','Strongly anisotropic growth produces flattened intersecting blades.'),
('column joint',3.3,'high','Contraction stresses partition a cooling layer into polygonal columns.'),
('vein outcrop',2.7,'high','A contrasting infill traces tensile cracks across a fractured exposure.'),
('concretion bed',.4,'basin','Cement or frost accretion around separate nuclei builds rounded nodules.'),
('laminated ledge',1.8,'plain','Repeated deposition grades the slope into thin resistant ledges.'),
('breccia',1.03,'high','Angular clasts survive disruption and become locked into a finer matrix.'),
('needle spray',.33,'cold','Fast growth along a preferred axis outpaces thickening of narrow crystals.'),
('block train',2.23,'plain','A single broken layer leaves aligned blocks of decreasing size.'),
('flake scatter',.09,'open','Thermal cycling separates thin flakes along the exposed skin.'),
('porous clinker',.72,'vent','Volatile loss during solidification leaves a rough aggregate of welded lobes.'),
('radial rosette',.32,'basin','Competing plates nucleate at a shared centre and diverge as they grow.'),
('fracture teeth',1.7,'high','Breakage across inclined joints leaves a row of sharp triangular remnants.'),
('banded lens',.89,'plain','A tapered inclusion records a local change of material during deposition.'),
('rind boulder',2.43,'open','Exposure modifies the outer rind while fresh breaks expose a contrasting core.'),
('step crystal',.48,'basin','Alternating growth rates preserve terraces on the crystal faces.'),
('mosaic crust',.17,'plain','Volume loss divides a bonded surface film into a polygonal pavement.'),
('sinter knob',.69,'vent','Material condensing near an outlet accumulates in successive bulbous coats.'),
('twin prism',.91,'cold','Two competing growth domains diverge along different lattice orientations.'),
('striated boss',1.28,'high','Parallel discontinuities guide uneven removal across an exposed boss.'),
('scree cone',1.36,'high','Repeated brittle failure builds an apron of loose debris at the angle of repose.'),
('intrusive rib',4.6,'high','A resistant seam remains proud after surrounding material breaks away.'),
('accretion ball',.23,'plain','Fine particles agglomerate around a nucleus and acquire a knobbly rind.'),
('shatter cone',.59,'high','A shock front propagating through brittle material produces radiating fracture surfaces.'),
]

formations += [
('tiered basin',4.1,'basin','Successive episodes of filling and retreat mark nested levels on a basin wall.'),
('bifurcated chasm',9.8,'high','Divergent fractures separate two steep walls and a subsidiary spur.'),
('rim vent',2.1,'vent','Escaping volatiles deposit an annular lip with an open central conduit.'),
('joint cave',6.6,'high','A competent roof spans a cavity opened along a mechanically weak layer.'),
('pressure ridge',3.2,'plain','Compression shortens a brittle sheet by thrusting overlapping slabs upwards.'),
('collapse pit',4.8,'basin','Failure above a buried void leaves a broken inward-stepping perimeter.'),
('fracture swarm',1.24,'plain','Local extension separates a set of subparallel fissure margins.'),
('pedestal stack',8.4,'high','A resistant cap protects a narrow column of weaker material beneath it.'),
('lobate tongue',1.84,'basin','A mobile layer loses momentum in overlapping lobes at its front.'),
('fan apron',.82,'plain','Debris emerging from confinement spreads into a widening depositional fan.'),
('nested caldera',18,'vent','Withdrawal beneath a brittle lid causes subsidence along concentric faults.'),
('mesa',14,'high','Retreat of a steep escarpment isolates a broad resistant upper bed.'),
('sawtooth divide',21,'high','Offset joint sets leave pointed summits along a narrow drainage divide.'),
('ripple field',.23,'plain','Repeated transport concentrates mobile grains along closely spaced crests.'),
('terrace flight',3.6,'shore','Repeated changes of base level cut a staircase of exposed benches.'),
('hollow cone',7.8,'vent','Ejected fragments accumulate around a central throat with a steep outer flank.'),
('sinuous channel',2.9,'basin','Flow focused into a shallow trough leaves two curving lateral levees.'),
('slump blocks',5.9,'high','Loss of toe support rotates coherent masses away from an unstable scarp.'),
('buttress wall',11.6,'high','Intersecting joints guide retreat and leave transverse ribs on a resistant face.'),
('dome field',5.2,'basin','Local expansion or intrusion lifts the surface above several pressure centres.'),
('radial ejecta',1.1,'plain','Ballistic deposition preserves streaks radiating away from an impact.'),
('cleft tower',16.5,'high','A propagated crack separates two unequal pinnacles along a common base.'),
('scalloped scarp',6.5,'plain','Local undercutting causes repeated arcuate failures along a receding edge.'),
('polygon field',.48,'cold','Contraction of a coherent layer concentrates cracks at the edges of polygonal cells.'),
('talus chute',3.1,'high','Gravity funnels a graded train of blocks between two constraining ridges.'),
('pierced fin',10,'high','Uneven loss along adjacent weak zones opens two windows in a narrow wall.'),
('summit complex',37,'high','A thick coherent mass breaks into subsidiary peaks as its flanks retreat.'),
]

worlds += [
('gas_giant','Ammoniac',2.45,1,145,'deep water droplets','655041 906043 d6bb74 e9f1dc 998570 f7d9bb','cloud',(.15,.43,.58,.55,1.3,96),'Hypothetical buoyant colonies require temperate water clouds below the visible ammonia deck. Ammonia ice aggregates and turbulent condensate banks trace giant planet convection.'),
('oceanic_giant','Pelagic',1.18,3,308,'water mist','244155 398b86 89d5ae ffafa1 50769a c8f4ec','cloud',(.28,.65,.82,.46,1.05,76),'Water droplets could carry microbial colonies on slowly settling porous rafts. Convective towers and water ice aggregates mark the cooler top of a steam-rich envelope.'),
('ice_giant','Methane frost',1.12,1,74,'deep aqueous aerosols','373953 4d69a1 83c4db f0b5db 6a9aba d1eefc','cloud',(.09,.27,.39,.79,1.5,124),'Only a hypothetical warmer deep layer could support suspended aqueous colonies below the methane haze. Methane ice clouds and photochemical particles concentrate in shear bands.'),
('super_earth','Gravity shield',2.26,1.8,269,'pore water','472d34 536b3d c6cb57 fa9651 624f52 b69976','dry',(.56,.46,.31,1.17,1.2,33),'Strong gravity favours compact collectors with broad supports wherever groundwater persists. High overburden and slope failure favour low fractured basalt scarps.'),
('island','Strand',.83,1.12,296,'water','613b26 11775a 8acc6c f6875e 635449 ffbf8b','coast',(.95,1.25,1.61,.71,.86,39),'Salt spray favours tough collectors and prop roots on loose shores. Marine abrasion and basaltic eruptions expose dark lava and pale shell debris.'),
('lacustrine','Fen',.76,.91,284,'fresh water','5c402c 67843b c2c95a e4a6ce 917657 d8d1b1','lake',(1.44,1.37,.78,.62,.75,27),'Fluctuating lake margins favour rhizomes and tall ventilated shoots. Lake sediments alternate with carbonate benches and glacial debris.'),
('marine','Littoral',1.05,1,289,'seawater','493731 287f66 8abc52 f4b240 6f7372 ddb074','temperate',(1.29,.94,1.14,.77,.71,57),'A humid maritime climate rewards broad branching collectors sheltered from wind. Wave erosion exposes bedded sandstone and resistant igneous headlands.'),
('oceanic','Drift',1.26,1.3,292,'seawater','2f3c45 196d74 57cea6 ffd060 53616c cccdb6','sea',(.72,1.35,1.12,.51,.89,73),'Buoyant chambers support floating colonies above nutrient-poor deep water. Isolated volcanic summits expose pillow basalt and carbonate caps.'),
('superoceanic','Abyssal',1.67,2.1,298,'seawater','2b2740 425a96 61c7c7 e77882 354558 a0d2cf','sea',(.53,1.13,1.52,.38,1.12,102),'Rafts offset strong gravity by displacing water and spreading the load laterally. High pressure favours compact volcanic rock on the few exposed summits.'),
('venusian','Tessera',.91,92,735,'hypothetical cloud droplets','48302e 884037 d29839 e9cf80 7d5640 c8986b','hot',(.09,.17,.12,1.16,1.37,107),'Cloud reconstructions assume unusually dilute droplets because the hot carbon dioxide surface excludes known life. Hot dry basalt deforms and reacts with sulfur gases to form anhydrite coatings.'),
('martian','Ferric',.38,.006,213,'protected brine','413029 673f34 ac7043 d9ba78 99462e ea9757','dry',(.18,.15,.06,1.33,1.18,24),'A hypothetical buried colony needs a shielded brine lens under the irradiated surface. Thin carbon dioxide winds sort ferric dust over fractured basalt and old lake salts.'),
('titan_like','Tholin',.138,1.5,94,'methane and ethane','342625 63332a be7333 fad178 955a34 e7b972','cryo',(.38,.72,.54,.87,1.22,68),'Methane biochemistry is speculative and haze strongly attenuates surface light. Hydrocarbon rivers abrade water ice and winds concentrate organic grains.'),
('glacial','Moraine',.93,.84,258,'seasonal meltwater','394150 275859 78a89a c55f41 8398aa d9f1f3','ice',(.67,.62,.45,1.21,.97,44),'Dark pigments and compact growth help capture heat during local thaw. Ice flow fractures the frozen margin and transports angular erratics.'),
('hothouse','Steam',1.16,3,347,'hot water','533425 813e2d b99a37 facf61 875d43 e1bf89','thermal',(.71,1.13,.77,.93,1.14,41),'Thermophile mats in cooler seeps can exploit redox gradients under a steam-rich atmosphere. Hot groundwater deposits silica crusts and alters volcanic glass.'),
('frozen','Rime',.62,.21,198,'subglacial water','323545 3d5069 73a7cb c48792 6c8eae c6e5fc','ice',(.21,.32,.18,1.32,1.48,62),'Reconstructions represent shielded subglacial colonies near basal heat rather than exposed photosynthesis. Ice sublimation and thermal contraction sculpt the frozen shell.'),
('lava','Caldera',1.22,.3,1640,'former water refugia','412328 722f22 b05226 de9b4e 332c32 95523b','lava',(.08,.14,.08,1.16,1.67,84),'Only reconstructions of a cooler epoch are shown because molten rock destroys known biopolymers. Cooling silicate melts solidify as fractured crust and glass at flow margins.'),
('desert','Dune',.73,.42,323,'groundwater','58362d 7a854a d1ba63 fb8942 a56c41 efc683','dry',(.37,.54,.21,1.04,1.37,92),'Rare groundwater pockets reward storage tissue and narrow waxy collectors. Abrasion cuts sandstone while retreating brines leave sulfate and chloride crusts.'),
('airless','Regolith',.17,0,218,'sealed subsurface ice','373745 665557 937269 d4b798 696367 c0b9ad','vacuum',(.11,.08,.04,1.57,1.29,18),'Shielded inclusion reconstructions assume liquid in buried cavities because vacuum precludes exposed growth. Impacts and thermal fatigue fragment anorthosite and basalt without wind or rain.'),
('locked','Twilight',1.1,.98,278,'water','362038 4e2557 963a61 f89045 574551 b18784','coast',(.97,1.04,1.43,.93,1.1,67),'Persistent low-angle illumination favours side-facing collectors near the terminator. Thermal gradients fracture the rock and meltwater incises the twilight belt.'),
('beltsea','Equatorial',.89,.9,282,'water','342d35 306147 7baa39 e7a44d 755749 e6bc98','coast',(1.21,1.32,.93,.87,1.03,34),'Warm equatorial shores favour clustered narrow blades resilient to sea breezes. A restricted wave belt cuts benches beside frost-fractured uplands.'),
('brine','Halite',.58,.055,252,'chloride brine','513441 73304b cc5e59 facd8d af7c74 f8daba','salt',(.73,.41,.29,1.18,1.16,29),'Concentrated brines and ultraviolet exposure favour pigmented colonies beneath translucent salt. Seasonal freezing excludes dissolved ions and builds evaporite crusts.'),
('mixed','Hydrate',.96,.97,243,'23% ammonia in water','21343f 255164 52af95 cfcd70 547889 bbe3cf','cryo',(.58,.8,.58,.96,1.18,49),'Ammonia lowers the liquidus but growth in concentrated solution remains hypothetical. Fractional freezing segregates water ice and ammonia hydrates.'),
('ammonia','Eutectic',.79,1.29,207,'32.5% ammonia in water','242d46 4b527a 73bca7 e9cd75 536478 bbe5b8','cryo',(.51,.68,.78,.76,1.34,77),'Near-eutectic ammonia solution permits low-temperature liquid but provides no evidence of life. Cryogenic expansion opens fractures in hydrate and water ice crusts.'),
('azure','Atoll',.92,1,294,'carbonate seawater','584139 257b7b 6cd4b2 f88169 a7885c fff1bd','sea',(1.2,1.46,1.11,.7,1.16,36),'Shallow clear lagoons favour light-harvesting reef colonies. Wave action and carbonate precipitation cement porous reef limestone.'),
('scarlet','Saltern',1.25,.95,285,'NaCl and MgCl2 brine','522743 9e2445 f46e62 f2ab69 b76862 fbd6a4','salt',(.97,1.18,.53,.98,1.14,26),'Retinal pigments can harvest light where concentrated brines restrict competitors. Evaporation concentrates magnesium salts after halite forms.'),
('olive','Silt',1,1.04,287,'phosphate-rich shallows','493923 74761d b7bf49 edda75 766641 c3a660','lake',(1.54,1.4,.84,.59,.79,38),'Nutrient-rich turbid shallows favour elevated fronds above dense plankton. Fine sediment collects in branching channels and binds phosphate.'),
('purple','Sulfide',1.04,1.07,297,'anoxic sulfide water','312438 642c67 b45a98 ee967a 524359 ae839d','rift',(.87,.75,1.13,1.14,1.44,51),'Anoxygenic phototrophs exploit sulfide where sunlight reaches the redox boundary. Extension fractures volcanic beds cut by sulfide-bearing veins.'),
('copper','Verdigris',1.13,1.18,302,'acidic copper waters','552a27 126862 47bc9d eb8551 88412e 56b6a2','thermal',(.63,1.14,.67,1.22,1.53,32),'Acid-tolerant microbial films exploit reduced compounds near mineral seeps. Hydrothermal fluids precipitate copper sulfides and secondary coatings form as fluids neutralize.'),
('saffron','Sulfur spring',.95,1.21,310,'sulfate lakes','643121 a45719 deac2c f3e06c 83502a e8bf45','thermal',(.86,.95,.56,1.1,1.62,46),'Sulfur oxidation can power dense films around oxygenated spring margins. Sulfur vapour and sulfate-rich solutions deposit contrasting crusts.'),
('indigo','Trench',1.34,1.37,283,'methane seep seawater','252438 35467f 5996c5 cba571 404c69 9caebe','rift',(.49,1.05,.99,.88,1.65,79),'Methanotrophic consortia can draw chemical energy from seafloor seeps. Faults channel methane and microbial alkalinity encourages carbonate cementation.'),
('jade','Delta',.94,1.09,291,'alkaline carbonate water','353e26 126348 5bc771 d9d75b 776c4b d9ce86','lake',(1.62,1.19,.9,.57,.97,23),'Cyanobacterial mats grow across illuminated alkaline mudflats. Carbonate cement binds successive layers of channel sediment.'),
('rose','Lagoon',.87,.96,289,'chloride brine','492538 9e3b61 e97593 f8ba71 bc7971 eed2ad','salt',(1.32,.81,.62,.85,1.31,43),'Carotenoids shield salt-tolerant algae in bright lagoons. Buoyant salt diapirs distort beds and feed secondary chloride deposits.'),
('rust','Fjord',1.23,1.2,277,'iron-rich water','482731 813622 bc6938 e69560 813e32 d58c59','rift',(.68,.87,.72,1.41,1.26,56),'Iron oxidation supports colonies at oxygen gradients on sheltered fjord walls. Glacial incision exposes iron formations and new oxide rinds.'),
('opal','Chalk',1.17,1.02,290,'lime-rich seawater','414241 337987 84c4be f6d880 aa987c fbeac9','sea',(1.16,.93,1.27,.97,1.07,64),'Calcifying plankton contribute reflective plates to drifting colonies. Compacted carbonate ooze produces pale chalk and nodular flint.'),
('ink','Humic',1.09,1.14,293,'organic-rich anoxic water','241c29 482842 834956 d39277 393042 926c67','rift',(.81,1.16,1.25,.82,1.31,69),'Dark organic-rich sediment supports methanogens beneath the oxygenated interface. Organic mud compacts to shale and gas escape disrupts the bedding.'),
('io','Patera',.183,0,115,'former sheltered fluid','493125 845122 bf8a26 f4c552 994727 efcb59','volcanic',(.06,.07,.03,1.26,1.91,17),'These counterfactual colonies would need sealed solvent pockets shielded from Jovian radiation. Tidal heating feeds silicate eruptions and sulfur dioxide frost condenses on cold plains.'),
]

lithology={
'earth':'granite quartzite quartz gneiss shale calcite amethyst gypsum basalt copper chalk sandstone tuff aragonite dolomite mica scoria barite slate chert limestone halite clay travertine feldspar schist rhyolite magnetite goethite quartzite',
'temperate':'quartz granite quartz gneiss mudstone chert calcite gypsum basalt quartz calcite sandstone tuff aragonite dolomite mica scoria baryte slate chert limestone halite clay silica feldspar schist rhyolite magnetite goethite quartzite',
'coast':'pumice basalt calcite andesite tuff chert quartz gypsum basalt silica calcite ash tuff aragonite dacite mica scoria gypsum andesite chert basalt halite clay silica feldspar lava basalt magnetite limonite andesite',
'lake':'quartz granite calcite gneiss shale chert quartz gypsum basalt calcite marl sandstone tillite gypsum limestone mica scoria calcite slate flint dolomite halite clay travertine feldspar schist gravel ironstone siderite quartzite',
'sea':'coralline basalt calcite tuff chalk flint calcite gypsum basalt silica limestone chalk breccia aragonite tuff shell scoria calcite basalt chert limestone halite carbonate silica feldspar chalk limestone basalt calcite basalt',
'dry':'basalt dolerite gypsum breccia sandstone chert quartz gypsum basalt silica hematite sandstone basalt sulfate basalt mica scoria gypsum mudstone chert basalt halite clay silica feldspar basalt sandstone ironstone hematite basalt',
'salt':'halite siltstone halite breccia marl gypsum calcite gypsum basalt halite gypsum siltstone breccia sulfate dolomite mica scoria gypsum marl chert dolomite halite clay travertine halite limestone sandstone gypsum halite basalt',
'rift':'basalt shale calcite schist shale pyrite calcite gypsum basalt pyrite carbonate shale breccia aragonite basalt mica scoria barite slate chert basalt halite mud silica feldspar schist basalt sulfide pyrite quartzite',
'thermal':'pumice basalt quartz andesite tuff silica quartz anhydrite basalt sulfide silica tuff breccia sulfate andesite mica scoria barite andesite chert lava anhydrite ash silica feldspar lava basalt sulfide silica andesite',
'lava':'basalt obsidian olivine basalt lava olivine pyroxene feldspar basalt olivine lava basalt breccia pyroxene andesite glass scoria feldspar lava pyroxene basalt feldspar lava basalt feldspar basalt lava gabbro olivine basalt',
'vacuum':'glass anorthosite plagioclase basalt regolith olivine pyroxene feldspar basalt nickel glass basalt breccia plagioclase gabbro glass scoria feldspar basalt pyroxene basalt feldspar regolith glass feldspar basalt breccia iron agglutinate basalt',
'ice':'ice gneiss ice granite ice till ice ice basalt ice calcite ice tillite ice ice mica ice frost slate ice granite ice permafrost frost ice ice till ice snow quartzite',
'cryo':'ice ice frost ice ice hydrate frost ice ice hydrate frost ice breccia frost ice ice ice frost ice hydrate ice hydrate ice frost ice ice ice ice frost ice',
'cloud':'hail graupel ice rime frost condensate frost ice ice rime hail frost graupel ice frost ice rime frost rime ice hail ice frost hail ice rime graupel ice hail ice',
}
lithology['hot']=lithology['lava'].replace('olivine','anhydrite')
lithology['volcanic']=lithology['lava'].replace('olivine','sulfur').replace('feldspar','SO₂ frost'.replace(' ','-'))
lithology['titan_like']=lithology['cryo'].replace('hydrate','tholin').replace('frost','acetylene')
lithology['copper']=lithology['thermal'].replace('sulfide','chalcopyrite').replace('anhydrite','malachite')
lithology['rust']=lithology['rift'].replace('shale','ironstone').replace('pyrite','hematite')
lithology['opal']=lithology['sea'].replace('limestone','chalk')
lithology['ink']=lithology['rift'].replace('calcite','siderite')

cloud_forms='billow arc|vortex eye|convective tower|stacked caps|split wake|updraft collar|roll tunnel|shear line|downdraft hollow|shear gaps|anvil|outflow tongue|divergent plume|nested vortex|cloud shelf|turrets|gravity waves|stepped deck|convective ring|sinuous wake|windrow|cross rolls|cumulus cells|radial wisps|split column|scalloped front|cell mosaic|virga lane|twin rolls|storm crown'.split('|')
cloud_rocks='grain swarm|dense aggregate|prismatic ice|crushed pellets|platelets|broken pellet|hollow pellet|blades|column bundle|rimed block|spherules|layered floe|accreted pellet|needles|pellet string|flakes|porous clump|rosette|ice comb|banded pellet|coated pellet|stepped crystal|plate swarm|rime tuft|twin crystals|ribbed mass|grain pile|grain filament|rime ball|splinter bundle'.split('|')
cloud_causes=[
'Shear rolls a cloud boundary into curved billows','Subsidence clears the centre of rotating air','A buoyant rising parcel cools and condenses',
'Successive saturated layers collect above a lifting cell','A divergent current parts a plume','Entrainment surrounds a rising core with condensation',
'A horizontal vortex curls a saturated layer','Wind shear aligns a train of cells','Sinking gas warms and clears a hollow',
'Differential flow stretches openings between cloud bands','Stable stratification spreads the top of an updraft','A cold outflow spreads along a density interface',
'Upper winds carry condensate away from a narrow source','Secondary circulation wraps bands around a vortex','A stable layer arrests vertical motion',
'Distinct buoyant thermals rise through an unstable deck','Oscillations around a stable level cause repeated condensation','Multiple saturation levels separate condensate sheets',
'Convergence along an outflow boundary lifts an annular band','Wind turns a trailing plume into a winding lane','Near-parallel streams concentrate droplets into rows',
'Intersecting wave trains modulate cloud thickness','Local convection builds discrete rounded heads','Divergence stretches filaments away from a core',
'A split updraft feeds adjacent towers','Entrainment erodes a front in rounded bites','Convection organizes condensate along cell edges',
'Falling particles evaporate below a narrow band','Neighbouring horizontal vortices lift pairs of arches','Several updrafts merge into a broad storm complex']
