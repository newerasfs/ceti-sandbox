// The initial system warms only the selected high resolution atlas. Other
// bodies retain lightweight previews and promote on focus. One decoder limits peaks.
const Observatory=(()=>{
 const manager=new THREE.LoadingManager();
 let queued=Promise.resolve(),progress=null;
 manager.onProgress=(url,n,total)=>{
   if(progress)progress(75+Math.round(12*n/total),'Карты планет · '+n+' из '+total);
 };
 function load(job){
   if(typeof OffscreenCanvas!=='undefined'&&typeof createImageBitmap==='function'){
     return new Promise((resolve,reject)=>{
       const worker=new Worker('js/map-worker.js');
       worker.onmessage=({data})=>{worker.terminate();data.error?reject(Error(data.error)):resolve(data)};
       worker.onerror=e=>{worker.terminate();reject(Error(e.message))};
       worker.postMessage(job);
     }).catch(()=>local(job));
   }
   return local(job);
 }
 function local(job){
   return packAtlas(job,(file,w)=>new Promise((resolve,reject)=>{
     const image=new Image();image.onerror=reject;
     image.onload=()=>{
       const c=document.createElement('canvas');c.width=w;c.height=w/2;
       const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0,w,w/2);
       resolve(ctx.getImageData(0,0,w,w/2).data);
     };image.src=file;
   }));
 }
 function desired(b){
   const mobile=matchMedia('(pointer:coarse)').matches;
   const weak=R.capabilities.maxTextureSize<4096||(navigator.deviceMemory||4)<=4;
   if(b!==sel){
     if((b.pgPx||0)<(b.atlas.grid?.w>512?110:170))return 512;
     if(weak||mobile)return b.belts&&sel?.par===b?Math.min(1024,R.capabilities.maxTextureSize):512;
     // Keep only the largest non-selected disc above preview resolution.
     if(B.some(o=>o!==sel&&o!==b&&o.pgPx>b.pgPx))return 512;
     return Math.min(2048,R.capabilities.maxTextureSize);
   }
   const width=SOLAR_MAPS[b.name].nativeWidth;
   if(b.belts)return Math.min(width,weak?2048:renderTier.level>1?4096:2048,R.capabilities.maxTextureSize);
   return Math.min(width,weak?2048:mobile?4096:8192,[1024,2048,4096,8192][renderTier.level],R.capabilities.maxTextureSize);
 }
 function request(b){
   const a=b.atlas,c=SOLAR_MAPS[b.name];
   if(!b.fx||!c)return false;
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
   for(const w of list){
     const quick=w===512,files=quick?[c.preview]:[c.color,c.spec,c.night,c.height,c.clouds].filter(Boolean);
     files.forEach(x=>manager.itemStart(x));
     queued=queued.then(async()=>{
       try{
         if(a.dead||!quick&&w!==desired(b))return;
         const f=SurveyField.profile(b);
         const g=await load({key:b.name,w,radius:f.R,scale:f.scale,config:c,base:document.baseURI,quick});
         if(a.dead||!quick&&w!==desired(b))return;
         a.retry=g.report.length?{at:performance.now()+30000,path:g.report[0]}:null;
         for(const path of g.report){manager.itemError(path);console.warn('Недоступна карта, используется доступная мозаика',path)}
         if(vm==='surf'&&sel===b&&SurveyFlight.state.map&&a.grid&&SurveyFlight.state.agl<Math.min(8000,.04*f.R))a.staged=g;
         else PlanetAtlas.publish(b,g);
       }catch(e){a.failed=true;console.warn('Ошибка картографии',b.name,e)}
       finally{files.forEach(x=>manager.itemEnd(x))}
     });
   }
   a.job=queued.finally(()=>{a.done=true;a.loading=false});
   return true;
 }
 async function warm(fn){
   progress=fn;progress(75,'Рельеф и спутниковые мозаики');
   const targets=[...new Set([sel,...B.filter(b=>b.belts||['Earth','Mars','Moon','Venus'].includes(b.name))])].filter(b=>b&&!b.star);
   for(const b of targets)request(b);
   await Promise.all(targets.map(b=>b.atlas.job));progress=null;
 }
 return {request,warm,manager};
})();
window.loadObservatory=Observatory.warm;
