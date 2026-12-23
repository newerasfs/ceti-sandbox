const assert=require('node:assert/strict');
const run=require('./browser.cjs');
run(async page=>{
 const out=await page.evaluate(async()=>{
   const earth=B.find(b=>b.name==='Earth');
   focusStart(earth);SurveyFlight.quickLand(earth);
   await Promise.all([FieldModels.current.promise,earth.atlas.job]);
   for(let i=0;i<500&&!$('landing-status').hidden;i++)SurveyFlight.step(earth,.016);
   const models=FieldModels.current.models.size,agl=SurveyFlight.state.agl;
   if(!$('landing-status').hidden||!SurveyFlight.state.map?.last)throw Error('ground');
   SurveyFlight.leave(true);
   const gl=R.getContext(),loss=gl.getExtension('WEBGL_lose_context');
   if(!loss)throw Error('WEBGL_lose_context not supported');
   stopFrames();renderMapGlobe(earth);
   const once=name=>new Promise(resolve=>cv.addEventListener(name,resolve,{once:true}));
   const lost=once('webglcontextlost');
   loss.loseContext();await lost;
   if(!contextLost||thumbQueue.length||frameRequest!=null)throw Error('lost context retained work');
   const restored=once('webglcontextrestored');
   await new Promise(resolve=>setTimeout(resolve,200));
   loss.restoreContext();await restored;
   if(contextLost||frameRequest==null)throw Error('restore failed');
   dispatchEvent(new Event('ceti-pause'));
   clk.oldTime-=60000;
   dispatchEvent(new Event('ceti-resume'));
   const first=frameRequest;
   dispatchEvent(new Event('ceti-resume'));dispatchEvent(new Event('pageshow'));
   if(!first||frameRequest!==first||clk.getDelta()>1)throw Error('duplicate or catch-up');
   stopFrames();
   // Verify that the renderer can actually draw after losing its buffers.
   frm();
   return {models,agl,pending:Observatory.queued,gl:gl.getError(),width:earth.atlas.grid.w};
 });
 console.log(out);assert.equal(out.models,270);assert.ok(Math.abs(out.agl-1.78)<.005);
 assert.equal(out.gl,0);assert.ok(out.width>=1024);
},{setup:()=>{window.Worker=undefined}}).catch(e=>{console.error(e);process.exitCode=1});
