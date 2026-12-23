const assert=require('node:assert/strict');
const run=require('./browser.cjs');
run(async page=>{
 const out=await page.evaluate(async()=>{
   const jobs=[],Native=window.Worker;
   window.Worker=class extends Native{
     constructor(url,options){super(url,options);jobs.push(String(url))}
   };
   const wait=ms=>new Promise(r=>setTimeout(r,ms));
   const density=$('field-density'),earth=B.find(b=>b.name==='Earth');
   const set=v=>{density.value=v;density.dispatchEvent(new Event('change',{bubbles:true}))};
   set('0');focusStart(earth);SurveyFlight.quickLand(earth);
   await earth.atlas.job;
   for(let i=0;i<500&&(!$('landing-status').hidden||!SurveyFlight.state.map?.last);i++){
     SurveyFlight.step(earth,.016);await wait(1);
   }
   const state=SurveyFlight.state,models=!!FieldModels.current;
   const workers=jobs.filter(j=>j.includes('species')).length;
   if(!state.map?.last)throw Error('ground failed to stream');
   const enabled=[...density.options].map(o=>o.value).filter(x=>+x>0);
   set(enabled[0]);SurveyFlight.step(earth,.016);
   const interrupted=FieldModels.current;
   set('0');SurveyFlight.step(earth,.016);await interrupted.promise;
   const cancelled=interrupted.controller.signal.aborted&&!FieldModels.current&&!state.map.scatter;
   let current=null;
   for(const v of enabled){
     set(v);SurveyFlight.step(earth,.016);
     if(!FieldModels.current||state.map.scatter?.density!==+v)throw Error('density '+v);
     if(current&&current!==FieldModels.current)throw Error('duplicate pack');
     current=FieldModels.current;
   }
   await current.promise;SurveyFlight.step(earth,.016);
   const ready=current.ready&&current.entries.length;
   set('0');SurveyFlight.step(earth,.016);
   const empty=!FieldModels.current&&!state.map.scatter;
   SurveyFlight.leave(true);window.Worker=Native;
   return {agl:state.agl,workers,models,cancelled,ready,empty,enabled};
 });
 console.log(out);assert.ok(Math.abs(out.agl-1.78)<.01);
 assert.equal(out.workers,0);assert.equal(out.models,false);
 assert.ok(out.cancelled&&out.empty);assert.equal(out.ready,90);
}).catch(e=>{console.error(e);process.exitCode=1});
