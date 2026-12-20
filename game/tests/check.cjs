/* Run with Node and Playwright installed. Set CHROMIUM for a system binary.
   The fixture owns its temporary loopback server and blocks service workers. */
const run=require('./browser.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
const snapshots=process.env.CAPTURES;
run(async page=>{
 const shot=async name=>{
   if(snapshots)await page.screenshot({path:path.join(snapshots,name+'.png')});
 };
 const test=async(name,fn)=>{
   const result=await page.evaluate(fn);
   console.log(name,JSON.stringify(result));return result;
 };
 await page.evaluate(()=>{
   Math.random=SurveyField.random(1024);
   window.ensure=(ok,what)=>{if(!ok)throw Error(what)};
   // Feed the game shader the same equal-angle global UV strip on each run.
   window.probeMaterial=(uniforms,source,body)=>{
     const w=256,h=128,scene=new T.Scene(),camera=new T.Camera();
     const mat=spaceMaterial({uniforms,
       vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
       fragmentShader:'#define CETI_FRAGMENT 1\n'+source+
         '\nvarying vec2 v;void main(){vec2 a=(v-.5)*vec2(6.2831853,3.14159265);'+
         'vec3 p=vec3(cos(a.x)*cos(a.y),sin(a.y),-sin(a.x)*cos(a.y));'+body+'}'});
     const geo=new T.PlaneGeometry(2,2),mesh=new T.Mesh(geo,mat);
     mesh.frustumCulled=false;scene.add(mesh);
     const target=new T.WebGLRenderTarget(w,h),buf=new Uint8Array(w*h*4),old=R.getRenderTarget();
     R.setRenderTarget(target);R.render(scene,camera);R.readRenderTargetPixels(target,0,0,w,h,buf);
     R.setRenderTarget(old);geo.dispose();mat.dispose();target.dispose();
     ensure(buf.some((v,i)=>i%4!==3&&v>0),'empty probe');
     return buf;
   };
   window.changedPixels=(a,b,tolerance=0)=>{
     let n=0;
     for(let i=0;i<a.length;i+=4)
       if(Math.max(...[0,1,2].map(j=>Math.abs(a[i+j]-b[i+j])))>tolerance)n++;
     return n;
   };
   window.landHere=()=>{
     const point=sel.mesh.worldToLocal(C.position.clone()).normalize();
     SurveyFlight.quickLand(sel);
     for(let i=0;i<180&&!$('landing-status').hidden;i++)SurveyFlight.step(sel,.05);
     ensure($('landing-status').hidden,'landing stalled');
     const state=SurveyFlight.state;
     ensure(sl.distanceTo(point)<1e-8,'landing moved');
     ensure(Math.abs(state.agl-1.78)<.005,'eye height');
     return sl.distanceTo(point);
   };
   window.stellarSetup=()=>{clear();add(mk({name:'Sun',star:ST[2]}))};
 });
 await test('Haze profiles',()=>{
   stellarSetup();
   $('kd').value='cryo';$('kd').dispatchEvent(new Event('change'));
   ensure(!$('titan-style').hidden&&$('titan-profile').options.length===36,'profile picker');
   const variants=new Set(),depths=[],pressures=[];
   for(let id=0;id<TITAN_PROFILES.length;id++){
     const b=mk({kind:'cryo',name:'test',rE:1,mE:1,sd:5,tv:2,titanProfile:id});
     b.pos.x=10*AU_SCENE;add(b);thVis(b,0,0);AirColumn.update(b);
     const u=b.u,trans=Math.exp(-u.airOpt.value.x-u.airR.value.y-u.airA.value.y);
     ensure(b.atm>=1&&trans<.22,'thin haze');
     if(id%5===0)ensure(trans>.1,'light end obscured');
     if(id%5===4)ensure(trans<.003,'heavy end translucent');
     depths.push(trans);pressures.push(b.atm);
     variants.add([b.pal,b.atm,u.viewAir.value.w,b.lakeLevel].join('/'));rm(b);
   }
   ensure(variants.size>30,'insufficient diversity');
   return {count:variants.size,bar:[Math.min(...pressures),Math.max(...pressures)],greenTransmission:[Math.min(...depths),Math.max(...depths)]};
 });
 await test('Disk palette and orbital clearance',()=>{
   const rgb=bhRamp.texture.image.data;
   for(let i=0;i<rgb.length;i+=4){
     const [r,g,b]=rgb.subarray(i,i+3);
     ensure((r<=g&&g<=b)||(r>=g&&g>=b),'disk hue at '+i);
   }
   const systems=[];
   for(let k=2;k>=0;k--){
     const host=rand([3,43,453][k]),worlds=B.filter(b=>b.par===host);
     ensure(host.dk&&!host.stable&&host.m===[8,5000,100000][k],"Масса чёрной дыры");
     const orbits=worlds.map(b=>elems(b,host));
     ensure(worlds.length>=5&&B.length<=WORLD_GEN.maxBodies,'system density');
     let min=Infinity,ratio=0;
     for(let i=0;i<worlds.length;i++){
       const {a,e}=orbits[i],b=worlds[i];
       ensure(a*(1-e)>=safePeri(host,b)-1e-6,'unsafe periapsis');
       if(!i)continue;
       const before=orbits[i-1];
       const hill=.5*(a+before.a)*Math.cbrt((b.m+worlds[i-1].m)/(3*host.m));
       min=Math.min(min,(a*(1-e)-before.a*(1+before.e))/hill);
       ratio=Math.max(ratio,a/before.a);
     }
     ensure(min>=ORBIT.hill-1e-6&&Number.isFinite(ratio),'orbital gap');
     systems.push({mass:host.m,count:worlds.length,firstAU:orbits[0].a/AU_SCENE,minHill:min,maxRatio:ratio});
   }
   return {palette:rgb.length/4,systems};
 });
 await test('Resolved disk',()=>{
   focusStart(SR[0]);frm();
   ensure(sel.dk.visible&&!sel.fl.visible,'resolved disk visibility');
   return {radiusPx:sel.px};
 });
 await shot('disk');
 await test('Distant glare',()=>{
   view(AU_SCENE*8);frm();const b=SR[0];
   ensure(b.fl.visible&&!b.dk.visible,'far flare visibility');
   return {radiusPx:b.px,gain:b.fl.material.uniforms.gain.value};
 });
 await shot('glare');
 await test('Gas maps',async()=>{
   stellarSetup();
   const sources=[],maps=new Set();
   for(const kind of ['ice','gas']){
     for(let i=1;i<30&&maps.size<(kind==='ice'?2:4);i++){
       const b=mk({kind,name:'gas',sd:i/4,tv:8,mE:35,rE:4});
       if(maps.has(b.belts.source)){rm(b);continue}
       maps.add(b.belts.source);
       orb(b,SR[0],(3+maps.size)*AU_SCENE,0,0);add(b);focusStart(b);frm();
       await b.atlas.job;frm();
       const tex=b.u.chartPaint.value;
       const files=SOLAR_MAPS[['Jupiter','Saturn','Uranus','Neptune'][b.belts.source]];
       const full=(await fetch(files.color,{method:'HEAD'})).ok;
       ensure(tex.image.src.endsWith(full?files.color:files.preview),'wrong giant texture');
       const width=full?(b.belts.source>=2?2048:4096):512;
       ensure(tex.image.width===width&&tex.image.height===width/2,'map resolution');
       ensure(tex.anisotropy>=1&&tex.flipY===false,'map sampling');
       ensure(b.u.vortex.value.every(v=>Math.abs(Math.hypot(v.x,v.y,v.z)-1)<1e-6&&v.w),'vortices');
       sources.push([b.atlas.label,b.u.zones.value.z,tex.anisotropy]);
     }
   }
   ensure(maps.size===4,'missing analogue');
   return sources;
 });
 await shot('gas');
 await test('Weather comparisons',()=>{
   const u=sel.u;
   const jetsGL=FS.slice(FS.indexOf('uniform vec4 zones'),FS.indexOf(cloudFieldGL));
   const render=(args,shader=jetsGL)=>probeMaterial(args,
     atlasCoords+NZ+'uniform vec3 weatherState;const vec3 vC=vec3(0.,0.,3.);\n'+shader,
     'gl_FragColor=vec4(jets(p),1.);');
   const original=render(u);
   let total=0;
   // Average absolute change in luma between adjacent latitude rows.
   const luma=i=>(original[i]*.2126+original[i+1]*.7152+original[i+2]*.0722);
   for(let i=1024;i<original.length;i+=4)total+=Math.abs(luma(i)-luma(i-1024));
   const contrast=total/(256*127);
   const one=render(u,jetsGL.replace('octaveIndex<4','octaveIndex<1'));
   const noMap=render({...u,gasSource:{value:0}});
   const noVortex=render({...u,zones:{value:u.zones.value.clone().setZ(0)}});
   const counts=[one,noMap,noVortex].map(alt=>changedPixels(original,alt,1));
   ensure(counts[0]>1000&&counts[1]>1000&&counts[2]>50,'inactive weather layer');
   ensure(contrast<10,'excessive contrast between latitude rows');
   return {samples:original.length/4,contrast,oneOctave:counts[0],withoutMap:counts[1],withoutStorms:counts[2]};
 });
 await test('Continents',async()=>{
   stellarSetup();
   const o={name:'Lake',kind:'rock',mE:1,rE:1,sd:6,tv:2,water:.45,atm:1};
   const b=stellarPlanet(SR[0],{o,a:AU_SCENE,e:0,i:0});
   // Start at the background LOD and promote the same body on selection.
   PlanetAtlas.request(b);
   await b.atlas.pending;
   ensure(b.atlas.grid.w===512,'background atlas');
   focusStart(b);frm();
   const start=performance.now();
   await b.atlas.pending;
   const milliseconds=Math.round(performance.now()-start);
   ensure(b.atlas.progress===100,'worker did not finish');
   frm();
   const width=Math.min(4096,R.capabilities.maxTextureSize);
   ensure(b.atlas.grid.w===width,'atlas resolution');
   for(const name of ['chartData','chartPaint']){
      const {image}=b.u[name].value;
      ensure(image.width===width&&image.height===width/2,'texture resolution');
   }
   const f=SurveyField.profile(b),counts={},p=V3(),d={};
   // Compare the worker output to independent direct samples on each side
   // of the strip boundaries, including the first and last rows.
   const g=b.atlas.grid;
   for(let j=0;j<width/2;j+=32){
     for(const row of [j,Math.min(j+31,width/2-1)]){
       const x=row*151%width,lon=2*Math.PI*((x+.5)/width-.5),lat=Math.PI*(.5-(row+.5)*2/width);
       p.set(Math.cos(lat)*Math.cos(lon),Math.sin(lat),-Math.cos(lat)*Math.sin(lon));
       const direct=SurveyField.macro(b.atlas.inputs,p);
       const k=4*(row*width+x);
       const h=pgClamp(Math.round(direct.bed/g.unit)+32768,0,65535);
       ensure(h===g.data[k]*256+g.data[k+1],'worker row '+row);
     }
   }
   let difference=0,sign=0,best=-10;
   for(let i=0;i<4096;i++){
     const y=(i+.5)/2048-1,r=Math.sqrt(1-y*y);
     p.set(r*Math.cos(i*2.39996),y,r*Math.sin(i*2.39996));
     const here=PlanetAtlas.read(b,p),h=SurveyField.sample(f,p,d);
     const delta=Math.abs(d.bed-here.bed-SurveyField.residual(b,p)*f.scale);
     difference=Math.max(difference,delta);
     if((h>0)!==(here.bed+SurveyField.residual(b,p)*f.scale>0))sign++;
     const name=d.zone.name;
     counts[name]=(counts[name]||0)+1;
     const day=p.clone().applyQuaternion(bq(b)).dot(b.u.uL.value);
     const score=day-Math.abs(y)-Math.abs(.7-d.moist)-d.zone.high;
     if(h>60&&score>best){best=score;window.target=p.clone()}
   }
   ensure(sign===0&&difference<1e-7,'coast or elevation mismatch');
   ensure(Object.keys(counts).length>=5,'missing biomes');
   return {counts,sign,difference,width:b.atlas.grid.w,milliseconds};
 });
 await shot('planet');
 await test('GPU elevation',()=>{
   // Run the exact atlas GLSL against the published texture. Encode
   // signed metres back to two bytes to test the CPU sampler independently.
   const b=sel,probe={value:V3()},scene=new T.Scene(),camera=new T.Camera();
   const mat=new T.ShaderMaterial({uniforms:{...b.atlas.uniforms,probe},
     vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
     fragmentShader:atlasCoords+`
       uniform vec3 probe;
       void main(){
         float m=floor(32768.5+atlasBed(normalize(probe),0.));
         gl_FragColor=vec4(floor(m/256.),mod(m,256.),0.,255.)/255.;
       }`});
   const geo=new T.PlaneGeometry(2,2),mesh=new T.Mesh(geo,mat);
   mesh.frustumCulled=false;scene.add(mesh);
   const target=new T.WebGLRenderTarget(1,1),buf=new Uint8Array(4),old=R.getRenderTarget();
   R.setRenderTarget(target);
   let max=0,coast=0;
   for(let i=0;i<64;i++){
     const a=Geodesy.frame(174*((i*23)%64)/63-87,i<2?180-360*i:(i*173)%360-180);
     probe.value.copy(a.up);
     R.render(scene,camera);R.readRenderTargetPixels(target,0,0,1,1,buf);
     const gpu=buf[0]*256+buf[1]-32768,cpu=PlanetAtlas.read(b,a.up).bed;
     if(Math.sign(gpu)!==Math.sign(cpu))coast++;
     max=Math.max(max,Math.abs(gpu-cpu));
   }
   R.setRenderTarget(old);geo.dispose();mat.dispose();target.dispose();
   ensure(!coast&&max<12,'GPU elevation mismatch '+max+' m, '+coast+' sign flips');
   return {samples:64,maxMetres:max,coast};
 });
 await test('Flora',async()=>{
   const f=SurveyField.profile(sel);
   await Promise.all([FieldModels.prepare({...f,b:{...f.b,fx:1}},true),FieldModels.prepare(f)]);
   const species=[...FieldModels.catalog,...FieldModels.alien,...FieldModels.stones];
   let meshes=0;
   for(const p of species)for(let lod=0;lod<3;lod++){
     const geo=FieldModels.make(f,{...p,taper:.3,bend:.1,asym:.13},lod);
     ensure(geo&&geo.index.count>9&&geo.attributes.position.array.every(Number.isFinite),p.shape);
     geo.dispose();meshes++;
   }
   return {models:species.length,meshes,available:FieldModels.species(f).map(p=>p.family)};
 });
 await test('Ground',()=>{
   const b=sel;
   b.grp.updateMatrixWorld(true);
   C.position.copy(window.target).multiplyScalar(3).applyMatrix4(b.mesh.matrixWorld);C.lookAt(b.pos);
   const error=landHere();
   for(let j=0;j<20;j++)SurveyFlight.step(b,.05);
   frm();
   const m=SurveyFlight.state.map;
   ensure(m.scatter?.species.length,'scatter unavailable');
   const detail={};SurveyField.sample(m.f,sl,detail);
   ensure(!m.f.gas&&m.last.step<=.31,'clipmap missing');
   return {directionError:error,agl:SurveyFlight.state.agl,biome:detail.zone.name,pools:m.scatter.pools.length};
 });
 await shot('surface');
 await test('Shared base colour',()=>{
   const orbit=sel.mesh.material,ground=SurveyFlight.state.map.material;
   for(const key of ['chartData','chartPaint','chartDatum','chartInfo','chartEco','chartSoil'])
     ensure(ground.uniforms[key]===orbit.uniforms[key],'unlinked '+key);
   const render=mat=>{
     ensure(mat.fragmentShader.includes(atlasLand)&&mat.fragmentShader.includes(atlasCoords),'different albedo shader');
     return probeMaterial(mat.uniforms,atlasCoords+NZ+'uniform vec4 province;\n'+atlasLand,
       'float h=atlasBed(p,0.);float w=max(.5,.52*fwidth(h));'+
       'float sea=chartInfo.z*(1.-smoothstep(-w,w,h));'+
       'gl_FragColor=vec4(atlasColor(p,h,sea,atlasSoil(p,h)),1.);');
   };
   const a=render(orbit),b=render(ground),differences=changedPixels(a,b);
   ensure(differences===0,'albedo mismatch');
   return {samples:a.length/4,differences};
 });
 await test('Ringed giant landing',async()=>{
   exitSurf();solar();focusStart(B.find(b=>b.name==='Saturn'));frm();
   await sel.atlas.job;
   const error=landHere();frm();
   ensure(!$('ring-observer').hidden&&!$('cruise').hidden&&$('stick-zone').hidden===!Pilot.touch,'missing HUD');
   return {error,agl:SurveyFlight.state.agl};
 });
 await shot('flight');
 if(snapshots){
   await page.setViewportSize({width:884,height:364});
   await page.waitForTimeout(150);
   await page.evaluate(()=>frm());
   await shot('hud');
 }
 for(const [width,height] of [[1280,587],[1215,500],[884,364],[720,340],[640,320],[568,320],[524,272],[390,844],[320,568],[1280,720]]){
   await page.setViewportSize({width,height});
   await page.evaluate(()=>{
     $('nav-rate').value=1200;$('nav-rate').dispatchEvent(new Event('input'));
     $('geo-open').querySelector('span').textContent='-89.9999°\n-179.9999°';
   });
   await page.waitForTimeout(140);
   const problems=await page.evaluate(()=>{
     const ids=['sr','utilities','surface-hud','stick-zone','cruise','tb'];
     const issues=[];
     if(innerWidth>innerHeight&&(innerWidth>=960||innerHeight<=500)){
       const gap=Math.abs($('tb').getBoundingClientRect().bottom-$('cruise').getBoundingClientRect().bottom);
       if(gap>1)issues.push('misaligned lower panels');
     }
     for(const [i,id] of ids.entries()){
       const a=$(id).getBoundingClientRect();
       if(a.top<0||a.left<0||a.right>innerWidth+.5||a.bottom>innerHeight+.5)issues.push(id+' clipped');
       for(const other of ids.slice(i+1)){
         const b=$(other).getBoundingClientRect();
         if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>.5&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>.5)issues.push([id,other]);
       }
     }
     for(const id of ['nav-speed','geo-open','nav-alt','cruise','tb']){
       if($(id).scrollWidth>$(id).clientWidth+1)issues.push(id+' overflow');
     }
     return issues;
   });
   console.log('HUD',width,height,problems);
   assert.deepEqual(problems,[]);
 }
 await page.setViewportSize({width:884,height:364});
 await page.locator('#geo-open').click();
 assert.equal(await page.locator('#geo-site').isVisible(),true);
 await page.locator('#geo-close').click();
 await page.locator('#ring-observer summary').click();
 assert.equal(await page.locator('#ring-coordinates').isVisible(),true);
 await page.locator('#ring-observer summary').click();
 await page.locator('[data-a=exitSurface]').click();
 await page.evaluate(()=>{ensure($('stick-zone').hidden&&$('cruise').hidden,'stale flight controls')});
 console.log('Dialogs and takeoff OK');
}).catch(error=>{console.error(error);process.exitCode=1});
