const run=require('./browser.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
run(async page=>{
 const output=await page.evaluate(async()=>{
   Math.random=SurveyField.random(73593);clear();
   const star=add(mk({name:'Sun',star:ST[2]}));
   const b=mk({name:'Haze',kind:'cryo',sd:2,tv:12,rE:1,mE:1,titanProfile:0,tilt:0});
   b.pos.set(-10*AU_SCENE,-.8*AU_SCENE,0);add(b);
   const moon=mk({name:'Moonlet',kind:'airless',sd:13,tv:29,rE:.39,mE:.04,atm:0});
   moon.pos.copy(b.pos).addScaledVector(V3(.74,.12,.66).normalize(),b.vr*8);add(moon);
   const ring=pgxSeedRing(b,50,'ice');ring.formation.x=1;ringProfile(ring,0);
   focusStart(b);frm();await b.atlas.pending;
   const up=V3(1,.31,0).normalize();
   C.position.copy(b.pos).addScaledVector(up,b.vr*1.35);C.lookAt(b.pos);
   SurveyFlight.quickLand(b);
   for(let i=0;i<120&&!$('landing-status').hidden;i++)SurveyFlight.step(b,.05);
   const direction=V3(1,-.28,.25).normalize();
   C.up.set(0,1,0);C.lookAt(C.position.clone().add(direction));C.fov=83;C.zoom=1;
   C.updateProjectionMatrix();C.updateMatrixWorld();observerLight(.1);pgxDraw(0);
   const w=512,h=256,rt=new T.WebGLRenderTarget(w,h),prevTarget=R.getRenderTarget(),oldCP=CP;
   CP=null;R.setRenderTarget(rt);
   function pixels(){
     draw();
     const pixels=new Uint8Array(w*h*4);
     R.readRenderTargetPixels(rt,0,0,w,h,pixels);
     return pixels;
   }
   function compare(a,b){
     let peak=0,count=0;
     for(let i=0;i<a.length;i+=4){
       const diff=Math.max(...[0,1,2].map(c=>Math.abs(a[i+c]-b[i+c])));
       peak=Math.max(peak,diff);if(diff>1)count++;
     }
     return {count,peak};
   }
   const result={};
   for(const id of [0,4]){
     const profile=b.hazeProfile=TITAN_PROFILES[id];b.atm=profile.pressure;
     Object.assign(b.surfaceTraits,{opacity:profile.opacity,deck:profile.deck,circulation:profile.circulation});
     b.optical=null;thVis(b,0,0);AirColumn.update(b);observerLight(.1);
     const original=pixels();
     moon.grp.visible=false;
     const noMoon=pixels();moon.grp.visible=true;
     ring.rear.visible=ring.mesh.visible=false;
     const noRing=pixels();pgxUpdateRingShadow(ring);
     // Keep the illumination and observer light fixed. Only remove the
     // projected photosphere and the sky shader's sub-pixel disc.
     star.grp.visible=false;
     const fs=b.am.material.fragmentShader;
     b.am.material.fragmentShader=fs.replace('sky+=through*solarRGB*disc*1.62','sky+=through*solarRGB*disc*0.');
     b.am.material.needsUpdate=true;
     const noStar=pixels();
     b.am.material.fragmentShader=fs;b.am.material.needsUpdate=true;star.grp.visible=true;
     result[id]={moon:compare(original,noMoon),ring:compare(original,noRing),sun:compare(original,noStar)};
   }
   R.setRenderTarget(prevTarget);rt.dispose();CP=oldCP;draw();
   return result;
 });
 console.log('Zenith test, number of pixels with >1 code change and peak channel difference',output);
 if(process.env.CAPTURES)await page.screenshot({path:path.join(process.env.CAPTURES,'haze.png')});
 for(const key of ['moon','ring','sun']){
   assert(output[0][key].peak>1,key+' missing through lighter haze');
   assert(output[4][key].peak<output[0][key].peak,key+' not attenuated');
 }
}).catch(e=>{console.error(e);process.exitCode=1});
