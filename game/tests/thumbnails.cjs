const assert=require('node:assert/strict');
require('./browser.cjs')(async page=>{
 const out=await page.evaluate(async()=>{
   const gl=R.getContext();
   if(!R.capabilities.isWebGL2)throw Error('Requires WebGL2');
   const pixels=canvas=>canvas.getContext('2d').getImageData(0,0,160,160).data;
   async function drain(){
     for(let i=0;i<600&&thumbQueue.length;i++){
       await new Promise(r=>setTimeout(r,16));pollThumbs();
     }
     if(thumbQueue.length)throw Error('fence timeout');
   }
   await drain();
   const results=[];
   for(const name of ['Mars','Jupiter']){
     const b=B.find(b=>b.name===name);
     focusStart(b);PlanetAtlas.request(b);await b.atlas.job;frm();await drain();
     // Read the same target at the same instant to isolate transport and
     // alpha/origin conversion from animation between two submissions.
     const previousCache=mapGlobeCache.get(b),ref={},read=gl.readPixels;
     gl.readPixels=function(...args){
       const pack=gl.getParameter(gl.PIXEL_PACK_BUFFER_BINDING);
       if(pack){
         const data=new Uint8Array(thumbBytes);
         gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);
         read.call(gl,...args.slice(0,6),data);
         gl.bindBuffer(gl.PIXEL_PACK_BUFFER,pack);
         if(!args[6])ref.image=ref.card=globeImage(data);
         else ref.card=globeImage(data);
       }
       return read.apply(gl,args);
     };
     const binding=gl.createBuffer();gl.bindBuffer(gl.PIXEL_PACK_BUFFER,binding);
     const state=()=>JSON.stringify([b.u.ringCenter.value,b.am.material.uniforms.pc.value,
       b.cm.material.visible,b.am.material.visible,b.pgxRing?.mesh.visible,b.pgxRing?.rear.visible]);
     const saved=state();
     renderMapGlobe(b);renderMapGlobe(b);
     if(saved!==state())throw Error('preview modified the main scene');
     gl.readPixels=read;
     const pending=thumbQueue.length,previous=mapGlobeCache.get(b)===previousCache;
     await drain();
     const same=gl.getParameter(gl.PIXEL_PACK_BUFFER_BINDING)===binding;
     gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);gl.deleteBuffer(binding);
     const cache=mapGlobeCache.get(b);
     const errors=['image','card'].map(key=>{
       const a=pixels(ref[key]),b=pixels(cache[key]);
       let diff=0,visible=0;
       for(let i=0;i<a.length;i++){if(a[i]!==b[i])diff++;if(i%4===3&&a[i])visible++}
       return {diff,visible};
     });
     results.push({name,pending,previous,same,published:cache!==previousCache,errors});
   }
   const b=B.find(b=>b.name==='Mars');mapGlobeCache.delete(b);
   renderMapGlobe(b);rm(b);await drain();
   if(mapGlobeCache.has(b))throw Error('stale preview');
   return results;
 });
 console.log(JSON.stringify(out));
 for(const r of out){
   assert.ok(r.same&&r.previous&&r.published&&r.pending===1);
   for(const e of r.errors){assert.ok(e.visible>0);assert.equal(e.diff,0)}
 }
}).catch(e=>{console.error(e);process.exitCode=1});
