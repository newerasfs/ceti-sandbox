// All image decoding, channel packing and resampling runs outside the frame loop.
async function packAtlas(job,read,signal){
 const yieldTask=()=>new Promise(resolve=>setTimeout(resolve,0));
 const {key,config:c,w,radius,scale,quick}=job;
 const path=quick?c.preview:c.color;
 const report=[];
 async function readOrNull(url,width=w){
   if(signal?.aborted)throw new DOMException('Obsolete map','AbortError');
   if(!url)return null;
   try{return await read(url,width)}
   catch(e){report.push(url);return null}
 }
 let paint=await readOrNull(path);
 const missing=!paint;
 if(!paint){
   // Use only supplied imagery. Never invent a higher resolution mosaic.
   paint=await readOrNull(quick?c.color:c.preview);
   if(!paint)throw Error('Missing atlas: '+key+' '+report.join(', '));
 }
 const data=new Uint8Array(2*w*w);
 const earth=key==='Earth',titan=key==='Titan',io=key==='Io';
 const gas=['Jupiter','Saturn','Uranus','Neptune'].includes(key);
 const aux=async url=>{
   if(quick||!url)return;
   const raw=await readOrNull(url);
   if(!raw)return;
   const a=new Uint8Array(w*w/2);
   for(let j=0;j<a.length;j++){
     if(signal&&j&&!(j&262143)){await yieldTask();if(signal.aborted)throw new DOMException('Obsolete map','AbortError')}
     a[j]=raw[j*4];
   }
   return a;
 };
 // Decode signed elevations before filtering, including across longitude zero.
 let grid;
 if(!quick&&c.gridWidth){
   const response=await fetch(new URL(c.height,job.base),{signal});
   if(!response.ok)throw Error(c.height+' HTTP '+response.status);
   grid=new Int16Array(await response.arrayBuffer());
   if(grid.length!==c.gridWidth*c.gridWidth/2)throw Error('Incorrect elevation grid size');
 }
 function interpolate(i){
   const n=c.gridWidth,x=(i%w+.5)*n/w-.5,y=(Math.floor(i/w)+.5)*n/w-.5;
   const a=Math.floor(x),b=Math.floor(y),t=x-a,v=y-b;
   const west=(a+n)%n,east=(a+1)%n,north=Math.max(0,b)*n,south=Math.min(n/2-1,b+1)*n;
   return (1-v)*((1-t)*grid[north+west]+t*grid[north+east])+v*((1-t)*grid[south+west]+t*grid[south+east]);
 }
 const dem=grid||await aux(c.height),spec=await aux(c.spec),lights=await aux(c.night),clouds=await aux(c.clouds);
 const relief=Math.min(radius*.011,scale*.21);
 const unit=grid?1:Math.max(.001,Math.min(1,scale/17000));
 for(let k=0,i=0;k<data.length;k+=4,i++){
   if(signal&&i&&!(i&65535)){await yieldTask();if(signal.aborted)throw new DOMException('Obsolete map','AbortError')}
   const r=paint[k],g=paint[k+1],b=paint[k+2];
   let h=gas?0:((r+g+b)/765-.48)*relief;
   let moist=.5;
   if(earth){
     const sea=spec?spec[i]>127:b>r*1.35&&b>g*1.09&&r<88;
     h=sea?-Math.max(3,3650*(1-Math.min(1,g/113))):Math.max(4,dem?dem[i]*34:450);
     moist=Math.min(1,Math.max(0,.56+(g-r)*.012-Math.max(0,h)/7000));
   }else if(titan){
     h=spec&&spec[i]>90?-150:Math.max(8,28+(r-65)*9);
   }else if(grid)h=interpolate(i);
   else if(dem)h=(dem[i]-128)*c.unit;
   const code=Math.min(65535,Math.max(0,32768+Math.round(h/unit)));
   data[k]=code>>8;data[k+1]=code&255;data[k+2]=io&&spec?spec[i]:255*moist;
   data[k+3]=lights?Math.max(0,lights[i]-9):0;
   paint[k+3]=clouds?clouds[i]:128;
 }
 return {w,unit,paint:new Uint8Array(paint.buffer),data,level:0,dem:!!dem,weather:!!clouds,real:true,quick,report,
    label:(quick?'Эскиз':missing?'Резервная карта':c.painted?'Карта с дорисовкой':'Мозаика')+' · '+w+' × '+w/2};
}
if(typeof document==='undefined')self.onmessage=async({data:job})=>{
 try{
   const grid=await packAtlas(job,async(path,w)=>{
     const response=await fetch(new URL(path,job.base));
     if(!response.ok)throw Error(response.status);
     const bmp=await createImageBitmap(await response.blob(),{resizeWidth:w,resizeHeight:w/2,resizeQuality:'high'});
     const ctx=new OffscreenCanvas(w,w/2).getContext('2d',{willReadFrequently:true});
     ctx.drawImage(bmp,0,0,w,w/2);bmp.close();
     return ctx.getImageData(0,0,w,w/2).data;
   });
   postMessage(grid,[grid.data.buffer,grid.paint.buffer]);
 }catch(e){postMessage({error:String(e)})}
};
