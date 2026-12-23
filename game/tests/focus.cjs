const assert=require('node:assert/strict');
require('./browser.cjs')(async page=>{
 const out=await page.evaluate(async()=>{
   const all=['Mars','Earth','Jupiter','Saturn','Neptune','Uranus'].map(name=>B.find(b=>b.name===name));
   const metrics=[],samples=[],datum=[],sea=[],regeneration=[];
   const solve=pgSolveSea;
   pgSolveSea=function(...args){
     const t=performance.now();
     try{return solve(...args)}finally{sea.push(performance.now()-t)}
   };
   function record(){
     const buffers=new Set(),textures=new Set();
     let cpu=0,gpu=0;
     function count(a){
       if(!a?.buffer||buffers.has(a.buffer))return;
       buffers.add(a.buffer);cpu+=a.buffer.byteLength;
     }
     for(const b of B)if(b.atlas){
       const a=b.atlas;
       for(const g of [a.grid,a.staged,a.preview]){count(g?.paint);count(g?.data)}
       for(const key of ['chartPaint','chartData','chartOld']){
         const tex=a.uniforms[key].value;
         if(!tex?.image||textures.has(tex))continue;
         textures.add(tex);count(tex.image.data);
         gpu+=tex.image.width*tex.image.height*4*(tex.generateMipmaps?4/3:1);
       }
     }
     metrics.push([cpu,Math.round(gpu),Observatory.stats?.inFlightBytes||0]);
   }
   const original=PlanetAtlas.publish;
   PlanetAtlas.publish=(b,g)=>{
     if(b.atlas.dead)throw Error('dead atlas publication');
     original(b,g);record();
   };
   // Cycle full decodes and enforce off-focus demand without rendering.
   for(let j=0;j<20;j++){
     const target=all[j%all.length],t=performance.now();
     select(target);target.pgPx=300;
     for(const b of all)if(b!==target){b.pgPx=0;PlanetAtlas.request(b)}
     PlanetAtlas.request(target);
     await Promise.all(all.map(b=>b.atlas.job));
     for(const b of all)PlanetAtlas.update(b);
     const start=performance.now();syncTerrainDatum(target);
     datum.push(performance.now()-start);
     samples.push([target.name,target.atlas.grid?.w,performance.now()-t]);
     if(target.atlas.failed||target.atlas.loading||!target.atlas.grid)throw Error(target.name);
     record();
   }
   const rapid=[];
   for(let j=0;j<20;j++){
     const b=all[j%all.length];select(b);PlanetAtlas.request(b);
     rapid.push(b.atlas.job);await new Promise(r=>setTimeout(r,5));
   }
   await Promise.all(rapid);
   await new Promise(r=>setTimeout(r,500));
   for(const b of all){b.pgPx=b===sel?300:0;PlanetAtlas.update(b)}
   await Promise.all(all.map(b=>b.atlas.job));record();
   const settled=metrics.at(-1),decode={...Observatory.stats,queued:Observatory.queued};
   const names=[];
   for(let i=0;i<20;i++){
     Math.random=SurveyField.random(1024);
     const t=performance.now();if(i%2)rand(123);else solar();
     regeneration.push(performance.now()-t);
     const order=B.map(b=>b.name).join('|');
     if(names[i%2]&&names[i%2]!==order)throw Error('order changed');
     names[i%2]=order;
     if(SR.length!==B.filter(b=>b.star).length)throw Error('star registry');
   }
   await Promise.all(B.map(b=>b.atlas?.job));
   return {decode,samples,metrics,settled,datum,sea,regeneration,peak:settled.map((v,i)=>Math.max(...metrics.map(m=>m[i])))};
 });
 console.log(JSON.stringify(out));assert.equal(out.samples.length,20);
 if(out.decode.queued!==undefined)assert.equal(out.decode.queued,0);
}).catch(e=>{console.error(e);process.exitCode=1});
