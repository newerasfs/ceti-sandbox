/* js/systems.js - System builders: view, clear, solar, random planet/system, make, black-hole system
 * Defines: view, clear, solar, rndP, rand, mainStar, make, systemPlan, systemStats
 * Needs:   bodies.js, physics.js, data.js (call time)
 * (classic script: top-level const/let/function are shared globals across all js/*.js)
 */
// Баланс случайных систем. Веса относительные, расстояния в долях радиуса зоны нагрева.
const WORLD_GEN={
 // Индексы ST, затем два режима аккреции. В системе один центральный объект.
 hosts:{0:24,1:19,2:20,3:10,4:5,5:7,6:4,7:2,8:3,9:2,hole:2,stable:2},
 holeMass:{8:6,5000:2,100000:1},stableMass:[8,24],
 counts:[6,10,12,15,16,14,10,7,5,3,2],maxBodies:24,maxRings:4,maxAU:50000,
 warm:{rock:5,airless:4,gas:1,ice:1},outer:{rock:3,airless:2,gas:4,ice:4,cryo:3},
 manual:{rock:3,ocean:1,gas:1,airless:1,cryo:1},
 innerChance:.39,innerRange:[.55,.69],wetBand:[.89,1.38],coldBand:[1.55,2.55],
 solvents:{ammonia:1,mixed:1},seas:[.33,.88],dustAir:[.001,.12],magnetosphere:[3,9],
 snow:2.7,coldStart:.15,start:[.54,1.14],coldRange:[1.5,4.6],gap:[1.28,2.1],
 resonance:.18,periods:[1.5,2,2.5],ecc:[.002,.067],quiet:[.002,.019],inclination:5,
 wet:.21,aim:.55,solvent:.46,marine:.48,wetTypes:{plain:3,beltsea:1,locked:1,brine:1},
 wetRadius:[.76,1.43],wetOrbit:[1.025,1.13],wetPressure:[.95,1.32],
 lowerRadius:.5,gasLimit:.0012,largeGas:.2,superEarth:.12,waterChance:.7,
 radii:{gas:[5,13,24],ice:[3,5],ocean:[1,3.2],rock:[.3,1.9,2.5]},
 belt:.72,beltGrains:[1450,3400],wetRing:.24,dryRing:.12,giantRing:.61,capture:.16,
 nebula:.25,inside:.02,manualVariant:.35,
 moon:{
   toxicAir:[3,7],forestWater:[.33,.6],desertWater:[.06,.16],
   giant:[14,16,22,20,14,9,5],rock:[62,28,8,2],massScale:70,
   giantRadius:[.09,.75],rockRadius:[.09,.36],massFraction:.045,
   hill:.4,spacing:6,roche:1.16,ringEdge:5.4,inner:3.1,ecc:[.002,.021],inclination:3,
   offset:[.015,.15],maxOffset:6,habitat:.43,minMass:.048,air:[.82,1.34],
   minIceRadius:.18,minTitanRadius:.25,minToxicRadius:.29,iceTemp:225,subsurfaceTemp:210,
   titanTemp:120,lakeTemp:[65,108],safeBelts:.25,temperate:[275,312],
   iceDensity:.6,ironDensity:1.35,iceWater:.38,oceanWater:.78,iceShield:.001,
   hazeProfile:4,lakeProfile:11,idealTemp:289,tidalMax:32,tidalMin:.16,volcanic:12,belts:1.6,
   barren:{stone:5,crater:4,iron:2},frost:{icecap:6,stone:2,crater:3,iron:1},
   oceanWeight:7,volcanoWeight:10,titanWeight:4,lakesWeight:5,toxicWeight:3,
   living:{grove:4,pelagic:3,dune:2}
 },
 pulsarWet:.058,pulsarOrbit:[1.115,1.19],pulseAir:[1.23,1.48],field:[8,14],
 surface:{water:.03,pressure:[.09,6],temperature:[270,325]},
 beamAngle:.19,beamWidth:.08,beamGain:65,maxDose:.015,
 orbit:{
   solarRadius:SUN_KM*EARTH_SCENE/EARTH_KM,safety:18,giantSafety:20,
   rocheMargin:1.55,clearance:2.5,hill:9,
   hzInner:.93,hzOuter:1.37,first:.54,
   companionGap:9,companionFlux:.03,tidalMargin:3
 }
};
const ORBIT=WORLD_GEN.orbit;
function systemChoice(weights,random){
 const entries=Object.entries(weights);
 let n=random()*entries.reduce((sum,[,w])=>sum+Math.max(0,w),0);
 for(const [key,w] of entries)if((n-=Math.max(0,w))<0)return key;
 throw RangeError('Нужен хотя бы один положительный вес');
}
function rollNebula(random=Math.random){
 const chance=random();
 if(chance>=WORLD_GEN.nebula)return; // clear() already reset the sky
 skyInside.value=Number(chance<WORLD_GEN.inside);
 skySeed.value=random();
 skyStyle.value=1+Math.floor(random()*3);
}
function view(d){cam.th=.7;cam.ph=1.15;cam.t.set(0,0,0);cam.d=cam.dg=d;fol=null}
function clear(){
  Pilot.refocus();MatterBrush.clear();endNova();simClock.reset();particleVersion++;
  skyStyle.value=skyInside.value=skySeed.value=0;
  pgxStopWorker();pgx.slowLeft=0;pgxSpace.body.fill(null);pgxSpace.giants.length=0;
  // No packet survives a complete world switch. Drop references once,
  // before releasing individual render resources and cancelling grid jobs.
  if(vm==='surf')exitSurf();
  for(const f of packetPools){
    f.source.fill(null,0,f.count);f.owner.fill(null,0,f.count);
  }
  ENC.length=GS.length=FRG.used=0;nd=nde=0;TX.fill(-1);pgxTraceCenter.fill(null);CL.clear();
  const retired=B.splice(0);SR=[];
  for(const b of retired)rm(b,true);
  $('info').hidden=true;
}
// The Solar System retains catalog elements. Synthetic systems use the flux floor as well.
function habitableDistance(star){
 if(star.dk)return AU_SCENE*Math.sqrt(star.L)*(star.stable?1:1.12);
 const L=star.L>0?star.L:star.star[3]**2*(star.star[5]/5772)**4;
 // Small spectral correction for absorption of cooler stars' near-IR light.
 return AU_SCENE*Math.sqrt(L)*pgClamp((5772/star.star[5])**.16,.93,1.12);
}
function evolved(star){return !star.dk&&[4,7,8,9].includes(starType(star.star))}
function safePeri(star,o,catalog=false){
 const r=PGSC.auPerEarth*o.rE;
 const inner=star.stable?1.24*BH_OPTICS.outer/BH_OPTICS.critical:
   evolved(star)?ORBIT.giantSafety:ORBIT.safety;
 return Math.max(star.vr*inner,
   ORBIT.clearance*(star.vr+r),ORBIT.rocheMargin*stellarRoche(r,o.mE*3e-6,star),
   catalog?0:habitableDistance(star)*(evolved(star)?1:ORBIT.first));
}
function inZone(s,a,e){
 const hz=habitableDistance(s);
 return a*(1-e)>=hz*ORBIT.hzInner&&a*(1+e)<=hz*ORBIT.hzOuter;
}
// S-type systems. Add each companion on a wide circular orbit about the
// existing barycentre, leaving all relative states of inner bodies intact.
function companionLimit(host,other,d){
 return d/Math.max(ORBIT.companionGap,ORBIT.tidalMargin*Math.cbrt(3*other.m/host.m));
}
function companionDistance(host,other,extent){
 return extent+Math.max(extent/companionLimit(host,other,1),
   AU_SCENE*Math.sqrt(other.L/ORBIT.companionFlux),other.vr*ORBIT.safety);
}
function compactPreset(stable=false,m=stable?STABLE.mass:ST[10][1],range=rnd){
 return {name:stable?'Стабильная чёрная дыра':'Чёрная дыра',star:ST[10],stable,m,tilt:stable ? .045 : range(.02,.26)};
}
function addCompanion(s){
 const spec=Array.isArray(s)?{name:s[0],star:s}:s;
 if(!SR.length){
   const b=add(mk(spec));
   select(b);return b;
 }
 const host=SR[0],center=V3(),velocity=V3();
 let mass=0;
 for(const b of B){mass+=b.m;center.addScaledVector(b.pos,b.m);velocity.addScaledVector(b.vel,b.m)}
 center.divideScalar(mass);velocity.divideScalar(mass);
 let extent=habitableDistance(host)*ORBIT.hzOuter;
 for(const b of B){
   const el=b.par===host?elems(b,host):null;
   extent=Math.max(extent,b.pos.distanceTo(center)+b.vr,el&&el.a>0?el.a*(1+el.e)+host.pos.distanceTo(center):0);
 }
 const b=mk(spec);
 const d=companionDistance(host,b,extent);
 orb(b,{m:mass,pos:center,vel:velocity},d,0,0);
 add(b);zeroP(true);select(b);return b;
}
function placeAdded(o,a,e,inc){
 if(WORLD_TYPES[o.kind])worldProfile(o,o.kind);
 const host=SR[0];
 if(!host){const b=mk(o);orb(b,{m:0,pos:ZERO,vel:ZERO},a,e,inc);return select(add(b))}
 if(o.kind==='cryo'&&equilibrium(stellarFlux(host,a*a))+greenhouse(o)>135){
   a=habitableDistance(host)*rnd(12,18);e=Math.min(e,.06);
 }
 const wet=o.water>.03&&['rock','ocean'].includes(o.kind);
 if(wet){e=Math.min(e,.035);a=habitableDistance(host)*(o.special==='pulse'?rnd(...WORLD_GEN.pulsarOrbit):o.variant?rnd(...WORLD_TYPES[o.variant].orbit):1.08)}
 a=Math.max(a,safePeri(host,o)/(1-e));
 const m=o.mE*3e-6,occupied=[];
 for(const b of B)if(!b.star&&par(b)===host){
   const el=elems(b,host);
   if(el&&el.a>0)occupied.push({...el,mass:b.m,r:b.vr});
 }
 for(const p of occupied.sort((x,y)=>x.a-y.a)){
   const margin=ORBIT.hill*.5*Math.cbrt((m+p.mass)/(3*host.m));
   const gap=p.r+PGSC.auPerEarth*o.rE;
   if(a*(1+e)+Math.max(gap,margin*(a+p.a))<p.a*(1-p.e))break;
   a=Math.max(separatedOrbit(a,e,m,p,host,ORBIT.hill),(p.a*(1+p.e)+gap)/(1-e));
 }
 if(!isFinite(a)||o.special==='pulse'&&!pulseSafe(o,host,a,e,inc)||wet&&(o.variant?a>habitableDistance(host)*WORLD_TYPES[o.variant].orbit[1]*1.12:!inZone(host,a,e))||SR.some(s=>s!==host&&a*(1+e)>companionLimit(host,s,host.pos.distanceTo(s.pos))))
   return say('Нет свободной устойчивой орбиты для этой планеты.');
 const b=mk(o);orb(b,host,a,e,inc);select(add(b));
}
function solar(){clear();const sun=add(mk({name:'Sun',star:ST[2]}));
// PL uses AU, MN uses kilometres. Neither table stores scene lengths.
for(const p of [...PL,['Ceres','airless',.0737,.000157,0,0,2.77,.076,10.6,.07],
 ['Vesta','airless',.0413,.0000434,0,0,2.361,.089,7.14,.47],
 ['Pluto','airless',.1865,.00218,0,.00001,39.48,.249,17.16,2.14]]){const o={name:p[0],kind:p[1],rE:p[2],mE:p[3],water:p[4],atm:p[5],tilt:p[9],fx:1,gg:p[0]=='Jupiter'?0:1,hu:p[0]=='Neptune'?.08:0,mono:p[0]=='Venus',vl:p[0]=='Venus'?false:null};if(p[0]=='Earth'||p[0]=='Jupiter'||p[0]=='Saturn')o.tv=0;if(p[0]=='Mars')o.tv=1;const b=mk(o);orb(b,sun,Math.max(p[6]*AU_SCENE,safePeri(sun,o,true)/(1-p[7])),p[7],p[8]);add(b);
for(const m of MN[p[0]]||[]){const q=mk({name:m[0],kind:m[1],rE:m[2],mE:m[3],water:m[4],atm:m[5],fx:1,hu:0,mono:m[0]=='Titan'});const j=['Io','Europa','Ganymede'].indexOf(q.name);
 if(j>=0){
   // λ1 - 3λ2 + 2λ3 = π. The same catalogue mechanism as for the shepherds.
   const days=1.769137786*2**j,n=pgTau*365.25/days;
   q.rail={host:b,days,n,a:Math.cbrt(G*(b.m+q.m)/(n*n))/b.vr,lon:[0,Math.PI/3,Math.PI][j],
     ecc:[.0041,.0094,.0013][j],mass:b.m,radius:b.vr};
   q.par=b;q.mesh.rotation.z=q.tilt=b.tilt;railStep(q,0);
 }else{
   orb(q,b,m[6]*EARTH_SCENE/EARTH_KM,m[7]??.01,m[8]??1.5);
   if(['Saturn','Uranus','Pluto','Jupiter'].includes(b.name)){
     q.pos.sub(b.pos).applyAxisAngle(pgxZ,b.tilt).add(b.pos);
     q.vel.sub(b.vel).applyAxisAngle(pgxZ,b.tilt).add(b.vel);
     q.mesh.rotation.z=q.tilt=b.tilt;
   }
 }
 add(q);q.par=b}
if(p[0]==='Saturn'){
  addShepherds(b);
  const innerMoons=[['Мимас',.0311,6.3e-6,3.083]];
  for(const [name,rE,mE,a] of innerMoons){
    const q=mk({name,kind:'airless',rE,mE,water:.7,atm:0,fx:1});
    orb(q,b,a*b.vr,.006,.12);
    q.pos.sub(b.pos).applyAxisAngle(pgxZ,b.tilt).add(b.pos);
    q.vel.sub(b.vel).applyAxisAngle(pgxZ,b.tilt).add(b.vel);
    add(q);
  }
}
if(p[0]==='Saturn'||p[0]==='Jupiter'||p[0]==='Uranus')mkRing(b);
if(p[0]==='Neptune')pgxSeedRing(b,undefined,'auto','capture');
}
zeroP();
const jupiterA=5.2,inner=2.15,outer=3.45;
const gaps=[4,3,2.5,2].map(r=>(jupiterA/r**(2/3)-inner)/(outer-inner));
belt(inner*AU_SCENE,outer*AU_SCENE,MOB?3100:6900,sun,gaps);
view(10*AU_SCENE);
 // A later reset bypasses the opening screen. Warm the four small previews here too.
 for(const b of B)if(b.belts)Observatory.request(b);
}
function rndP(k,random=Math.random){
 const g=WORLD_GEN,range=(a,b)=>a+random()*(b-a);
 k=k||systemChoice(g.manual,random);
 const [lo,hi,max]=g.radii[k]||g.radii.rock;
 let rE=range(lo,k==='gas'&&random()<g.largeGas?max:hi),mE,w=0,atm=1;
 if(k==='gas')mE=rE*rE*2.5;
 else if(k==='ice')mE=.9*rE*rE;
 else if(k==='ocean'){mE=.9*rE**3;w=range(.9,1)}
 else{
   if(random()<g.superEarth)rE=range(hi,max);
   mE=rE**3.7;
   if(k==='rock')w=random()<g.waterChance?range(.05,1):0;
   if(k==='airless')atm=0;
 }
 const names=['Aster','Nyx','Kora','Vela','Thule','Orin','Zeph','Lyra','Tamsin'];
 return {name:names[random()*names.length|0]+'-'+(random()*90+10|0),kind:k,rE,mE,water:w,atm,deriveAir:k==='rock'||k==='ocean'};
}
function separatedOrbit(a,e,m,previous,host,hillRadii){
 if(!previous)return a;
 const hill=Math.cbrt((m+previous.mass)/(3*host.m))*hillRadii*.5;
 if(hill>=1-e)return Infinity;
 return Math.max(a,previous.a*(1+previous.e+hill)/(1-e-hill));
}
// Название, описание, базовый материал, грунт, жидкость, возвышенности, небо.
const MOON_TYPES={
 stone:['Каменная луна','Базальтовые равнины без атмосферы','airless','#665c56','#373234','#c4b8a8','#605858'],
 crater:['Кратерная луна','Светлые выбросы вокруг ударных бассейнов','airless','#928779','#55483b','#fff1d2','#ad9e88'],
 iron:['Железная луна','Плотное ядро и богатая железом кора','airless','#774438','#301e22','#c58464','#864234'],
 icecap:['Ледяная луна','Холодная кора из водяного льда','rock','#96b4d2','#294575','#e7faff','#96c6ef'],
 underice:['Подлёдный океан','Приливы поддерживают воду под ледяной корой','rock','#699da1','#12334f','#d4fff8','#8ee4ed'],
 io:['Вулканическая луна','Приливные деформации нагревают серные разломы','rock','#ca7e23','#761e0a','#fff387','#fa6126'],
 haze:['Мглистая луна','Азотно-метановая дымка и тёмные дюны','cryo','#b47225','#463228','#ffdf85','#faa741'],
 lakes:['Метановые озёра','Углеводородные озёра в полярных впадинах','cryo','#977760','#062f42','#ecbf95','#e7b565'],
 toxic:['Едкая луна','Плотная горячая газовая оболочка','rock','#918e43','#53642b','#d3e396','#d7ec6b'],
 grove:['Лесная луна','Влажные материки и прибрежная растительность','rock','#28633b','#125380','#81a65d','#93e8dc'],
 pelagic:['Океаническая луна','Рифы и мелководья среди островов','rock','#3e967f','#064c95','#e6ce93','#71ceff'],
 dune:['Луна оазисов','Солёные озёра среди охристых дюн','rock','#bb732f','#208488','#ffda96','#edbc8c'],
 pulse:['Авроральный мир','Плотная азотно-кислородная атмосфера удерживает тепло. Магнитное поле ослабляет поток частиц пульсара','rock','#37436c','#095978','#ba88cf','#9169ff']
};
function pulseClimate(o,range){
 const g=WORLD_GEN;
 o.special='pulse';o.atm=range(...g.pulseAir);
 o.magnetic=range(...g.field);o.deriveAir=false;
}
function pulseSafe(o,star,a,e,inc){
 const g=WORLD_GEN,latitude=inc*Math.PI/180;
 if(latitude+g.beamAngle+g.beamWidth>=Math.PI/2)return false;
 const b={...o,m:o.mE*3e-6};
 return [a*(1-e),a*(1+e)].every(r=>{
   const dose=surfaceDose(b,compactFlux(star,r*r,latitude),0).dose;
   return surfaceHabitat(b,surfaceTarget(b,stellarFlux(star,r*r)),dose);
 });
}
function populateMoons(p,star,budget,random,range,choose){
 const g=WORLD_GEN,c=g.moon,b=p.o,giant=!!b.magnetosphere;
 const hill=p.a*(1-p.e)*Math.cbrt(p.mass/(3*star.m));
 const max=giant?Math.ceil((c.giant.length-1)*Math.min(1,Math.cbrt(b.mE/c.massScale))):c.rock.length-1;
 const count=Math.min(budget,max,+choose(giant?c.giant:c.rock));
 const base=equilibrium(stellarFlux(star,p.a*p.a));
 for(let j=0;j<count;j++){
   const rE=Math.min(giant?range(...c.giantRadius):b.rE*range(...c.rockRadius),Math.cbrt(b.mE*c.massFraction/c.ironDensity));
   const e=range(...c.ecc),r=rE*EARTH_SCENE;
   // Берём нижнюю границу плотности до выбора состава луны.
   const roche=c.roche*2.44*r*Math.cbrt(b.mE/(c.iceDensity*rE**3));
   const inner=Math.max((p.ring?c.ringEdge:c.inner)*p.vr+r,roche)/(1-e),outer=c.hill*hill/(1+e);
   if(inner>=outer)break;
   const start=inner+Math.min(c.maxOffset*p.vr,(outer-inner)*range(...c.offset));
   const a=separatedOrbit(start,e,c.ironDensity*rE**3*3e-6,p.moons.at(-1),{m:p.mass},c.spacing);
   if(!(a<outer))continue;
   const d=a/p.vr;
   // Игровая оценка нагрева в К и захваченных частиц в радиационных поясах.
   const heat=Math.min(c.tidalMax,8*(e/.012)**2*(rE/.35)**3*(b.mE/b.rE**3/.25)**2.5*(6/d)**7.5);
   const belts=giant?c.belts*(4/d)**4:0;
   const weights={...(base<c.iceTemp?c.frost:c.barren)};
   if(base<c.subsurfaceTemp&&heat>c.tidalMin&&heat<c.volcanic&&rE>c.minIceRadius)weights.underice=c.oceanWeight;
   if(heat>=c.volcanic)weights.io=c.volcanoWeight;
   if(rE>c.minTitanRadius&&base<c.titanTemp){
     weights.haze=c.titanWeight;
     if(base>c.lakeTemp[0]&&base<c.lakeTemp[1])weights.lakes=c.lakesWeight;
   }
   if(base>c.iceTemp&&rE>c.minToxicRadius)weights.toxic=c.toxicWeight;
   let key=choose(weights);
   const psr=isPulsar(star.star);
   if(inZone(star,p.a,p.e)&&rE**3>=c.minMass&&heat<c.volcanic&&belts<c.safeBelts&&random()<c.habitat){
     const air=range(...c.air),temp=base+heat+(psr?33*g.pulseAir[0]:33*air);
     if(temp>c.temperate[0]&&temp<c.temperate[1])key=choose(c.living);
   }
   const ice=['icecap','underice','haze','lakes'].includes(key);
   const density=ice?c.iceDensity:key==='iron'?c.ironDensity:1;
   const o={name:b.name+' '+(j+1),special:key,kind:MOON_TYPES[key][2],rE,mE:density*rE**3,
     atm:0,water:0,tidalHeat:heat};
   if(key==='haze'||key==='lakes'){
     o.titanProfile=key==='haze'?c.hazeProfile:c.lakeProfile;o.atm=TITAN_PROFILES[o.titanProfile].pressure;
   }else if(ice)o.water=key==='underice'?c.oceanWater:c.iceWater;
   if(key==='toxic')o.atm=range(...c.toxicAir);
   if(c.living[key]){
     if(key==='pelagic')worldProfile(o,'azure',range);
     else o.water=range(...(key==='grove'?c.forestWater:c.desertWater));
     o.deriveAir=false;o.magnetic=range(...g.field);
     o.atm=pgClamp((c.idealTemp-base-heat)/33,...c.air);
     if(psr){o.atm=range(...g.pulseAir);o.pulseMoon=true}
   }
   if(o.pulseMoon&&!pulseSafe(o,star,p.a,p.e+a*(1+e)/p.a,p.i+c.inclination))continue;
   p.moons.push(planBody(o,a,e,range(0,c.inclination),range));
 }
}
// План орбит не создаёт объекты Three.js и не меняет текущую сцену.
function systemPlan(seed,forced){
 const g=WORLD_GEN,random=SurveyField.random(hs(String(seed)+'|system'));
 const range=(a,b)=>a+(b-a)*random(),choose=w=>systemChoice(w,random);
 const key=forced??choose(g.hosts),stable=key==='stable',dk=stable||key==='hole';
 let spec;
 if(dk){
   const m=stable?range(...g.stableMass):+choose(g.holeMass);
   spec=compactPreset(stable,m,range);
 }else{
   const model=stellarModels[key],j=random()<g.lowerRadius?3:4;
   const s=Array.isArray(key)?key:starModel(+key,range(model[j][0],model[j+1][0]));
   spec={star:s,name:s[0]};
 }
 spec.systemSeed=String(seed);
 const s=spec.star,star={...spec,dk,m:spec.m||s[1],L:s[2],vr:s[3]*ORBIT.solarRadius};
 if(dk)compactScale(star,star.m);
 const psr=isPulsar(s),hz=habitableDistance(star),giant=evolved(star);
 const planets=[],count=Math.min(+choose(g.counts),g.maxBodies-1);
 const target=psr?random()<g.pulsarWet:!giant&&random()<g.aim;
 const band=psr?g.pulsarOrbit:g.wetOrbit;
 const focus=hz*range(...band);
 let a=target?focus:hz*range(...(random()<g.coldStart?g.coldRange:g.start));
 // При наличии места оставляем внутреннюю орбиту перед умеренной зоной.
 if(target&&count>1&&random()<g.innerChance)a=hz*range(...g.innerRange);
 let rings=0;
 const prefix=(psr?'PSR-':dk?'BH-':'K-')+Math.floor(range(100,1000));
 for(let i=0;i<count;i++){
   const prev=planets.at(-1),d=a/hz;
   const wet=psr?target&&a===focus:!giant&&d>=g.wetBand[0]&&d<=g.wetBand[1]&&random()<g.wet;
   const cold=!psr&&!wet&&d>g.coldBand[0]&&d<g.coldBand[1]&&random()<g.solvent;
   const kind=wet||cold?'rock':choose(d<g.snow?g.warm:g.outer);
   const o=rndP(kind,random),e=range(...(wet||cold?g.quiet:g.ecc));
   o.name=prefix+String.fromCharCode(98+i);o.water=0;
   if(wet||cold){
     const type=psr?'azure':cold?choose(g.solvents):random()<g.marine?oceanKeys[random()*oceanKeys.length|0]:choose(g.wetTypes);
     o.rE=range(...g.wetRadius);o.mE=o.rE**3;o.water=range(...g.seas);
     worldProfile(o,type,range);
     if(!psr)a=hz*range(...(WORLD_TYPES[type]?.orbit||band));
     if(wet){
       o.deriveAir=false;o.atm=type==='brine'?.055:range(...g.wetPressure);
       if(dk)o.magnetic=range(...g.field);
       if(psr)pulseClimate(o,range);
     }
   }else if(psr&&kind==='rock'){o.deriveAir=false;o.atm=range(...g.dustAir)}
   if(kind==='gas'||kind==='ice'){
     o.mE=Math.min(o.mE,star.m*g.gasLimit/3e-6);
     o.rE=Math.min(o.rE,Math.sqrt(o.mE/(kind==='gas'?2.5:.9)));
     o.magnetosphere=range(...g.magnetosphere);
   }
   const mass=o.mE*3e-6;
   a=separatedOrbit(Math.max(a,safePeri(star,o)/(1-e)),e,mass,prev,star,ORBIT.hill);
   if(!Number.isFinite(a)||a*(1+e)>g.maxAU*AU_SCENE)break;
   if(wet&&(!inZone(star,a,e)||psr&&a!==focus)||cold&&a>hz*g.coldBand[1]){
     for(const k of ['variant','solution','freeze','hydrogen','magnetic','special','tl','tls'])delete o[k];
     o.water=0;o.atm=range(...g.dustAir);o.deriveAir=false;
   }
   titanClimate(o,star,a);
   const inc=range(0,g.inclination);
   if(o.special==='pulse'&&!pulseSafe(o,star,a,e,inc)){
     delete o.special;delete o.variant;delete o.magnetic;
     o.water=0;o.atm=range(...g.dustAir);
   }
   const p=planBody(o,a,e,inc,range);
   p.moons=[];
   const chance=o.magnetosphere?g.giantRing:o.water>0?g.wetRing:g.dryRing;
   const hill=a*(1-e)*Math.cbrt(mass/(3*star.m));
   if(rings<g.maxRings&&hill*g.moon.hill>g.moon.ringEdge*p.vr&&random()<chance){
     p.ring=random()<g.capture?'capture':'primordial';rings++;
   }
   planets.push(p);
   const gap=random()<g.resonance?g.periods[random()*g.periods.length|0]**(2/3):range(...g.gap);
   a=target&&a<focus&&i===0?focus:a*gap;
 }
 let budget=g.maxBodies-planets.length-1;
 for(const p of planets){
   populateMoons(p,star,budget,random,range,choose);
   budget-=p.moons.length;
 }
 return {spec,star,planets,belt:!!planets.length&&random()<g.belt};
}
function planBody(o,a,e,i,range){
 o.sd=range(0,50);o.tilt??=range(0,.5);
 return {o,a,e,i,phase:[range(0,2*Math.PI),range(0,2*Math.PI)],mass:o.mE*3e-6,vr:o.rE*EARTH_SCENE};
}
function stellarPlanet(parent,p){
 const b=mk(p.o);
 orb(b,parent,p.a,p.e,p.i,p.phase);add(b);
 if(p.ring)pgxSeedRing(b,undefined,'auto',p.ring);
 for(const moon of p.moons||[])stellarPlanet(b,moon);
 return b;
}
function generateStellarSystem(s,seed=Math.floor(Math.random()*4294967296)){
 const plan=systemPlan(seed,s);
 clear();rollNebula(SurveyField.random(hs(seed+'|sky')));
 const star=add(mk(plan.spec));
 for(const p of plan.planets)stellarPlanet(star,p);
 zeroP(true);
 const last=plan.planets.at(-1),outer=plan.belt?systemBelt(star,plan.planets):0;
 view(Math.max(last?last.a*(1+last.e)*1.48:star.vr*12,outer*1.28,.25*AU_SCENE));
 return star;
}
function rand(seed){
 return generateStellarSystem(undefined,typeof seed==='string'||typeof seed==='number'?seed:undefined);
}
// Проверка начальных условий. Не запускает симуляцию и не очищает сцену.
function surfaceHabitat(b,T,dose){
 const c=WORLD_GEN.surface;
 return b.kind==='rock'&&!b.solution&&!b.hydrogen&&b.water>c.water&&
   b.atm>c.pressure[0]&&b.atm<c.pressure[1]&&T>=Math.max(c.temperature[0],b.freeze||273)&&
   T<c.temperature[1]&&dose<=WORLD_GEN.maxDose;
}
function systemStats(n=1000,start=0){
 if(!Number.isSafeInteger(n)||n<1||!Number.isSafeInteger(start)||!Number.isSafeInteger(start+n))throw RangeError('Нужны целые значения N > 0 и seed');
 const t={systems:n,empty:0,single:0,planets:0,habitable:0,moons:0,habitableMoons:0,underIce:0,
   blackHoles:0,stable:0,pulsars:0,pulsarPlanets:0,pulsarWet:0,maxBodies:0};
 for(let i=0;i<n;i++){
   const {star,planets}=systemPlan(start+i),psr=isPulsar(star.star);
   if(star.dk)t.blackHoles++;
   if(star.stable)t.stable++;
   if(psr){t.pulsars++;t.pulsarPlanets+=planets.length}
   if(!planets.length)t.empty++;
   if(planets.length===1)t.single++;
   t.planets+=planets.length;
   let bodies=1+planets.length;
   star.pos=V3();star.vel=V3();
   function inspect(q,parent){
     const o=q.o;
     o.m=q.mass;o.pos=V3();o.vel=V3();
     orb(o,parent,q.a,q.e,q.i,q.phase);
     const d2=o.pos.lengthSq(),flux=stellarFlux(star,d2);
     if(o.deriveAir&&o.atm>0)o.atm=o.variant==='brine'?.055:AirColumn.inventory(o,flux);
     const T=surfaceTarget(o,flux);
     const r=parent.magnetosphere?q.a*(1-q.e)/(parent.rE*EARTH_SCENE):Infinity;
     const shield=(parent.magnetosphere||0)*(1-sstep(2.5,8,r));
     const dose=surfaceDose(o,compactFlux(star,d2,Math.asin(Math.min(1,Math.abs(o.pos.y)/Math.sqrt(d2))))+
       WORLD_GEN.moon.belts*(4/r)**4,shield).dose;
     if(![q.a,o.m,T,dose,o.atm].every(Number.isFinite))throw Error('Ошибка расчёта, seed '+(start+i));
     return surfaceHabitat(o,T,dose);
   }
   for(const p of planets){
     if(inspect(p,star)){t.habitable++;if(psr)t.pulsarWet++}
     for(const m of p.moons){
       bodies++;t.moons++;
       if(inspect(m,p.o))t.habitableMoons++;
       if(m.o.special==='underice')t.underIce++;
     }
   }
   t.maxBodies=Math.max(t.maxBodies,bodies);
 }
 t.habitablePct=+(100*t.habitable/Math.max(1,t.planets)).toFixed(3);
 console.table(t);
 return t;
}
function systemBelt(star,planets){
 let best=null,score=0;
 for(let i=1;i<planets.length;i++){
   const left=planets[i-1],right=planets[i];
   const lo=left.a*(1+left.e+4*Math.cbrt(left.mass/(3*star.m)));
   const hi=right.a*(1-right.e-4*Math.cbrt(right.mass/(3*star.m)));
   const relative=(hi-lo)/Math.sqrt(lo*hi);
   if(relative>score){best=[lo,hi];score=relative}
 }
 const last=planets.at(-1);
 const bounds=score>.10?best:[last.a*1.35,last.a*1.68];
 belt(...bounds,WORLD_GEN.beltGrains[+!MOB],star,undefined,SurveyField.random(hs(star.systemSeed+'|belt')));
 return bounds[1];
}
function mainStar(){return SR.reduce((a,b)=>!a||b.m>a.m?b:a,null)}
function make(o,a,e,inc){
 if($('rep').checked&&sel&&(o.star||!sel.star))return replaceBody(sel,o);
 return o.star?addCompanion(o):placeAdded(o,a,e,inc);
}
// Uniformly scale a family of Kepler orbits. Multiplying relative velocity
// by sqrt(mu_new / mu_old / scale) preserves phase, inclination and e.
// Satellite orbits and ring particles only receive their planet's translation.
function adjustStellarOrbits(old,host,prior){
 const center={pos:old.pos,vel:old.vel,m:prior.m};
 const planets=B.filter(b=>!b.star&&b.par===old);
 let scale=prior.L>0?Math.sqrt(host.L/prior.L):1;
 const orbits=new Map(),moves=new Map();
 for(const b of planets){
   const el=elems(b,center);
   if(!el||el.a<=0)continue;
   orbits.set(b,el);
   scale=Math.max(scale,safePeri(host,b,!!old.star)/(el.a*(1-el.e)));
 }
 // Even for a change to a compact star, leave bound satellites inside
 // the host planet's Hill sphere. Restore the original distances on reset.
 for(const moon of B){
   const b=moon.par,el=orbits.get(b);
   if(!el)continue;
   const sat=elems(moon,b);
   if(!(sat?.a>0))continue;
   const hill=el.a*(1-el.e)*Math.cbrt(b.m/(3*host.m));
   scale=Math.max(scale,sat.a*(1+sat.e)/(.49*hill));
 }
 for(const b of planets){
   b.par=host;b.rail=null;b.assignedOrbit=true;
   const el=orbits.get(b);if(!el)continue;
   const factor=Math.sqrt((host.m+b.m)/(prior.m+b.m)/scale);
   const dp=b.pos.clone().sub(center.pos).multiplyScalar(scale-1);
   const dv=b.vel.clone().sub(center.vel).multiplyScalar(factor-1);
   moves.set(b,{dp,dv});
   b.ti*=scale/factor;
   if(!b.ln)continue;
   const attr=b.ln.geometry.attributes.position;
   for(let j=0;j<attr.array.length;j++)attr.array[j]*=scale;
   attr.needsUpdate=true;
 }
 // A primary's distant companions should keep their separation from the planets.
 if(old===SR[0]){
   let extent=habitableDistance(host)*ORBIT.hzOuter;
   for(const el of orbits.values())extent=Math.max(extent,scale*el.a*(1+el.e));
   for(const c of SR.slice(1)){
     const d=Math.max(1e-12,c.pos.distanceTo(center.pos));
     const gap=Math.max(scale,companionDistance(host,c,extent)/d);
     const factor=Math.sqrt((host.m+c.m)/(prior.m+c.m)/gap);
     moves.set(c,{dp:c.pos.clone().sub(center.pos).multiplyScalar(gap-1),
       dv:c.vel.clone().sub(center.vel).multiplyScalar(factor-1)});
   }
 }else if(SR.length){
   // A companion may itself be replaced by a much brighter, larger star.
   const primary=SR[0];
   let extent=habitableDistance(primary)*ORBIT.hzOuter;
   for(const b of B)if(b.par===primary){
     const el=elems(b,primary);
     if(el?.a>0)extent=Math.max(extent,el.a*(1+el.e));
   }
   const radial=host.pos.clone().sub(primary.pos),d=radial.length();
   if(d<1e-12)radial.set(1,0,0);else radial.divideScalar(d);
   // A promoted moon or planet becomes a wide stellar companion. Its
   // original velocity may have been relative to a different parent.
   let family=0;
   for(const el of orbits.values())family=Math.max(family,scale*el.a*(1+el.e));
   for(const other of SR)if(other!==primary&&other!==old)
     extent=Math.max(extent,other.pos.distanceTo(primary.pos)+other.vr);
   const target=Math.max(d,companionDistance(primary,host,extent),family/companionLimit(host,primary,1));
   const dp=primary.pos.clone().addScaledVector(radial,target).sub(host.pos);
   const dv=host.vel.clone().sub(primary.vel);
   if(!old.star){
     const tangent=dv.clone().addScaledVector(radial,-dv.dot(radial));
     if(tangent.lengthSq()<1e-18)tangent.crossVectors(Math.abs(radial.y)>.9?V3(1,0,0):V3(0,1,0),radial);
     dv.negate().addScaledVector(tangent.normalize(),Math.sqrt(G*(primary.m+host.m)/target));
   }else dv.multiplyScalar(Math.sqrt((primary.m+host.m)*d/((primary.m+prior.m)*target))-1);
   host.pos.add(dp);host.vel.add(dv);
   if(host.grp)host.grp.position.copy(host.pos);
   for(const move of moves.values()){move.dp.add(dp);move.dv.add(dv)}
 }
 for(const b of B){
   if(b===old||moves.has(b))continue;
   let p=b.par;
   for(let j=0;p&&p!==old&&!moves.has(p)&&j<B.length;j++)p=p.par;
   if(moves.has(p))moves.set(b,moves.get(p));
 }
 for(const [b,{dp,dv}] of moves){
   b.pos.add(dp);b.vel.add(dv);b.grp.position.copy(b.pos);
   if(b.flight)b.flight.drift.setScalar(0);
 }
 const p=V3(),v=V3(),speedFactor=Math.sqrt(host.m/prior.m/scale);
 for(const f of [pgxDust,FRG])for(let i=0;i<f.count;i++){
   const shift=moves.get(f.owner[i]),k=3*i;
   if(shift){
     p.fromArray(f.p,k).add(shift.dp).toArray(f.p,k);
     v.fromArray(f.v,k).add(shift.dv).toArray(f.v,k);
   }else if(old===SR[0]&&f.dust&&!f.owner[i]&&!DE[i]&&DK[i]<0){
     p.fromArray(f.p,k).sub(center.pos).multiplyScalar(scale).add(center.pos).toArray(f.p,k);
     v.fromArray(f.v,k).sub(center.vel).multiplyScalar(speedFactor).add(center.vel).toArray(f.v,k);
   }
 }
 nextAudit=0;
}
