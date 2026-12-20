const assert=require('node:assert/strict');
require('./browser.cjs')(async page=>{
 const check=await page.evaluate(()=>{
   const pan=B.find(b=>b.name==='Пан'),sat=B.find(b=>b.name==='Saturn'),jup=B.find(b=>b.name==='Jupiter');
   const start=pan.rail.lon;let err=0;
   for(let i=0;i<4096;i++){
     railStep(pan,.015/365.25);
     err=Math.max(err,Math.abs(pan.pos.distanceTo(sat.pos)/sat.vr*SAT_EQ-133584));
   }
   pan.rail.lon=start;railStep(pan,0);
   return {primary:par(pan).name,assignment:pan.rail.host.name,km:pan.rail.km,err,
      previews:[sat,jup].map(b=>b.atlas.grid?.w),distanceJupiter:pan.pos.distanceTo(jup.pos)/AU_SCENE};
 });
 console.log(check);assert.equal(check.primary,'Saturn');assert.equal(check.assignment,'Saturn');
 assert.ok(check.err<.001&&check.previews.every(w=>w>=512));
 for(const name of ['Пан','Jupiter','Saturn']){
   const state=await page.evaluate(async name=>{
     const b=B.find(o=>o.name===name);
     if(name==='Пан'){
       const host=b.rail.host;
       const sun=mainStar().pos.clone().sub(host.pos).applyAxisAngle(pgxZ,-host.tilt);
       b.rail.lon=Math.atan2(sun.x,sun.z)-.24;railStep(b,0);
     }
     focusStart(b);cam.o.setScalar(0);
     if(name==='Пан'){
       const dir=b.pos.clone().sub(b.par.pos).normalize().applyAxisAngle(b.par.pgxRing.axis,.50);
       dir.addScaledVector(b.par.pgxRing.axis,.16).normalize();
       cam.th=Math.atan2(dir.z,dir.x);cam.ph=Math.acos(dir.y);
     }
     if(name==='Jupiter'){
       // Sample a rotational phase that includes the Great Red Spot.
       b.mesh.rotation.y=-cam.th+1.22;
       cam.ph=1.49;
     }cam.d=cam.dg=b.vr*(name==='Пан'?5:name==='Jupiter'?3.45:5.7);
     setCam();C.updateMatrixWorld();frm();
     const g=b.rail?.host||b;
     for(let i=0;i<2;i++){
       for(const o of new Set([b,g])){PlanetAtlas.request(o);await o.atlas.job}
       frm();
     }
     return {name,body:$('info-chip').querySelector('.cl').textContent,atlas:g.atlas.grid?.w,real:g.atlas.grid?.real,
       path:SOLAR_MAPS[g.name].color,loaded:g.u.chartInfo.value.x,synthetic:g.u.gasSource.value,errors:g.atlas.grid?.report};
   },name);
   console.log(state);assert.ok(state.real&&state.loaded>=512&&!state.synthetic&&!state.errors.length);
   if(name==='Пан')assert.ok(state.body.includes('Сатурна'));
   if(process.env.CAPTURE)await page.screenshot({path:process.env.CAPTURE+'/'+(name==='Пан'?'Pan':name)+'.png'});
 }
}).catch(e=>{console.error(e);process.exitCode=1});
