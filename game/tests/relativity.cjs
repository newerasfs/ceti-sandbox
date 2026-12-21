// CHROMIUM=/usr/bin/chromium node tests/relativity.cjs
const run=require('./browser.cjs');
const fs=require('node:fs'),path=require('node:path');
run(async page=>{
 const save=(name,data)=>{
   if(!process.env.CAPTURES)return;
   fs.mkdirSync(process.env.CAPTURES,{recursive:true});
   fs.writeFileSync(path.join(process.env.CAPTURES,name+'.png'),Buffer.from(data.split(',')[1],'base64'));
 };
 await page.evaluate(()=>{
   Math.random=SurveyField.random(1024);
   window.check=(ok,what)=>{if(!ok)throw Error(what)};
   window.finiteSystem=()=>check(B.every(b=>[b.m,b.vr,...b.pos.toArray(),...b.vel.toArray()].every(Number.isFinite)&&
     (!b.par||B.includes(b.par)))&&GS.every(b=>B.includes(b))&&SR.every(s=>B.includes(s)),'orphan or non-finite body');
   window.chooseStar=type=>{
     $('st').value=type;$('st').dispatchEvent(new Event('change'));
   };
 });
 console.log('Случайные системы',await page.evaluate(()=>{
   const results=systemStats(10000),prior=B.slice();
   check(results.empty&&results.single&&results.pulsarWet&&results.stable&&results.habitableMoons,'Редкие классы');
   check(JSON.stringify(systemPlan(631))===JSON.stringify(systemPlan('631')),'Повтор seed');
   const types=new Set();
   for(let seed=0;seed<10000;seed++){
     const {star,planets}=systemPlan(seed);
     const names=new Set([star.name]);
     function validate(list,host,hill){
       let prev;
       for(const q of list){
         check(!names.has(q.o.name),'Повтор имени');names.add(q.o.name);
         const peri=q.a*(1-q.e),apo=q.a*(1+q.e);
         check(Number.isFinite(apo)&&peri>0&&q.mass>0,'Параметры орбиты');
         if(prev){
           const gap=hill*.5*(q.a+prev.a)*Math.cbrt((q.mass+prev.mass)/(3*host.m));
           check(peri-prev.a*(1+prev.e)>=gap-1e-8,'Пересечение орбит');
         }
         if(q.moons){
           check(peri>=safePeri(star,q.o)-1e-8,'Перицентр планеты');
           validate(q.moons,{m:q.mass,p:q},WORLD_GEN.moon.spacing);
         }else{
           const p=host.p;
           if(p.o.kind==='gas')types.add(q.o.special);
           check(peri>Math.max(2.44*q.vr*Math.cbrt(p.mass/q.mass),p.vr*(p.ring?WORLD_GEN.moon.ringEdge:1)+q.vr),'Предел Роша или кольца');
           check(apo<WORLD_GEN.moon.hill*p.a*(1-p.e)*Math.cbrt(p.mass/(3*star.m)),'Сфера Хилла');
         }
         prev=q;
       }
     }
     validate(planets,star,ORBIT.hill);
     check(names.size<=WORLD_GEN.maxBodies,'Лимит тел');
   }
   check(types.size>=12&&prior.length===B.length&&prior.every((b,i)=>B[i]===b),'Типы лун и сохранность сцены');
   for(const seed of [61,646,264,631,1963,430,74,452]){
     const host=rand(seed);
     thermo(0,.01);finiteSystem();
     check(B.length===1+systemPlan(seed).planets.reduce((n,p)=>n+1+p.moons.length,0),'Количество тел');
     if(seed===61)check(B.length===1,'Пустая система');
     if(seed===646||seed===264)check(host.stable&&host.dk,'Стабильная чёрная дыра');
     for(const b of B)if(!b.star){
       check(Number.isFinite(b.T)&&elems(b).a>0,'Климат и орбита');
       const ring=b.par.pgxRing;
       if(ring)check(elems(b).a*(1-elems(b).e)>ring.outer*(1+ring.e)*b.par.vr+b.vr,'Кольца');
     }
     const wet=B.find(b=>b.special==='pulse'||WORLD_GEN.moon.living[b.special]||b.par===host&&b.water>.03&&!b.solution);
     if([631,1963,430,74,452].includes(seed)){
       check(wet&&surfaceHabitat(wet,wet.T,radiationHazard(wet).dose),'Среда '+seed);
       check(FieldModels.viable(SurveyField.profile(wet)),'Флора '+seed);
       if(seed===430)check(wet.par.kind==='rock','Луна каменистой планеты');
       if(seed===1963)check(wet.pulseMoon,'Луна у пульсара');
       select(wet);frm();
     }
     const n=B.length;
     for(let step=0;step<4;step++)advanceSimulation(1/800,1,400);
     check(B.length===n,'Потеря тела '+seed);finiteSystem();
   }
   return results;
 }));
 console.log('Editor',await page.evaluate(()=>{
   clear();A.create();A.segment(document.querySelector('[data-segment=star]'));
   check(!$('create-star').hidden,'star editor');
   chooseStar('10');uiAction('addstar').click();
   const host=sel;
   check(host.dk&&!host.stable,'standard insertion');
   chooseStar('stable');uiAction('addstar').click();
   check(sel.dk&&sel.stable&&SR.length===2,'stable companion');
   chooseStar('2');uiAction('addstar').click();check(!sel.dk&&sel.star,'star insertion');
   finiteSystem();
   A.tools();rand(264);
   const old=SR[0],planet=B.find(b=>b.kind==='gas'),sat=B.find(b=>b.par===planet);
   select(old);openRep();$('pr').firstElementChild.click();
   check(sel.dk&&!sel.stable&&SR[0]===sel&&planet.par===sel&&sat.par===planet,'primary replacement');
   check(!GS.includes(old)&&!old.grp.parent,'retired primary');
   select(planet);syncHUD();chooseStar('stable');uiAction('swapStar').click();frm();
   check(sel.stable&&sel.dk&&sat.par===sel&&sel===fol&&!B.includes(planet),'promoted planet');
   check(elems(sat,sel).a>safePeri(sel,sat,true),'promoted satellite');
   check(!catalogue.has(planet)&&!planet.grp.parent&&$('szp').hidden&&!$('bhp').hidden,'UI rebind');
   check(!NV,'unexpected collapse');A.nova();check(!NV,'compact nova');
   finiteSystem();
   clear();A.def();
   const saturn=B.find(b=>b.name==='Saturn'),shepherds=B.filter(b=>b.rail?.host===saturn);
   select(saturn);openRep();$('pr').children[1].click();frm();
   check(sel.stable&&!RNG.list.some(r=>r.b===saturn)&&shepherds.every(m=>!m.rail&&m.par===sel),'ringed parent replacement');
   finiteSystem();
   clear();chooseStar('stable');uiAction('addstar').click();
   return sel.name;
 }));
 const disk=await page.evaluate(()=>{
   const bh=sel,range=9/Math.min(1,C.aspect*1.5);
   C.zoom=1;C.clearViewOffset();hasFraming=false;
   for(const q of Object.values(BH_QUALITY)){
     const {texture}=bhRayTable(q);
     check(texture.image.data.every(Number.isFinite),'invalid lookup');
   }
   for(const a of [1.56,.32,0]){
     C.position.set(0,Math.sin(a),Math.cos(a)).multiplyScalar(range*bh.vr);
     C.up.set(0,1,0);C.lookAt(bh.pos);C.near=bh.vr*.03;C.fov=52;C.updateProjectionMatrix();C.updateMatrixWorld();
     observerLight(0);draw();
     const gl=R.getContext(),pixel=new Uint8Array(4);
     gl.readPixels(cv.width>>1,cv.height>>1,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
     const read=(x,y)=>{
       const r=cv.height/(2*range*Math.tan(26*Math.PI/180));
       gl.readPixels((cv.width>>1)+Math.round(x*r),(cv.height>>1)+Math.round(y*r),1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
       return Math.max(...pixel.slice(0,3));
     };
     check(!bh.fl.visible,'point over resolved shadow');
     if(a===1.56)check(read(0,0)<60,'face-on shadow '+pixel);
     if(a===0){
       for(const x of [-.65,-.35,0,.35,.65])
         check(read(x,x*Math.tan(bh.tilt+bh.dk.rotation.z))>100,'foreground emission '+x+' '+pixel);
       for(const y of [-.61,.61])check(read(0,y)<93,'shadow above/below disk '+pixel);
     }
     check(!gl.getError(),'WebGL error');
   }
   return cv.toDataURL();
 });
 save('Stable',disk);
 console.log('Eclipse and pulsar',await page.evaluate(()=>{
   clear();
   const s=add(mk({name:'Sun',star:ST[2]}));
   C.position.set(0,0,AU_SCENE);C.lookAt(s.pos);
   observerLight(0);
   check(s.fl.visible&&s.fl.material.depthTest,'visible source');
   const p=add(mk({name:'Transit',kind:'rock',mE:1,rE:1,atm:0,water:0}));
   p.pos.copy(C.position);p.pos.z-=p.vr*10;
   observerLight(.001);
   check(!s.fl.visible&&!s.crn.visible&&s.transmission===0,'leaking eclipse');
   p.pos.x+=p.vr*3;observerLight(0);check(s.fl.visible,'eclipse recovery');
   clear();
   const ns=add(mk({name:'NS',star:ST[6]}));
   C.lookAt(ns.pos);
   for(const rate of [1/secondsPerYear,7/365.25]){
     pulsarTime.value=0;
     for(let i=0;i<48;i++)advanceSimulation(.01,rate,1000);
     observerLight(0);
     check(ns.fl.material.uniforms.pulse.value>.97,'slow beat');
     advanceSimulation(.24,rate,1000);observerLight(0);
     check(ns.fl.material.uniforms.pulse.value<.01,'missing trough');
   }
   clear();const star=add(mk({name:'Framing',star:ST[8]}));select(star);A.nova();
   check(Math.abs(NV.year*18*365.25-42)<.001,'simulation duration');
   advanceSimulation(4,NV.year,10000);frameNova();
   check(NV.framing&&cam.dg>2*NV.r,'follow');
   cam.dg*=.7;const user=cam.dg;frameNova();
   check(!NV.framing&&cam.dg===user,'zoom override');
   clear();return 'occlusion, pulse and framing OK';
 }));
 for(const [type,remnant] of [[8,'ns'],[9,'bh'],[2,'neb'],[5,'Ia']]){
   await page.evaluate(({type,remnant})=>{
     clear();paused=true;
     const star=type===9?starModel(9,12):ST[type];
     const s=add(mk({name:'Supernova',star}));select(s);A.nova();
     check(NV.o===remnant,'remnant routing');
     const dt=advanceSimulation(.2,NOVA.year,0);
     check(Math.abs(NV.t-dt/NOVA.year)<1e-8,'budgeted clock');
     window.captureNova=t=>{
       const years=(t-NV.t)*NOVA.year;
       const done=advanceSimulation(years/2,2,10000);
       check(Math.abs(done-years)<1e-10,'time scaling');
       const r=NV?.r??s.vr;
       view(Math.max(3.2*r/Math.min(1,C.aspect),s.vr*6));setCam();frm();
       const stamp=()=>[NV?.t,NV?.r,NV?.sh?.material.uniforms.age.value,stellarTime.value,simClock.years,sel?.rk,sel?.spin?.rotation.y].join('/');
       const before=stamp();
       frm();const img=cv.toDataURL();
       for(let i=0;i<3;i++){adjustOrbitResolution(.2);frm()}
       check(before===stamp()&&img===cv.toDataURL(),'paused frame changed '+remnant+' '+t);
       check(!R.getContext().getError(),'shader');
       finiteSystem();
       return img;
     };
   },{type,remnant});
   for(const t of remnant==='ns'?[1.2,1.8,4.2,9,17]:[4.2]){
     const img=await page.evaluate(t=>captureNova(t),t);
     if(remnant==='ns'&&t===1.8)save('Ignition',img);
     if(remnant==='ns'&&t===4.2)save('Ejecta',img);
     if(remnant==='ns'&&t===9)save('Nebula',img);
   }
   console.log(remnant,await page.evaluate(remnant=>{
     const shell=NV.sh;
     advanceSimulation(19,NOVA.year,10000);
     check(!NV&&shell.parent===S&&nebulae[0].sh===shell,'volume not retained');
     check(remnant==='neb'||remnant==='Ia'?SR.length===0:SR.length===1&&SR[0].rk===1&&
       !!(remnant==='bh'?SR[0].dk:SR[0].spin),'remnant');
     clear();
     check(!shell.parent&&nebulae.length===0,'volume leaked into new system');
     restoreNebulae();
     check(nebulae.length===1&&nebulae[0].o===remnant,'lost nebula');
     finiteSystem();
     return 'paused frames identical, cleanup OK';
   },remnant));
 }
 await page.evaluate(()=>{
   clear();select(add(mk({name:'old',star:ST[7]})));A.nova();
   advanceSimulation(2,NOVA.year,10000);
   const sh=NV.sh;replaceBody(sel,compactPreset(true));
   check(!NV&&!sh.parent&&sel.stable,'replace active supernova');
   clear();finiteSystem();
   $('rep').checked=false;
   const bh=make(compactPreset(false));
   $('rep').checked=true;
   const next=make(compactPreset(true));
   check(next===sel&&next.stable&&B.length===1&&!B.includes(bh),'runtime replacement');
   $('rep').checked=false;
   clear();
 });
}).catch(e=>{console.error(e);process.exitCode=1});
