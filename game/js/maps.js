// The initial system warms only the selected high resolution atlas. Other
// bodies retain lightweight previews and promote on focus. One decoder limits peaks.
const Observatory=(()=>{
 const manager=new THREE.LoadingManager();
 const queue=[];
 let running=null,decoder=null,progress=null;
 const stats={cancelled:0,decoded:0,decodeMs:0,inFlightBytes:0};
 manager.onProgress=(url,n,total)=>{
   if(progress)progress(75+Math.round(12*n/total),'Карты планет · '+n+' из '+total);
 };
 function load(job,signal){
   if(typeof Worker==='undefined'||typeof OffscreenCanvas==='undefined'||typeof createImageBitmap!=='function')
     return local(job,signal);
   return new Promise((resolve,reject)=>{
     const worker=decoder??=new Worker('js/map-worker.js');
     function finish(error,data){
       signal.removeEventListener('abort',cancel);
       worker.onmessage=worker.onerror=worker.onmessageerror=null;
       if(error){worker.terminate();decoder=null;reject(error)}
       else resolve(data);
     }
     function cancel(){finish(new DOMException('Obsolete map','AbortError'))}
     signal.addEventListener('abort',cancel,{once:true});
     worker.onmessage=({data})=>finish(data.error&&Error(data.error),data);
     worker.onerror=e=>{e.preventDefault();finish(Error(e.message))};
     worker.onmessageerror=()=>finish(Error('Map transfer'));
     try{worker.postMessage(job)}catch(e){finish(e)}
   }).catch(error=>{
     if(signal.aborted)throw error;
     return local(job,signal);
   });
 }
 function local(job,signal){
   return packAtlas(job,(file,w)=>new Promise((resolve,reject)=>{
     const image=new Image();
     const cancel=()=>{image.src='';reject(new DOMException('Obsolete map','AbortError'))};
     if(signal.aborted)return cancel();
     signal.addEventListener('abort',cancel,{once:true});
     image.onerror=()=>{signal.removeEventListener('abort',cancel);reject(Error(file))};
     image.onload=()=>{
       signal.removeEventListener('abort',cancel);
       try{
         const c=document.createElement('canvas');c.width=w;c.height=w/2;
         const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0,w,w/2);
         resolve(ctx.getImageData(0,0,w,w/2).data);
       }catch(error){reject(error)}
     };image.src=file;
   }),signal);
 }
 function desired(b){
   const weak=matchMedia('(pointer:coarse)').matches||R.capabilities.maxTextureSize<4096||navigator.deviceMemory<=4;
   if(b!==sel){
     if((b.pgPx||0)<(b.atlas.grid?.w>512?110:170))return 512;
     if(weak)return b.belts&&sel?.par===b?Math.min(1024,R.capabilities.maxTextureSize):512;
     // Keep only the largest non-selected disc above preview resolution.
     if(B.some(o=>o!==sel&&o!==b&&o.pgPx>b.pgPx))return 512;
     return Math.min(2048,R.capabilities.maxTextureSize);
   }
   const width=SOLAR_MAPS[b.name].nativeWidth;
   if(b.belts)return Math.min(width,weak?2048:renderTier.level>1?4096:2048,R.capabilities.maxTextureSize);
   return Math.min(width,weak?2048:8192,[1024,2048,4096,8192][renderTier.level],R.capabilities.maxTextureSize);
 }
 // Only the active task owns a decoder. Queue entries own their manager
 // items until the single finally below, including cancellation and failure.
 function prioritize(){
   if(running&&!running.quick&&running.b!==sel&&running.w!==desired(running.b))
     running.controller.abort();
 }
 async function drain(){
   if(running)return;
   while(queue.length){
     let idx=queue.findIndex(q=>q.b===sel&&(q.quick||!progress));
     if(progress&&idx<0)idx=queue.findIndex(q=>q.quick);
     running=queue.splice(Math.max(0,idx),1)[0];
     const {b,w,quick,files,controller,resolve}=running,a=b.atlas,signal=controller.signal;
     const stale=()=>signal.aborted||a.dead||a.controller!==controller||!quick&&w!==desired(b);
     try{
       if(stale())continue;
       const start=performance.now(),f=SurveyField.profile(b);
       stats.inFlightBytes=4*w*w;
       const g=await load({key:b.name,w,radius:f.R,scale:f.scale,config:SOLAR_MAPS[b.name],base:document.baseURI,quick},signal);
       stats.decodeMs+=performance.now()-start;stats.decoded++;
       if(stale())continue;
       a.retry=g.report.length?{at:performance.now()+30000,path:g.report[0]}:null;
       for(const path of g.report){manager.itemError(path);console.warn('Недоступна карта, используется доступная мозаика',path)}
       if(vm==='surf'&&sel===b&&SurveyFlight.state.map&&a.grid&&SurveyFlight.state.agl<Math.min(8000,.04*f.R))a.staged=g;
       else PlanetAtlas.publish(b,g);
     }catch(e){
       if(!stale()){a.failed=true;console.warn('Ошибка картографии',b.name,e)}
     }finally{
       if(signal.aborted)stats.cancelled++;
       stats.inFlightBytes=0;files.forEach(x=>manager.itemEnd(x));resolve();running=null;
     }
   }
 }
 function request(b){
   const a=b.atlas,c=SOLAR_MAPS[b.name];
   if(!b.fx||!c)return false;
   if(b===sel)prioritize();
   if(a.dead||a.loading||a.staged||a.failed)return true;
   if(a.grid?.w===desired(b)&&!a.reload){
     // Retry a missing local file only for the current planet. Server changes
     // are applied on the same safe boundary as ordinary LOD promotion.
     if(b===sel&&a.retry&&performance.now()>a.retry.at){
       const check=a.retry;check.at=performance.now()+30000;
       fetch(check.path,{method:'HEAD',cache:'no-store'}).then(response=>{
         if(a.retry===check&&response.ok){a.retry=null;a.reload=true}
       }).catch(()=>{});
     }
     return true;
   }
   a.reload=false;
   const full=desired(b),list=a.grid?[full]:full>512?[512,full]:[512];
   a.started=a.loading=true;a.done=false;
   const controller=a.controller=new AbortController();
   const tasks=list.map(w=>new Promise(resolve=>{
     const quick=w===512,files=quick?[c.preview]:[c.color,c.spec,c.night,c.height,c.clouds].filter(Boolean);
     files.forEach(x=>manager.itemStart(x));
     queue.push({b,w,quick,controller,files,resolve});
   }));
   a.previewReady=tasks[0];
   a.job=Promise.all(tasks).finally(()=>{
     if(a.controller!==controller)return;
     a.controller=null;a.done=true;a.loading=false;
     // A prewarmed giant can become the landing target during its preview.
     // Keep the original promise pending through that promotion.
     if(!a.dead&&!a.failed&&!a.staged&&b===sel&&a.grid?.w!==desired(b)){
       request(b);return a.job;
     }
   });
   drain();
   return true;
 }
 async function warm(fn){
   progress=fn;progress(75,'Рельеф и спутниковые мозаики');
   const targets=[...new Set([sel,...B.filter(b=>b.belts||['Earth','Mars','Moon','Venus'].includes(b.name))])].filter(b=>b&&!b.star);
   for(const b of targets)request(b);
   await Promise.all(targets.map(b=>b.atlas.previewReady));progress=null;
 }
 return {request,warm,manager,stats,get queued(){return queue.length+Number(!!running)}};
})();
window.loadObservatory=Observatory.warm;
