// MOBILE=1 CAPTURES=path CHROMIUM=/path/to/chromium node tests/appearance.cjs
const assert=require('node:assert/strict');
const path=require('node:path');
const run=require('./browser.cjs');
run(async page=>{
 const sample=()=>page.evaluate(()=>{
   const results=[];
   clear();
   add(mk({name:'Sun',star:ST[2]}));
   for(const kind of ['gas','ice']){
     const palettes=new Set();
     for(let sd=0;sd<60;sd++){
       const b=mk({name:'K-'+(120+sd)+'c',kind,sd,mE:50,rE:5,tilt:.35});
       const u=b.u;
       palettes.add(b.belts.palette);
       const ring={b,mix:[.4,.15,.45],metal:.04,tholin:.05,tint:new T.Color()};
       ringPalette(ring);
       results.push([kind,sd,b.tv,b.belts.palette,u.zones.value.toArray(),u.polarCaps.value.toArray(),
         ...['mist','belt','depthTint','oval'].map(k=>u[k].value.getHexString()),
         u.vortex.value.map(v=>v.toArray()),ring.tint.getHexString()]);
       rm(b);
     }
     if(palettes.size!==(kind==='ice'?5:6))throw Error('Missing palette for '+kind);
   }
   for(const kind of ['rock','airless']){
     const b=mk({name:'Probe',kind,sd:35,rE:1,mE:1,water:kind==='rock'?.46:0});
     b.pos.z=-AU_SCENE;add(b);thVis(b,0,0);AirColumn.update(b);
     if(kind==='airless'&&(b.u.at.value||b.u.viewAir.value.y))throw Error('Airless haze');
     const f=SurveyField.profile(b);
     for(const lat of [-90,-65,0,65,90]){
       const west=SurveyField.macro(f,Geodesy.frame(lat,-180).up);
       const east=SurveyField.macro(f,Geodesy.frame(lat,180).up);
       if(Math.abs(west.bed-east.bed)>1e-6)throw Error('Antimeridian mismatch');
       results.push([kind,lat,west.bed,west.climate]);
     }
     rm(b);
   }
   return results;
 });
 const before=await sample();
 await page.reload();
 await page.waitForFunction(()=>!!document.querySelector('#startOrbit')?.onclick);
 await page.evaluate(()=>document.querySelector('#startOrbit').click());
 await page.waitForFunction(()=>!document.body.classList.contains('opening'),null,{timeout:90000});
 await page.evaluate(()=>{cancelAnimationFrame(frameRequest);paused=true});
 assert.deepEqual(await sample(),before);
 console.log('Reload matched 120 giant appearances and 10 terrain samples.');
 await page.evaluate(async()=>{
   const b=mk({name:'K-145c',kind:'gas',sd:17,tv:162,mE:200,rE:9,tilt:.37});
   b.pos.set(0,0,-4*AU_SCENE);add(b);
   const r=pgxSeedRing(b,200,'ice');
   r.formation.x=1;ringProfile(r,0);
   focusStart(b);cam.th=1.025;cam.ph=1.22;
   cam.d=cam.dg=b.vr*5.7*Math.max(1,innerHeight/innerWidth);setCam();
   frm();await b.atlas.job;frm();
   if(!r.mesh.visible||!r.stable||b.u.mist.value.getHex()!==0xebc0e0)throw Error('Ring or host appearance');
   if(!$('info-chip').textContent.includes('145'))throw Error('Missing name');
 });
 if(process.env.CAPTURES)await page.screenshot({path:path.join(process.env.CAPTURES,'ring-ui.png')});
 console.log('Ring display and name OK',page.viewportSize());
}).catch(e=>{console.error(e);process.exitCode=1});
