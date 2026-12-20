/* js/data.js - Static data tables: star types, planet looks/palettes, presets, solar-system data
 * Defines: TSC, TMAX, LEAK, ST, LK, VP/TP/WP/LP, GLP/HOP, CR, NL, GG, MN, PL, RP, PRE, BH_OPTICS, BH_QUALITY, BH_THERMAL
 * Needs:   nothing at load time (pure literals)
 * (classic script: top-level const/let/function are shared globals across all js/*.js)
 */
/*P:1A*/ // thermal timescales (years; TUNABLE), interior heat cap (K), interior->surface leak
const TSC={surf:1,oceanHeat:8,melt:.35,evap:40,ice:60,gh:80,pal:60,crust:3500,interior:250000,mix:800,/*P:5F*/tectonic:8e6,erosion:4e6,sea:.02},TMAX=9000,LEAK=.35;
// Stellar model anchors. Each tuple is [radius, mass in M☉, temperature in K].
// Radii in R☉ except pulsars (km). Ranges and sources are documented in README.txt.
const stellarModels=[
 ['M-type Red Dwarf','#ff7a45',.001,[.12,.09,2600],[.40,.38,3400],[.62,.60,3900]],
 ['K-type Orange Dwarf','#ffb36a',.001,[.53,.55,3900],[.77,.76,4700],[.96,.91,5250]],
 ['G-type Yellow Dwarf','#fff1c8',.001,[.82,.85,5300],[1,1,5772],[1.49,1.18,6000]],
 ['A/F-type Blue-White Star','#d5e4ff',.001,[1.08,1.1,6100],[1.6,1.6,7500],[2.13,2.4,9900]],
 ['Red Giant','#ff5a38',.1,[5,1.3,4800],[60,1.3,3750],[200,1.3,3300]],
 ['White Dwarf','#eaf2ff',.0001,[.005,1.2,12000],[.012,.6,12000],[.02,.35,12000]],
 ['Neutron Star / Pulsar','#9fc4ff',.1,[10,1.4,600000],[12.5,1.4,600000],[14,1.4,600000]],
 ['Red Supergiant','#ff6a3a',1,[300,10,3900],[800,15,3600],[1500,25,3300]],
 ['Blue Supergiant','#9fc4ff',1,[20,16,23000],[40,20,15000],[100,35,13500]],
 ['Wolf-Rayet','#b8d4ff',.1,[2,12,100000],[5,20,70000],[14,40,45000]]
];
function starType(s){return stellarModels.findIndex(m=>m[0]===s?.[0])}
function isPulsar(s){return s?.[0]===stellarModels[6][0]}
function starRadius(s){return isPulsar(s)?s[3]*SUN_KM:s[3]}
function starModel(i,value=stellarModels[i][4][0]){
 const [name,color,step,lo,mid,hi]=stellarModels[i];
 const radius=Math.min(hi[0],Math.max(lo[0],Math.round(value/step)*step));
 const [a,b]=radius<mid[0]?[lo,mid]:[mid,hi];
 const t=(radius-a[0])/(b[0]-a[0]),mix=k=>a[k]+(b[k]-a[k])*t;
 const r=i===6?radius/SUN_KM:radius,temperature=Math.round(mix(2));
 const luminosity=r*r*(temperature/5772)**4;
 return [name,+mix(1).toFixed(5),luminosity,r,color,temperature];
}
// Default descriptors remain immutable when editing individual stars.
const ST=stellarModels.map((_,i)=>starModel(i));
ST.push(['Black Hole',10,.01,.00004,'#000000',0]);
// land/band1, sea/band2, high land, ice, sea level, cloud, atmosphere colour, atm strength, lava, banded
const LK={'Gas Giant':['#d2a66b','#8a5a36','#fff',0,0,0,'#e6c58f',.5,0,1],'Oceanic Giant':['#2a5aa0','#0f3f8a','#4a6aa0',.05,1.2,.7,'#6fa8ff',1,0,0],'Ice Giant':['#8fd8e8','#4f9fcf','#fff',0,0,0,'#8fe0ff',.9,0,1],'Super-Earth':['#5f8a4f','#1f5aa0','#a39272',.15,.4,.5,'#7fb0ff',.7,0,0],'Island World':['#4f8a3f','#1f6ab5','#8f8262',.12,.65,.45,'#7fb8ff',.7,0,0],'Lacustrine World':['#5a8a45','#2a6fb5','#9a8a6a',.1,.25,.4,'#7fb8ff',.6,0,0],'Marine World':['#4d8a50','#1d62b0','#8a7e60',.1,.52,.5,'#7fb8ff',.7,0,0],'Oceanic World':['#4a8a55','#175aa8','#7a8a70',.1,1.1,.55,'#7fb8ff',.8,0,0],'Superoceanic World':['#2a5aa0','#0f3f8a','#4a6aa0',.08,1.1,.7,'#6fa8ff',1,0,0],'Venusian World':['#e0bd70','#a8803a','#f0d79a',0,0,0,'#f0d090',1,0,1],'Martian World':['#b2552f','#7a3a22','#d08a60',.06,0,.05,'#e0a070',.25,0,0],'Titan-like World':['#c28a35','#8a5a1f','#e0b060',0,0,0,'#e8a840',1,0,1],'Glacial World':['#9fb8a8','#2a5f9f','#e4edf2',.55,.5,.45,'#a8d0ff',.65,0,0],/*P:1F*/'Hothouse World':['#b09248','#2f7488','#d6c28c',0,.3,.8,'#d8c8a0',.9,0,0],'Frozen World':['#c8e0f0','#9ac0e0','#fff',1,0,.15,'#bfe0ff',.4,0,0],'Lava World':['#2a1a14','#1a0e0a','#4a2e22',0,0,0,'#ff7030',.5,1,0],'Desert World':['#c9a56a','#8a6a3a','#e6cf9a',0,0,.12,'#e8c890',.5,0,0],'Airless World':['#8a8782','#5a5855','#b0aca5',0,0,0,'#000',0,0,0]};
const VP=[['#e0bd70','#a8803a','#f0d79a','#f0d090'],['#e8dcc0','#b8a888','#f5ecd6','#f2e6c8'],['#c8902f','#8a5f1a','#e0b455','#e8b050'],['#b5602f','#74371c','#d68a55','#e07a40'],['#e4b49a','#b07f68','#f2d3c0','#f0c4aa'],['#8a7a60','#4f4636','#b4a488','#b0a284'],['#b0a868','#6f6a38','#d2caa0','#c8c088']],
TP=[['#c28a35','#8a5a1f','#e0b060','#e8a840'],['#c9a870','#8a7040','#e2cfa0','#dcc090'],['#8a5a3a','#503020','#b08060','#b87a4a'],['#9a8a48','#605a28','#c0b878','#b8aa60'],['#b0502a','#6a2a14','#d88050','#d86a38'],['#6f7482','#3f4452','#9aa0b0','#8a94aa'],['#6a8a8a','#3a5252','#9ab8b4','#88b0aa']],
WP=[['#1f6ab5','#7fb8ff'],['#0b2a63','#5f88d0'],['#12a8b0','#8fe6e0'],['#1c8a86','#7fd0c0'],['#3fc8c0','#a8f0e0'],['#0a2260','#6a7fe0'],['#2a9a7a','#9af0c0'],['#3a6fa0','#a0c8e0'],['#394d88','#b4b1f1'],['#165e69','#adcfda'],['#265284','#efa085']],
LP=[['#4f8a3f','#8f8262'],['#8a7a3a','#b09a62'],['#a8683a','#c89a6a'],['#3f7a5a','#7a8a80'],['#6a8a2a','#a0a070'],['#8a8a6a','#c0b89a'],['#6a4f8a','#9a8ab0'],['#2f6a3a','#6a7a60'],['#793d5e','#ce9879'],['#236662','#b69860'],
 ['#92482f','#e3b377'],['#38527b','#afa6a5'],['#525633','#bdb18e'],['#327849','#ac7143']];
// per-body palettes (indexed by b.wp) for non-Earth Glacial / Hothouse worlds: land, sea, high land, atmosphere
const GLP=[['#9fb8a8','#2a5f9f','#e4edf2','#a8d0ff'],['#a8b4c0','#1f4f8a','#eef2f6','#9ac0f0'],['#8fae9a','#2a6a8a','#dfeaea','#a0d8e8'],['#b0b8a0','#2a4f80','#e8eee8','#b0c8f0']],
HOP=[['#b09248','#2f7488','#d6c28c','#d8c8a0'],['#a07a40','#3a6a78','#cfb27a','#d8bc90'],['#8f9a48','#2a7a7a','#c8c88a','#d0d498'],['#a8683a','#3a5f78','#d09a68','#e0b890']];
const CR={'Desert World':.25,'Airless World':1,'Martian World':.5,'Frozen World':.3,'Lava World':.4};
const NL={'Island World':.7,'Marine World':.7,'Lacustrine World':.6,'Super-Earth':.3};
const GG=[['#d2a66b','#8a5a36'],['#e3d3a1','#b89a62'],['#7fa8c4','#2f4f73'],['#c9704a','#6e2f1f'],['#c8b6d8','#6b5a86'],['#efe9de','#a9b4c4'],['#5aa88f','#25584a'],['#d8b48a','#7a4a3a'],['#a7c2e6','#3d5f94'],['#e8c27a','#9a5b2e'],['#6e7fb8','#2a2f66']];
// Satellite semi-major axes in km from JPL Solar System Dynamics (sats/elem).
// Planet semi-major axes in PL are in AU. Convert both to scene units at creation.
const MN={Earth:[['Moon','airless',.2727,.0123,0,0,384400,.025,5.1]],Mars:[['Phobos','airless',.00177,1.79e-9,0,0,9375,.0151,1.1],['Deimos','airless',.000973,2.47e-10,0,0,23457,.0003,1.8]],Jupiter:[['Io','airless',.29,.015,0,0,421800],['Europa','airless',.245,.008,0,0,671100],['Ganymede','airless',.41,.025,0,0,1070400],['Callisto','airless',.38,.018,0,0,1882700]],Saturn:[['Rhea','airless',.12,.0004,0,0,527200],['Titan','cryo',.4,.0225,0,1.5,1221900]],Uranus:[['Titania','airless',.12,.0006,0,0,436298],['Oberon','airless',.12,.0005,0,0,583511]],Neptune:[['Triton','airless',.21,.0036,0,.000014,354800]]};
MN.Saturn.push(['Enceladus','airless',.03956,1.81e-5,0,0,238020,.0047,.01],
 ['Tethys','airless',.0834,.000103,0,0,294660,.0001,1.09],
 ['Dione','airless',.0881,.000183,0,0,377400,.0022,.03],
 ['Iapetus','airless',.1153,.000302,0,0,3560820,.028,15.47]);
MN.Uranus.push(['Miranda','airless',.037,1.1e-5,0,0,129390,.0013,4.34],
 ['Ariel','airless',.0909,.000226,0,0,190900,.0012,.04],
 ['Umbriel','airless',.0918,.000196,0,0,266000,.0039,.13]);
MN.Pluto=[['Charon','airless',.0951,.000266,0,0,19596,.0002,0]];
const PL=[['Mercury','airless',.38,.055,0,0,.387,.206,7,.03],['Venus','rock',.95,.815,0,92,.723,.007,3.4,3.1],['Earth','rock',1,1,.71,1,1,.017,0,.41],['Mars','rock',.53,.107,0,.006,1.524,.093,1.85,.44],['Jupiter','gas',11.2,318,0,1,5.2,.049,1.3,.05],['Saturn','gas',9.45,95,0,1,9.58,.056,2.5,.47],['Uranus','ice',4,14.5,1,1,19.2,.046,.8,1.7],['Neptune','ice',3.9,17.1,1,1,30.1,.009,1.8,.5]];
const RP={Pluto:-6.387,Charon:6.387,Ceres:.378,Enceladus:1.37,Titan:15.945,Triton:-5.877,Io:1.769,Europa:3.551,Ganymede:7.155,Callisto:16.69,Moon:27.32,Phobos:.319,Deimos:1.263,Mercury:58.6,Venus:-243,Earth:1,Mars:1.026,Jupiter:.414,Saturn:.444,Uranus:-.718,Neptune:.671};
const PRE=[['Earth-like','rock',1,1,.71,1],['Ocean world','ocean',1.5,3,.966,1],['Gas giant','gas',11,320,0,1],['Ice giant','ice',4,15,0,1],['Ocean giant','ocean',2.9,9,1,1],['Lava world','rock',1,1,0,.3,1500],['Ice world','rock',1,1,.7,1,-130],['Desert (Mars)','rock',.53,.11,0,.006],['Venus-like','rock',.95,.8,0,92],['Titan-like','cryo',.4,.02,0,1.5,-90],['Airless rock','airless',.38,.055,0,0],['Super-Jupiter','gas',19,1500,0,1],['Mega-Earth','rock',2.3,22,.3,1.8],['Pulsar','star']];
// The simulation uses solar masses. b.vr remains the apparent shadow radius
// for selection, zoom and physics. The optical calculation uses r_s units.
const BH_OPTICS={
 critical:Math.sqrt(27)/2, photonSphere:1.5, horizon:1, isco:3, outer:14.5,
 halfThickness:.041, opacity:1.75, innerFade:.86, outerFade:5.8,
 ringPixels:1.24, ringWidth:.009, ringHeat:.044, hdrKnee:1.35, hdrLimit:4.6,
 lensFadeStart:5.48, lensExtent:6.46, minImpact:.0001,
 impactSamples:2048, angleSamples:160, maxSweep:24,
 maxRadialStep:.09, adaptiveRadius:4, rootIterations:20, visualRadius:.00035, massUnit:8, rsKmPerSolarMass:2.95325
};
// Linear resolution of the ray table. Screen resolution follows
// the same Graphics selector via renderTiers.dpr, including in portrait.
const BH_QUALITY={
 economy: {maxSteps:512, step:.104, nearStep:.034, resolutionScale:.5, samples:3},
 balanced:{maxSteps:800, step:.076, nearStep:.022, resolutionScale:.86,samples:4},
 high:    {maxSteps:1344, step:.048, nearStep:.013, resolutionScale:1,  samples:6}
};
const BH_THERMAL={
 exponent:-.25, referenceMass:10, referenceK:1e7, brightnessExponent:.105,
 // log10(M/M☉), display hue at the middle of the emitting annulus
 anchors:[
  {logM:.50, color:'#77acff'},
  {logM:1.45,color:'#aecfff'},
  {logM:2.45,color:'#ffffff'},
  {logM:3.40,color:'#ffdb9c'},
  {logM:4.35,color:'#ff912e'},
  {logM:5.30,color:'#ff4920'}
 ],
 warm:[{after:2,at:.38,color:'#fff5e3'},{after:3,at:.57,color:'#ffb460'},
       {after:4,at:.42,color:'#ff7129'}],
 paletteSize:512
};

// Seven surface/aerosol chemistries crossed with five dense columns.
// T is the vertical haze transmission at the native surface pressure.
const TITAN_PROFILES=TP.flatMap((_,pal)=>{
 const hue=['Янтарная','Песочная','Медная','Охристая','Киноварная','Дымчатая','Сизая'][pal];
 return [.21,.126,.055,.014,.002].map((transmission,i)=>({
   name:hue+' · '+['просветы','вуаль','туман','мгла','плотная пелена'][i],
   pal,pressure:1.15+.31*i+.035*pal,transmission,
   opacity:i/4,circulation:(i+2*pal)%4+.12+.11*pal,
   deck:.12+.175*i,basin:.387+.021*((3*i+pal)%7)
 }));
});

// Rated in solar masses and AU. The display scale is intentionally exaggerated.
const STABLE={mass:12,zoneAU:.16,shadowDistance:11};
