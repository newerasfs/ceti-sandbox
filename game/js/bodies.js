/* js/bodies.js - Body factory and bookkeeping: mk, parent search, temperature, classification, uniforms safety, look, add/remove
 * Defines: hs, mk, par, tgt, thInit, thT, phiE, heatK, CLE, CLH, CLBI, clBand, cls, UF, UAL, _te, ensureU, thermoErr, climatePalette, add, rm
 * Needs:   state.js, data.js, shaders-planet.js (used at call time)
 * (classic script: top-level const/let/function are shared globals across all js/*.js)
 */
const hs=n=>[...n].reduce((a,c)=>(a*31+c.charCodeAt(0))>>>0,7);
const planetPointQuad=new T.PlaneGeometry(1,1);
function planetPoint(radius){
 const point=new T.Mesh(planetPointQuad,spaceMaterial({
   depthWrite:false,transparent:true,blending:T.AdditiveBlending,
   uniforms:{radius:{value:radius},width:{value:4},signal:{value:0},tint:{value:new T.Color()},
     viewport:{value:new T.Vector2()}},
   vertexShader:`
   varying vec2 shape;
   uniform float radius,width;
   uniform vec2 viewport;
   void main(){
     shape=position.xy*2.;
     vec4 view=modelViewMatrix*vec4(0.,0.,0.,1.);
     // Keep the spot on the visual axis and test it at the front limb.
     view.xyz*=1.-min(.42,radius/max(1.e-12,-view.z));
     gl_Position=projectionMatrix*view;
     gl_Position.xy+=shape*width*gl_Position.w/viewport;
   }`,
   fragmentShader:`
   varying vec2 shape;
   uniform float signal;
   uniform vec3 tint;
   void main(){
     float r2=dot(shape,shape);
     float core=exp(-19.*r2);
     float halo=.23*exp(-5.3*r2);
     float support=1.-smoothstep(.69,1.,r2);
     vec3 light=mix(tint,vec3(1.),.58)*core+tint*halo;
     gl_FragColor=vec4(light*signal,support);
   }`
 }));
 point.frustumCulled=false;point.renderOrder=4;point.visible=false;
 return point;
}
// Axial sheets are attached to fixed sites in planet coordinates.
// A shared geometry is reused across all frozen moons and LODs.
const plumeStrip=new T.PlaneGeometry(2,1,1,6).translate(0,.5,0);
const plumeVS=`
 varying vec2 plume;
 varying float sunlight;
 uniform vec3 uL;
 void main(){
   vec3 axis=normalize(modelViewMatrix[1].xyz);
   vec3 eye=modelViewMatrix[3].xyz;
   vec3 across=normalize(cross(axis,normalize(eye))+vec3(.00001));
   float r=length(modelViewMatrix[0].xyz),h=position.y;
   plume=position.xy;sunlight=dot(normalize(modelMatrix[1].xyz),uL);
   vec3 p=eye+r*(axis*(h-.10)+across*position.x*(.082+.59*h));
   gl_Position=projectionMatrix*vec4(p,1.);
 }`;
const plumeFS=`
 varying vec2 plume;
 varying float sunlight;
 uniform float tm,activity;
 ${NZ}
 void main(){
   float z=plume.y,x=plume.x;
   float vapor=fb(vec3(x*3.,z*6.-tm*.87,sd));
   float pulse=.68+.3*sin(sd+tm*.93-3.*z);
   float density=exp(-5.*x*x)*(1.-smoothstep(.15,1.,z))*(.12+vapor)*pulse;
   vec3 tint=mix(vec3(.15,.43,.65),vec3(.78,.93,1.),smoothstep(-.4,.51,sunlight));
   gl_FragColor=vec4(tint,activity*density);
 }`;
function updatePlumes(b,px){
 const u=b.u;
 const f=u.world.value.y;
 const strength=sstep(38,113,px)*(b.solution?.45+.55*f:sstep(.15,.73,f))*(1-sstep(b.freeze-4||210,b.freeze+43||259,b.T));
 if(!strength||b.kind==='cryo'||!b.pg||b.water<.04||PGK.debug){
   if(b.plumes)b.plumes.visible=false;
   return;
 }
 if(!b.plumes){
   const group=b.plumes=new T.Group();
   b.mesh.add(group);
   for(let j=0;j<(MOB?3:6);j++){
     const a=u.sd.value*.84+j*2.39996;
     const normal=V3(Math.cos(a),(j%2?1:-1)*(.18+.21*j),Math.sin(a)).normalize();
     const m=new T.Mesh(plumeStrip,spaceMaterial({
       vertexShader:plumeVS,fragmentShader:plumeFS,transparent:true,side:T.DoubleSide,depthWrite:false,
       uniforms:{field:u.field,uL:u.uL,sd:{value:a},tm:TU,activity:{value:0}}
     }));
     m.position.copy(normal);
     m.quaternion.setFromUnitVectors(V3(0,1,0),normal);
     m.scale.setScalar(.059+.053*Math.sin(a)**2);
     group.add(m);
   }
 }
 b.plumes.visible=true;
 for(const plume of b.plumes.children){
   plume.renderOrder=b.cm.renderOrder+1;
   plume.material.uniforms.activity.value=strength;
 }
}

// Atmosphere and surface traits are stable across grid refinement and
// temperature changes. Distinct hash streams keep colour and relief independent.
// Special terrestrial worlds retain the normal rock mass, collision and sea solver.
// Liquidus anchors (K, NH3 mass fraction). Linear interpolation is
// intended for the water-rich branch through the 176 K eutectic.
const oceanChemistry={
 mixed:{fraction:.23,ior:1.342,attenuation:14,deep:0x154554,shelf:0x649388},
 ammonia:{fraction:.325,ior:1.35,attenuation:9,deep:0x244651,shelf:0x729989}
};
function liquidus(x){
 const curve=[[0,273.15],[.1,258],[.2,239],[.25,220],[.30,195],[.326,176],[1,195.4]];
 for(let i=1;i<curve.length;i++){
   const [a,t]=curve[i-1],[b,z]=curve[i];if(x<=b)return t+(z-t)*(x-a)/(b-a);
 }
 return 195.4;
}
const WORLD_TYPES={
 locked:{label:'Приливный мир',water:[.22,.46],atm:[.55,1.3],orbit:[.99,1.16],freeze:273},
 beltsea:{label:'Экваториальный океан',water:[.29,.53],atm:[.65,1.2],orbit:[1.02,1.21],freeze:273},
 brine:{label:'Солёные озёра',water:[.09,.32],atm:[.025,.075],orbit:[.96,1.05],freeze:238},
 mixed:{label:'Водно-аммиачный мир',water:[.36,.74],atm:[.45,1.4],orbit:[1.62,2.25],freeze:180},
 ammonia:{label:'Аммиачный океан с островом',water:[.93,.978],atm:[.9,1.65],orbit:[1.96,2.2],freeze:195}
};
// Ocean colour, shelf pigment, exposed rock, basin shape and biological niche.
// Niche 1 = sunlit water, 2 = shallow mats, 3 = dark depths, 4 = mineral springs.
const OCEAN_TYPES={
 azure:['Лазурные атоллы','Карбонатные мелководья и кольцевые рифы','Морская вода, карбонаты','Рифовые фотосинтетики',2,1,.74,.87,270,'#087cca','#62f8f6','#b19a65'],
 scarlet:['Багряные солончаки','Каскады солёных озёр и белые берега','Рассол NaCl и MgCl₂','Галофилы с красными пигментами',2,2,.42,.64,250,'#b20f29','#ff705a','#e4c59f'],
 olive:['Оливковые мелководья','Затопленные равнины и ветвящиеся протоки','Вода, ил и фосфаты','Оливковый фитопланктон',1,3,.54,.73,271,'#737917','#c6ce52','#615337'],
 purple:['Пурпурные рифты','Глубокие моря в тектонических разломах','Бескислородная вода с H₂S','Пурпурные серные бактерии',1,4,.46,.66,269,'#692493','#f360c8','#54455b'],
 copper:['Медные архипелаги','Вулканические цепи и минеральные источники','Кислая вода с солями меди','Кислотоустойчивые хемотрофы',4,5,.65,.82,263,'#00877a','#62ffe0','#a85228'],
 saffron:['Янтарные кальдеры','Впадины с серными отложениями','Сульфатные озёра с взвесью серы','Сероокисляющие микробы',4,6,.37,.59,265,'#bb5908','#ffd537','#605040'],
 indigo:['Индиговые бездны','Глубоководные желоба и узкие хребты','Прозрачная морская вода','Метанотрофы у донных источников',3,7,.79,.92,270,'#212884','#687bff','#57556e'],
 jade:['Нефритовые дельты','Разветвлённые берега и зелёные отмели','Щелочная вода с карбонатами','Маты цианобактерий',2,8,.51,.69,268,'#087547','#48eb91','#8d703d'],
 rose:['Розовые лагуны','Лагуны между грядами соляных куполов','Концентрированный хлоридный рассол','Водоросли с каротиноидами',1,9,.56,.77,252,'#ca487c','#ffb49f','#dad2ba'],
 rust:['Железные фьорды','Изрезанные берега и рудные пласты','Вода с оксидами железа','Железоокисляющие микробы',4,10,.49,.64,267,'#973317','#ff8942','#433733'],
 opal:['Опаловые шельфы','Светлые шельфы вокруг двух массивов суши','Вода с известковой взвесью','Планктон с известковыми пластинками',1,11,.68,.85,270,'#48a2c6','#eafffa','#766351'],
 ink:['Чернильные моря','Тёмные бассейны среди ступенчатых плато','Вода с растворённой органикой','Анаэробные метаногены',3,12,.54,.74,269,'#251637','#8b528a','#937655']
};
const oceanKeys=Object.keys(OCEAN_TYPES);
for(const [key,[label,terrain,fluid,bio,niche,shape,min,max,freeze,deep,shallow,rock]] of Object.entries(OCEAN_TYPES)){
 WORLD_TYPES[key]={label,terrain,fluid,bio,niche,shape,water:[min,max],freeze,deep,shallow,rock,
   atm:[.85,1.42],orbit:[1.01,1.09]};
}
function worldProfile(o,key,rndRange=rnd){
 const type=WORLD_TYPES[key];
 if(!type)return o;
 o.kind='rock';o.variant=key;o.water=rndRange(...type.water);o.deriveAir=true;
 o.solution=oceanChemistry[key];
 o.freeze=o.solution?liquidus(o.solution.fraction):type.freeze;
 if(key==='locked'){o.tl=o.tls=true;o.tilt=rndRange(0,.08)}
 if(key==='beltsea'){o.tilt=rndRange(0,.14);o.tl=false}

 return o;
}
// Use the same radiative balance as tgt. Cold, frozen outliers remain possible.
function titanClimate(o,star,a){
 if(o.kind!=='cryo')return;
 const t=equilibrium(stellarFlux(star,a*a));
 if(t>125){o.kind='rock';o.atm=.03;return}
 // SeedSurface assigns the dense pressure and haze together.
}
// Seeded provinces for dry procedural planets. Keep the bed fixed as
// temperature changes, and fade the visible mineral deposits in thVis.
const martianProvinces=[
 // soil, highlands, dust RGB, dust abundance, crater density, scale, relief, infill
 ['Ржавые плато и глубокие каньоны',0xa53c20,0xf5ac70,[1,.59,.32],.32,.37,1.1,1.37,.19],
 ['Базальтовые равнины и щитовые вулканы',0x342f37,0xb48164,[.75,.65,.59],.13,.14,1.37,.87,.71],
 ['Охристые уступы и поля дюн',0xc47a35,0xf5cf86,[1,.81,.45],.39,.19,1.76,1.06,.22],
 ['Соляные котловины и древние берега',0x824938,0xe5ac85,[1,.84,.72],.16,.26,1.54,.72,.44],
 ['Скалистые нагорья и полярный иней',0x614844,0xc28b73,[.76,.81,.9],.19,.41,1.1,1.44,.32],
 ['Древние ударные бассейны',0x64504a,0xd1936a,[1,.71,.55],.09,.86,.72,.95,.1]
].map(([name,soil,peak,dust,opacity,craters,frequency,relief,fill])=>({name,soil,peak,dust:V3(...dust),opacity,craters,frequency,relief,fill}));
function worldSurface(b){
 if(b.martian&&b.cls==='Martian World')return b.martian.name;
 if(b.kind==='cryo')return b.atm>.05&&b.T>77&&b.T<144?'Озёра метана и этана, дюны':'Ледяная кора и углеводородные впадины';
 if(!b.variant)return '';
 if(b.water<=.01)return 'Высохшие бассейны';
 if(b.T<b.freeze)return 'Замёрзшие моря';
 if(b.solution&&b.T>273+24*Math.log1p(b.atm))return 'Пары аммиака и обнажившийся рельеф';
 if(b.T>350)return 'Испарение морей';
 if(b.ocean)return b.ocean.terrain;
 return {locked:'Дневной океан, ледяная ночная сторона',beltsea:'Моря вдоль экватора',mixed:'Моря из смеси NH₃ и H₂O',brine:'Озёра жидкого рассола',ammonia:'Жидкий NH₃ и остров'}[b.variant];
}
// A body owns a fixed palette. Source maps contribute luminance texture
// only, so loading a different analogue cannot change the spectral class.
const GiantWeather=(()=>{
 const gas=[
   [0xe8d9c0,0xc49a6c,0x8c5a3c,0xb64c2c], // ochre
   [0xe6d3a3,0xcdb27a,0xa89066,0xf6e6c6], // honey
   [0xebc0e0,0xc98bc4,0x9a6a9e,0x753f76], // orchid
   [0xb9aedc,0x8a78b5,0x5e4f86,0xe9dafa], // lilac
   [0xa8d46f,0x6fa84a,0x3f6b35,0xd3e592], // peridot
   [0xd9b3ae,0xbc8f8c,0x8f6a6e,0x9e4e53]  // dusty rose
 ];
 const ice=[
   [0xb5e3e0,0x86c5c4,0x41858f,0xe7fbf6],
   [0x93c6f5,0x5b8fd9,0x2f55a8,0x192f76],
   [0xc6cafa,0x8c8fd6,0x4b4e99,0x393673],
   [0xbfe6cf,0x7db89c,0x44877c,0xe5f9e6],
   [0xc9c6da,0x918dad,0x646784,0x4f4a76]
 ];
 // One decoded map per analogue. All exoplanets sample the original
 // mip chain. Never render noise into the JPEG or a reduced scratch target.
 const maps=new Map(),analogues=['Jupiter','Saturn','Uranus','Neptune'];
 function request(b){
   const j=b.belts;
   if(!j||b.fx||b.atlas.dead||j.entry)return;
   const name=analogues[j.source];
   let entry=maps.get(name);
   if(!entry){
     entry={users:0};
     maps.set(name,entry);
     const loader=new T.TextureLoader(Observatory.manager);
     const files=SOLAR_MAPS[name];
     entry.ready=loader.loadAsync(files.color).catch(error=>{console.warn('Missing giant map',files.color,error);return loader.loadAsync(files.preview)}).then(tex=>{
       tex.flipY=false;tex.wrapS=T.RepeatWrapping;
       tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter;
       imageFilters.apply(tex);
       tex.needsUpdate=true;
       if(!entry.users)tex.dispose();
       else entry.texture=tex;
       return tex;
     }).catch(error=>{console.warn('Недоступна карта гиганта',name,error);return null});
   }
   j.entry=entry;entry.users++;
   b.atlas.job=entry.ready.then(tex=>{
     if(!tex||b.atlas.dead)return;
     b.u.chartPaint.value=tex;b.u.gasSource.value=j.source+1;
     b.atlas.label='Облачная фактура · '+ru(name)+' · '+tex.image.width+' × '+tex.image.height;
     b.atlas.epoch++;
   });
 }
 function release(b){
   const j=b.belts,e=j?.entry;
   if(!e)return;
   b.u.chartPaint.value=null;j.entry=null;
   if(--e.users===0){e.texture?.dispose();maps.delete(analogues[j.source])}
 }
 // Rank candidate centres by multiscale vorticity along the shear
 // boundaries. A distance test prevents overlapping primary storms.
 function storms(u,rand,n){
   const seed=u.sd.value;
   for(let i=0;i<n;i++){
     let best=-Infinity,storm;
     for(let k=0;k<16;k++){
       const id=200+4*(16*i+k),a=pgTau*rand(id),y=(rand(id+1)-.5)*1.78;
       const r=Math.sqrt(1-y*y),x=r*Math.cos(a),z=r*Math.sin(a);
       let flow=0;
       for(let o=1;o<=8;o*=2)flow+=(pgNoise(x*3*o+seed,y*11*o,z*3*o,2)-.5)/o;
       const size=(i===0?.12+.084*rand(id+2):.026+.071*rand(id+2))*(1+.29*flow);
       const score=Math.abs(flow)+.31*Math.abs(Math.cos(y*38+seed))+.13*rand(id+3);
       if(score<=best)continue;
       if(k&&u.vortex.value.some(v=>1-(x*v.x+y*v.y+z*v.z)<.65*(size+Math.abs(v.w))**2))continue;
       best=score;storm=new T.Vector4(x,y,z,flow*y>0?size:-size);
     }
     u.vortex.value.push(storm);
   }
 }
 function init(b,rand){
   const u=b.u, giant=b.kind==='ice'||b.kind==='gas';
   u.capBlend={value:0};u.surveyCut={value:new T.Vector4(0,0,0,0)};
   u.zones={value:new T.Vector4()};u.vortex={value:[]};
   u.polarCaps={value:new T.Vector4()};
   const names=['mist','belt','depthTint','oval'];
   for(const name of names)u[name]={value:new T.Color()};
   const n=MOB?5:8;
   u.gasSource={value:0};
   if(!giant){
     u.vortex.value=Array.from({length:n},()=>new T.Vector4());
     return;
   }
   const icy=b.kind==='ice',rows=icy?ice:gas;
   const palette=Math.floor(rand(105)*rows.length);
   names.forEach((name,i)=>u[name].value.setHex(rows[palette][i]));
   const source=(icy?2:0)+(rand(100)<.5?0:1);
   b.belts={source,palette,ringTint:u.mist.value.clone().lerp(u.belt.value,.52)};
   storms(u,rand,n);
   // Frequency in sin(latitude), shear, active ovals, jet width.
   const count=icy?2+5*rand(101):3+10*rand(101);
   u.zones.value.set(Math.PI*count,(icy?.25:.45)+rand(103)*(icy?.63:1.04),
     Math.min(n,Math.floor((icy?6:9)*rand(102))),rand(104));
   // Independent northern and southern limits, cap brightness, ice deck.
   u.polarCaps.value.set(.64+.34*rand(106),.64+.34*rand(107),rand(108),+icy);
 }
 return {init,request,release};
})();

// Optical colours only. Chemistry, pressure, melting points and inventory
// are still determined by the climate solver. Deep solvent and shelf pairs.
const solutionTones=[
 [0xa79162,0xf5eac0],[0x856232,0xd7ac59],[0x897563,0xe0caa9],
 [0x385d76,0xaccfe1],[0x426b5b,0xa7c899],[0x644338,0xbc8664]
];
function seedSurface(b){
 const u=b.u,seed=hs(u.sd.value+'|'+u.tv.value);
 const draw=i=>{
   let x=seed^Math.imul(i,0x9e3779b9);
   x=Math.imul(x^(x>>>16),0x7feb352d);x=Math.imul(x^(x>>>15),0x846ca68b);
   return ((x^(x>>>16))>>>0)/4294967296;
 };
 GiantWeather.init(b,draw);
 const dry=b.kind==='cryo',earth=b.name==='Earth',wet=!dry&&(b.water>.03||b.kind==='ocean');
 if(dry)b.water=0; // Methane has a separate reservoir from H2O.
 const phi=draw(16)*2*Math.PI,y=draw(17)*1.3-.65,r=Math.sqrt(1-y*y);
 b.island=V3(r*Math.cos(phi),y,r*Math.sin(phi));
 const lakes=['#063248','#143136','#082637','#23405c','#152331'];
 const marine=['#237092','#008683','#4955aa','#269aaf','#884496','#367e65'];
 u.solvent={value:new T.Color(dry?lakes[Math.floor(draw(18)*lakes.length)]:marine[Math.floor(draw(18)*marine.length)])};
 u.islandAxis={value:b.island};
 const ocean=WORLD_TYPES[b.variant];
 b.ocean=ocean?.shape?ocean:null;
 const tint=draw(23)*.038-.019;
 if(b.ocean)u.solvent.value.set(ocean.deep).offsetHSL(tint,0,0);
 if(b.solution){
   b.solutionTones=solutionTones[Math.floor(draw(31)*solutionTones.length)];
   u.solvent.value.set(b.solutionTones[0]);
 }
 u.shelfColor={value:new T.Color(b.ocean?.shallow||0).offsetHSL(tint,0,0)};
 u.rockColor={value:new T.Color(b.ocean?.rock||0)};
 u.ecology={value:new T.Vector4(b.ocean?.shape||0,b.ocean?.niche||0,draw(24)*6.28,1)};
 u.hydro={value:new T.Vector4(b.freeze||273,+(b.variant==='locked'),+(b.variant==='beltsea'),+(b.variant==='ammonia'))};
 if(dry)b.lakeLevel=.40+.135*draw(19);
 u.lakeData={value:new T.Vector4(b.lakeLevel||0,draw(21),draw(22),1)};
 const dryRock=b.kind==='rock'&&!b.fx&&!b.variant&&b.water<=.03&&b.rE<=1.5;
 const province=dryRock?1+Math.floor(draw(25)*martianProvinces.length):0;
 b.martian=martianProvinces[province-1];
 // Type, relief amplitude, extent of frost, dry climate weight.
 u.province={value:new T.Vector4(province,.73+.56*draw(26),draw(27),0)};
 const polar=wet||b.kind==='ice';
 b.wp??=Math.floor(draw(1)*WP.length);b.lp??=Math.floor(draw(2)*LP.length);
 if(dry)b.pal??=b.name==='Titan'?0:Math.floor(draw(3)*TP.length);
 if(b.hu==null)b.hu=.09*(draw(4)-.5);
 b.surfaceTraits={deck:draw(5),storms:draw(6),opacity:draw(7),hue:draw(8),pressure:draw(9)};
 // Independent of the surface palette and the optical depth. Fractional
 // part varies the circulation within each of the four regimes.
 if(dry)b.surfaceTraits.circulation=b.fx&&b.name==='Titan'?1.38:4*draw(28);

 if(dry&&!b.fx){
   const variant=b.titanProfile??Math.floor(draw(30)*TITAN_PROFILES.length);
   const profile=b.hazeProfile=TITAN_PROFILES[variant]||TITAN_PROFILES[0];
   b.pal=profile.pal;b.atm=profile.pressure;
   b.lakeLevel=u.lakeData.value.x=profile.basin;
   Object.assign(b.surfaceTraits,{opacity:profile.opacity,circulation:profile.circulation,
     deck:profile.deck,pressure:(profile.pressure-1)/1.7});
 }
 if(b.special==='lakes')u.solvent.value.set(MOON_TYPES.lakes[4]);
 u.pulseWorld={value:+(b.special==='pulse'||!!b.pulseMoon)};
 const aurora=b.magnetic!=null?Math.min(1.7,b.magnetic*.22):earth?.62:polar?.31+.78*draw(11):0;
 u.world={value:new T.Vector4(+dry,draw(12),earth?1:.64+1.16*draw(13),aurora)};
 u.biosphere={value:new T.Vector4(.5,0,0,draw(14))};
 const iceTone=iceFacies[Math.floor(draw(15)*iceFacies.length)];
 u.floe={value:new T.Color(iceTone[0])};u.silt={value:new T.Color(iceTone[1])};
 b.iceSky=new T.Color(iceTone[2]);
}
const iceFacies=[
 [0xa2d5ec,0x284058,0x98caff],[0xc1ddd7,0x1d5152,0x91e2d4],
 [0xeed4b9,0x693c32,0xf2bc9e],[0xc6bcd7,0x432e50,0xa5adfa],
 [0x93acc3,0x202c40,0x7f9dda],[0xc4e5e9,0x663c28,0x95c6e8],
 [0xd4e1f4,0x495574,0xb7c5ff],[0x84b9b8,0x28434d,0x81d0d6]
];
// Flux follows the instantaneous orbit, including eccentricity. Project
// the dominant sun onto the rotation axis to move seasons with obliquity.
const seasonAxis=V3(),seasonLight=V3();
function updateSeasons(b){
 const climate=b.u.biosphere.value;
 if(b.ocean)b.u.ecology.value.w=sstep(.01,.12,b.atm)*sstep(.01,.1,b.water);
 let brightest=0,total=0,spectrum=.5,declination=0;
 for(const s of SR){
   const light=seasonLight.subVectors(s.pos,b.pos);
   const flux=stellarFlux(s,light.lengthSq());
   total+=flux;
   if(flux<=brightest)continue;
   brightest=flux;spectrum=sstep(2700,9300,s.star[5]);
   seasonAxis.set(0,1,0).applyQuaternion(b.mesh.quaternion).applyQuaternion(b.grp.quaternion);
   declination=seasonAxis.dot(light.normalize());
 }
 climate.x=spectrum;climate.y=pgClamp(Math.log2(Math.max(.01,total)),-2,2);
 climate.z=declination;
}
function mk(o){
 if(WORLD_TYPES[o.kind])o=worldProfile({...o},o.kind);
 const b=Object.assign({water:0,atm:o.kind==='airless'?0:1,tilt:rnd(0,.5),pos:V3(),vel:V3(),a:V3(),rE:1,mE:1},o);if(b.fx){b.sd=hs(b.name)%5000/100;if(b.tv==null)b.tv=hs(b.name+'t')%240}
 else if(b.sd!=null&&b.tv==null)b.tv=hs(b.sd+'|terrain')%240;
if(b.star){
 if(Array.isArray(b.star)&&b.star[0]===ST[10][0])b.star=ST[10];
 const s=b.star;
 if(s===ST[10]){
   // Legacy object descriptors may include a manual tint. Only mass
   // survives reconstruction, including when a serialized ST row is used.
   delete b.bhc;
   b.m=Number.isFinite(o.m)&&o.m>0?o.m:s[1];
 }else b.m=s[1];
 b.L=s[2];b.vr=ORBIT.solarRadius*s[3];b.mesh=new T.Mesh(SPH,new T.MeshBasicMaterial({color:s[4]}));starFx(b,s)}
else{b.m=b.mE*3e-6;b.vr=EARTH_SCENE*b.rE;b.hs=[];b.hq=new Map();const u=b.u={ridge:{value:b.fx&&b.name==='Пан'?1:b.fx&&b.name==='Атлас'?2:0},faults:{value:0},faultMap:{value:null},dent:{value:new T.Vector4()},haze:{value:0},...kineticUniforms(),/*P:5C*/pgxRing:{value:new T.Vector4(0,1,0,0)},ringOrigin:{value:new T.Vector4(0,0,0,1)},pgxRingGeom:{value:new T.Vector4()},ringCenter:{value:V3()},...eclipseUniforms(),strata:{value:new T.Vector4(0,1,1,1)},pgxLanes:{value:0},pgxBounds:{value:new T.Vector4()},pgxDensity:{value:0},field:{value:fieldTex},geology:{value:new T.Vector4()},wind:{value:new T.Vector2(1,0)},climate:{value:new T.Vector4()},weatherState:{value:V3()},cloudK:{value:0},cloudR:{value:1.012},pgFade:{value:new T.Vector2(1,1)},pgA:{value:0},pgB:{value:0},pgSize:{value:new T.Vector2(1,1)},pgDebug:{value:0},uL:{value:V3(1,0,0)},jd:{value:V3(0,1,0)},jv:{value:0},ss:{value:V3(1,0,0)},tl:{value:0},hx:{value:0},hsA:{value:Array.from({length:6},()=>new T.Vector4(0,0,0,0))},hsB:{value:Array.from({length:6},()=>new T.Vector4(1,-1,0,0))},c1:{value:new T.Color()},c2:{value:new T.Color()},c3:{value:new T.Color()},ac:{value:new T.Color()},sd:{value:b.sd==null?rnd(0,50):b.sd},tv:{value:(b.tv==null?(Math.random()*240|0):b.tv)},tm:TU,sea:{value:0},ice:{value:0},cl:{value:0},at:{value:0},lv:{value:0},bd:{value:0},cr:{value:0},rr:{value:b.vr},nl:{value:0},st:{value:0},sp:{value:Array.from({length:20},()=>new T.Vector4())},sc:{value:Array.from({length:20},()=>new T.Color())}};
b.sd=u.sd.value;b.tv=u.tv.value;
seedSurface(b);PlanetAtlas.init(b);AirColumn.init(b);
u.measuredFronts={value:frontMap};u.vaporNoise={value:weatherVolume};u.cloudAmount={value:0};
b.mesh=new T.Mesh(SPH,spaceMaterial({uniforms:u,vertexShader:VSP,fragmentShader:FS,extensions:{derivatives:true}}));
b.gl=planetPoint(b.vr);b.mesh.add(b.gl);b.cm=new T.Mesh(SPH,spaceMaterial({uniforms:{pgFade:u.pgFade,uL:u.uL,sd:u.sd,k:{value:0},climate:u.climate,weatherState:u.weatherState,cloudK:u.cloudAmount,bd:u.bd,at:u.at,ac:u.ac,field:u.field},vertexShader:VSP,fragmentShader:CF,extensions:{derivatives:true},transparent:true,depthWrite:false,side:preciseDepth?T.BackSide:T.DoubleSide}));b.cm.scale.setScalar(1.012);b.mesh.add(b.cm);b.mc=new T.Mesh(SPH,spaceMaterial({uniforms:{pgFade:u.pgFade,uL:u.uL,sd:u.sd,ac:u.ac,field:u.field},vertexShader:VSP,fragmentShader:MF,extensions:{derivatives:true},transparent:true,depthWrite:false}));b.mc.scale.setScalar(1.016);b.mc.visible=false;b.mesh.add(b.mc);b.am=new T.Mesh(SPH,spaceMaterial({uniforms:{amber:{value:+(b.kind==='cryo')},pgFade:u.pgFade,uL:u.uL,ac:u.ac,at:u.at,pc:{value:V3()},pr:u.rr,hasRing:{value:0},airFloor:{value:.998},ah:{value:1.05}},vertexShader:VSP,fragmentShader:AF2,extensions:{derivatives:true},transparent:true,depthWrite:false,side:T.BackSide}));b.am.scale.setScalar(1.05);b.mesh.add(b.am);
for(const shell of [b.cm,b.mc]){
 shell.material.uniforms.haze=u.haze;
 for(const key of ['at','pgxFormation','pgxBreach','pgxMotion','pgxFlow','pgxDrivers','pgxPrevious','rr','ringCenter','pgxRing','ringOrigin','pgxRingGeom','pgxDensity','pgxLanes','pgxBounds'])
   shell.material.uniforms[key]=u[key];
}
for(const shell of [b.am,b.cm,b.mc]){
 for(const key of ['shadowCount','shadowSun','shadowBody','shadowShare'])
   shell.material.uniforms[key]=u[key];
}
Object.assign(b.cm.material.uniforms,b.airUniforms,b.atlas.uniforms,{cloudR:u.cloudR,vaporNoise:u.vaporNoise,measuredFronts:u.measuredFronts});
Object.assign(b.am.material.uniforms,b.airUniforms);
b.am.material.premultipliedAlpha=true;
b.am.renderOrder=1;b.mc.renderOrder=2;b.cm.renderOrder=3;
}
b.mesh.scale.setScalar(b.vr);b.mesh.rotation.order='ZYX';b.mesh.rotation.z=b.tilt;return b}
function par(b){
 if((b.assignedOrbit||b.rail)&&b.par&&B.includes(b.par))return b.par;
 let best=null,bs=0;
 for(const o of B)if(o!==b&&o.m>b.m*2){const s=o.m/(o.pos.distanceToSquared(b.pos)+1e-9);if(s>bs){bs=s;best=o}}
 return best;
}
function equilibrium(flux){return 255*Math.pow(flux,.25)}
function greenhouse(b){
 if(b.kind==='gas'||b.kind==='ice'||b.kind==='airless'||b.kind==='ocean'&&b.rE>2.6)return 0;
 // Grey greenhouse calibration for a reducing atmosphere. Logarithmic
 // broadening keeps dense columns near the ammonia-water liquidus.
 if(b.kind==='cryo')return 13*Math.log1p(b.atm);
 if(b.name==='Venus'&&b.fx)return 94*Math.log1p(b.atm);
 if(b.solution)return 48*Math.log1p(Math.max(0,b.atm));
 // Hydrogen-rich atmospheres retain infrared heat without a Venus-like CO2 runaway.
 return b.hydrogen?b.hydrogen*Math.log1p(Math.max(0,b.atm)):33*Math.min(b.atm,3)+(b.atm>10?310:0);
}
function tgt(b){
 let flux=0;
 for(const s of SR)flux+=stellarFlux(s,Math.max(s.pos.distanceToSquared(b.pos),s.vr**2));
 return surfaceTarget(b,flux);
}
function surfaceTarget(b,flux){
 let t=equilibrium(flux)+greenhouse(b)+(b.tidalHeat||0);
 if(b.kind!=='airless'&&b.kind!=='gas'&&b.kind!=='ice'&&!(b.kind==='ocean'&&b.rE>2.6)&&b.water>.03&&t>320)t+=420;
 return Math.max(3,t+(b.hot||0));
}
function radiationHazard(b){
 let flux=0,hostShield=0;
 const host=b.par;
 if(host?.magnetosphere&&B.includes(host)){
   const r=b.pos.distanceTo(host.pos)/host.vr;
   hostShield=host.magnetosphere*(1-sstep(2.5,8,r));
   if(b.special)flux+=WORLD_GEN.moon.belts*(4/Math.max(1,r))**4;
 }
 for(const s of SR)if(s.dk||isPulsar(s.star)){
   const d2=Math.max(s.vr**2,s.pos.distanceToSquared(b.pos));
   const latitude=Math.asin(Math.min(1,Math.abs(b.pos.y-s.pos.y)/Math.sqrt(d2)));
   flux+=compactFlux(s,d2,latitude);
 }
 return surfaceDose(b,flux,hostShield);
}
function compactFlux(s,d2,latitude){
 if(s.dk)return (s.stable ? .16 : 1.8)*stellarFlux(s,d2);
 if(!isPulsar(s.star))return 0;
 const g=WORLD_GEN;
 const angle=Math.abs(Math.PI/2-latitude-g.beamAngle);
 return .01*AU_SCENE**2/d2*(1+g.beamGain*(1-sstep(0,g.beamWidth,angle)));
}
function surfaceDose(b,flux,hostShield){
 if(b.special==='underice'){
   flux*=WORLD_GEN.moon.iceShield;
 }
 const gravity=b.m/3e-6/b.rE**2,field=(b.magnetic??.2)+hostShield;
 const column=b.atm/Math.max(.25,gravity);
 const charged=.9*Math.exp(-.46*column)/(1+field**2);
 const photons=.1*Math.exp(-2.4*column);
 return {flux,field,hostShield,dose:flux*(charged+photons)};
}
function erodeAtmosphere(b,years){
 if(!b.atm||years<=0||b.kind==='gas'||b.kind==='ice')return;
 const {dose}=radiationHazard(b),gravity=b.m/3e-6/b.rE**2;
 const loss=Math.min(.18,years*2e-6*Math.max(0,dose-WORLD_GEN.maxDose)/Math.max(.15,gravity));
 b.atm*=Math.exp(-loss);
 if(b.atm<1e-5)b.atm=0;
}
/*P:1A*/ function thInit(b){if(!b||b.star)return;const t=tgt(b);b.T=b.Ti=t;b.sv={}}// Ti=T=equilibrium; sv = per-body gradual state bag (filled by later phases)
function thT(b){const t=tgt(b);return t+LEAK*((isFinite(b.Ti)?b.Ti:t)-t)}// surface target incl. interior leak
function phiE(b){return b&&b.vr>0&&b.m>0?.6*G*b.m/b.vr:0}// binding-energy potential
function heatK(b,dT){if(!b||b.star||!(dT>0)||!isFinite(dT))return;if(!isFinite(b.Ti))b.Ti=tgt(b);const before=b.Ti;b.Ti=Math.min(TMAX,b.Ti+(TMAX-b.Ti)*(1-Math.exp(-dT/TMAX)));/*P:5D*/if(b.pg)pgGlobal(b,LEAK*(b.Ti-before))}// interior heating, saturates at TMAX
/*P:1F*/ const CLE=[235,270,325,400],CLH=2,CLBI={'Frozen World':0,'Glacial World':1,'Hothouse World':3,'Venusian World':4};// water-world band edges (K), +-CLH hysteresis; bands: Frozen,Glacial,habitable,Hothouse,Venusian
function clBand(t,c){let i=0;if(c==null){while(i<4&&t>=CLE[i])i++;return i}i=c;while(i<4&&t>=CLE[i]+CLH)i++;while(i>0&&t<CLE[i-1]-CLH)i--;return i}
function cls(b){const t=b.T,w=b.water,r=b.rE,k=b.kind,pc=b.cls;
if(k=='gas')return'Gas Giant';if(k=='ice')return'Ice Giant';if(k=='ocean'&&r>2.6)return'Oceanic Giant';if(k==='cryo')return'Titan-like World';{const mg=b.sv&&b.sv.mg!=null?b.sv.mg:sstep(1050,1800,t);if(mg>(pc=='Lava World'?.5:.6))return'Lava World'}if(k=='airless')return'Airless World';
if(w>.03&&k!='cryo'){const i=clBand(t,pc==null?null:CLBI[pc]!=null?CLBI[pc]:2);if(i==0)return'Frozen World';if(i==1)return'Glacial World';if(i==3)return'Hothouse World';if(i==4)return'Venusian World';if(w>=.9)return r>1.7?'Superoceanic World':'Oceanic World';if(w>=.5)return'Marine World';if(w>=.2)return'Island World';return'Lacustrine World'}
if(t>(pc=='Venusian World'?440-CLH:440+CLH))return'Venusian World';if(k=='rock'&&t>(pc=='Desert World'?300-CLH:300+CLH))return'Desert World';return r>1.5?'Super-Earth':'Martian World'}
// uniform safety: every planet must own the complete uniform set the shader declares; anything missing is rebuilt in place (same object the material holds)
const UF={province:()=>new T.Vector4(),/*P:5C*/pgxRing:()=>new T.Vector4(0,1,0,0),ringOrigin:()=>new T.Vector4(0,0,0,1),pgxRingGeom:()=>new T.Vector4(),ringCenter:()=>V3(),strata:()=>new T.Vector4(0,1,1,1),pgxLanes:()=>0,pgxBounds:()=>new T.Vector4(),pgxDensity:()=>0,field:()=>fieldTex,geology:()=>new T.Vector4(),wind:()=>new T.Vector2(1,0),climate:()=>new T.Vector4(),weatherState:()=>V3(),cloudK:()=>0,cloudR:()=>1.012,pgFade:()=>new T.Vector2(1,1),pgA:()=>0,pgB:()=>0,pgSize:()=>new T.Vector2(1,1),pgDebug:()=>0,uL:()=>V3(1,0,0),jd:()=>V3(0,1,0),jv:()=>0,ss:()=>V3(1,0,0),tl:()=>0,hx:()=>0,hsA:()=>Array.from({length:6},()=>new T.Vector4(0,0,0,0)),hsB:()=>Array.from({length:6},()=>new T.Vector4(1,-1,0,0)),c1:()=>new T.Color(),c2:()=>new T.Color(),c3:()=>new T.Color(),ac:()=>new T.Color(),sd:b=>b.sd==null?rnd(0,50):b.sd,tv:b=>b.tv==null?Math.random()*240|0:b.tv,sea:()=>0,ice:()=>0,cl:()=>0,at:()=>0,lv:()=>0,bd:()=>0,cr:()=>0,rr:b=>b.vr,nl:()=>0,st:()=>0,sp:()=>Array.from({length:20},()=>new T.Vector4()),sc:()=>Array.from({length:20},()=>new T.Color())},UAL={hsA:6,hsB:6,sp:20,sc:20},_te=new WeakSet();
function ensureU(b){if(!b||b.star||!b.mesh)return false;
const mm=b.mesh.material,u=(mm&&mm.uniforms)||b.u||(b.u={});b.u=u;let bad=false;
for(const k in UF){const e=u[k];if(k=='tm'){continue}if(!e||e.value==null||(UAL[k]&&(!Array.isArray(e.value)||e.value.length<UAL[k]))){u[k]={value:UF[k](b)};bad=true}}
if(u.tm!==TU){u.tm=TU;bad=true}
if(b.pg)pgBind(b);if(!b.hs)b.hs=[];if(!b.hq)b.hq=new Map();
/*P:5C*/if(!bad&&b.cm?.material.uniforms?.uL===u.uL&&b.cm.material.uniforms.k&&b.cm.material.uniforms.sd===u.sd&&b.cm.material.uniforms.ac===u.ac&&
 b.mc?.material.uniforms?.uL===u.uL&&b.mc.material.uniforms.sd===u.sd&&b.mc.material.uniforms.ac===u.ac&&
 b.am?.material.uniforms?.uL===u.uL&&b.am.material.uniforms.at===u.at&&b.am.material.uniforms.ac===u.ac&&b.am.material.uniforms.pr===u.rr&&b.am.material.uniforms.pc&&b.am.material.uniforms.ah)return true;
const sub=(m,sh,own)=>{if(!m||!m.material)return;const x=m.material.uniforms||(m.material.uniforms={});for(const k in sh)if(bad||!x[k])x[k]=sh[k];for(const k in own)if(!x[k])x[k]=own[k]};
sub(b.cm,{field:u.field,climate:u.climate,weatherState:u.weatherState,cloudK:u.cloudAmount,bd:u.bd,at:u.at,pgFade:u.pgFade,uL:u.uL,sd:u.sd,ac:u.ac},{k:{value:0}});sub(b.mc,{at:u.at,field:u.field,pgFade:u.pgFade,uL:u.uL,sd:u.sd,ac:u.ac},{});sub(b.am,{pgFade:u.pgFade,uL:u.uL,ac:u.ac,at:u.at,pr:u.rr},{pc:{value:V3()},ah:{value:1.05}});
return true}
function thermoErr(b,e){if(_te.has(b))return;_te.add(b);console.warn('thermo skipped for '+(b&&b.name)+':',e)}
// Geology and surface age vary independently. Each facies has its own
// crater scale, ejecta, relief, and degree of lava or dust resurfacing.
const rockLibrary=[
 ['Silicate','#776e65','#cdc1b3',1.06],
 ['Basalt','#363136','#847775',.87],
 ['Hematite','#813e29','#d3865b',.92],
 ['Feldspar','#a49083','#e5d6c7',.96],
 ['Regolith','#655e5a','#bfb5aa',1.14],
 ['Obsidian','#292531','#705864',1.08],
 ['Ochre','#a46234','#e4bc84',.89],
 ['Carbon','#383536','#787375',1.21],
 ['Andesite','#645759','#bfa298',.94],
 ['Iron nickel','#594940','#af9483',1.15]
].flatMap(([name,base,peak,rough])=>[
 ['highlands',.81,1.35,1.14,.19],
 ['impact basins',1.17,.73,1.04,.24],
 ['flood plains',.36,1.65,.63,.94],
 ['rift valleys',.59,1.11,1.52,.62],
 ['ejecta fields',1.39,1.54,.87,.41]
].map(([age,craters,frequency,relief,fill])=>({
 name:name+' '+age,base,peak,craters,frequency,relief:rough*relief,fill
})));
function assignGeology(b,c,u){
 const key=hs(u.sd.value+'|'+u.tv.value+'|'+b.kind);
 u.strata.value.set(0,1,1,0);
 if(!/Airless|Martian|Desert|Super-Earth|Lava/.test(c))return;
 const id=({Mercury:21,Moon:4,Mars:12})[b.name];
 const j=Number.isInteger(id)?id:key%rockLibrary.length;
 const r=rockLibrary[j];
 b.rockPreset=r.name;
 const strength=c==='Desert World'?.39:c==='Lava World'?.2:1;
 u.c1.value.lerp(new T.Color(r.base),strength);
 u.c3.value.lerp(new T.Color(r.peak),strength);
 u.strata.value.set(1,r.frequency,r.relief,r.fill);
 u.cr.value=(CR[c]??.6)*r.craters;
 if(c==='Martian World'&&b.martian){
   const m=b.martian,k=b.surfaceTraits.hue;
   u.c1.value.lerp(new T.Color(m.soil),.83).offsetHSL(.04*(k-.5),0,0);
   u.c3.value.lerp(new T.Color(m.peak),.88).offsetHSL(.035*(k-.5),0,0);
   u.strata.value.set(1,m.frequency*(.78+.44*k),m.relief,m.fill);
   u.cr.value=m.craters*(.7+.61*b.surfaceTraits.deck);
 }
}
function climatePalette(b,c){
 const l=LK[c],u=climateValues();
 u.sd=b.u.sd;u.tv=b.u.tv;
 b.hu=b.hu==null?rnd(-.05,.05):b.hu;u.c1.value.set(l[0]).offsetHSL(b.hu,0,0);u.c2.value.set(l[1]);u.c3.value.set(l[2]).offsetHSL(b.hu,0,0);u.ice.value=l[3];u.sea.value=l[4];u.cl.value=l[5];u.cr.value=CR[c]||0;u.nl.value=b.name=='Earth'?(NL[c]||0):0;u.st.value=c=='Gas Giant'?(b.name==='Saturn'?.35:b.name==='Jupiter'?.98:.47+.5*(hs(String(u.sd.value))%97)/97):c=='Ice Giant'?.5:0;u.ac.value.set(l[6]);u.at.value=l[7];u.lv.value=l[8];u.bd.value=l[9];{const vn=c=='Venusian World',ti=c=='Titan-like World';if(vn||ti){const P=vn?VP:TP;if(b.pal==null)b.pal=(b.name=='Venus'||b.name=='Titan')?0:Math.random()*P.length|0;const q=P[b.pal];u.c1.value.set(q[0]);u.c2.value.set(q[1]);u.c3.value.set(q[2]);u.ac.value.set(q[3])}
else if(b.name!='Earth'&&/Island|Lacustrine|Marine|Oceanic|Super-Earth/.test(c)){if(b.wp==null)b.wp=Math.random()*WP.length|0;if(b.lp==null)b.lp=Math.random()*LP.length|0;u.c2.value.set(WP[b.wp][0]);u.ac.value.set(WP[b.wp][1]);u.c1.value.set(LP[b.lp][0]);u.c3.value.set(LP[b.lp][1])}
else if(b.name!='Earth'&&/Glacial|Hothouse/.test(c)){if(b.wp==null)b.wp=Math.random()*WP.length|0;if(b.lp==null)b.lp=Math.random()*LP.length|0;const P=c=='Glacial World'?GLP:HOP,q=P[b.wp%P.length];u.c1.value.set(q[0]);u.c2.value.set(q[1]);u.c3.value.set(q[2]);u.ac.value.set(q[3])}}/* 1F: reuses b.wp index, never rewrites pal/wp/lp/gg/hu */
 if(b.belts&&!b.fx){
   u.c1.value.copy(b.u.mist.value);u.c2.value.copy(b.u.belt.value);
 }else if(c=='Gas Giant'){
   const g=GG[b.gg??0];u.c1.value.set(g[0]);u.c2.value.set(g[1]);
 }
 if(b.fx&&b.kind==='ice'&&b.name!=='Uranus'){
   const i=b.name==='Neptune'?0:hs(String(u.sd.value))%4;
   u.c1.value.set(['#6aa8ee','#82d3ea','#96addd','#9be2d1'][i]);
   u.c2.value.set(['#1c369c','#386980','#4c3f91','#196385'][i]);
 }
 assignGeology(b,c,u);
 const palette=MOON_TYPES[b.special];
 if(palette){
   for(const [i,key] of ['c1','c2','c3','ac'].entries())u[key].value.set(palette[3+i]);
   if(b.special==='crater')u.cr.value=1;
   if(b.special==='io')u.lv.value=.68;
 }
 return u;
}
function add(b){nextAudit=0;if(B.includes(b))return b;B.push(b);if((b.star||b.m>1e-8)&&!GS.includes(b))GS.push(b);SR=B.filter(x=>x.star);b.grp=new T.Group();b.grp.add(b.mesh);S.add(b.grp);b.grp.position.copy(b.pos);if(!b.star)ensureU(b);
if(!b.star){if(b.ring&&!b.pgxRing)mkRing(b);if(b.deriveAir&&!b.hydrogen&&b.kind!=='airless'&&!b.fx&&!b.pg&&b.atm>0){
 b.atm=b.variant==='brine'?.055:AirColumn.inventory(b);b.deriveAir=false;
}
thInit(b);AirColumn.update(b);/*P:5A*/pgAttach(b);makeShell(b);const p=b.par=par(b),r=p?b.pos.distanceTo(p.pos):10;b.ti=2*Math.PI*Math.sqrt(r*r*r/(G*(p?p.m:1)))/(TL*1.1);b.tc=0;
const ps=new Float32Array(TL*3),o=p?p.pos:ZERO;for(let i=0;i<TL;i++)ps.set([b.pos.x-o.x,b.pos.y-o.y,b.pos.z-o.z],i*3);const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(ps,3));
b.trackHead=0;
g.setIndex(new T.BufferAttribute(orbitTrailIndex,1));g.setDrawRange(0,TL);
b.ln=new T.Line(g,ringOrbitMaterial());b.ln.frustumCulled=false;b.ln.renderOrder=6;S.add(b.ln)}return b}
function rm(b){if(b?.atlas)PlanetAtlas.dispose(b);nextAudit=0;if(!b)return;/*P:6C*/pgxForget(b);/*P:5C*/pgDetach(b);
if(b.star)b.mesh.traverse(m=>{
  if(m.geometry&&m.geometry!==SPH&&!m.isSprite)m.geometry.dispose();
  if(m.material)m.material.dispose();
});
if(b.plumes)for(const m of b.plumes.children)m.material.dispose();
if(!b.star){b.mesh.material.dispose();b.cm.material.dispose();b.mc.material.dispose();b.am.material.dispose();b.gl.material.dispose();if(b.rmesh){b.rmesh.geometry.dispose();b.rmesh.material.dispose()}if(b.ln){b.ln.geometry.dispose();b.ln.material.dispose()}}S.remove(b.grp);if(b.ln)S.remove(b.ln);{const bi=B.indexOf(b);if(bi>=0)B.splice(bi,1)}SR=B.filter(x=>x.star);for(const o of B)if(o.par===b){o.par=null;if(o.rail)o.rail=null};if(sel===b)select(null);if(fol===b)fol=null}
