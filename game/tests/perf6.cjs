// Последовательные кадры с ожиданием GPU. Запускать отдельно для каждого профиля.
const run=require('./browser.cjs');
run(async page=>{
 const result=await page.evaluate(async()=>{
   focusStart(B.find(b=>b.name==='Mars'));cam.o.setScalar(0);C.updateMatrixWorld();
   PlanetAtlas.request(sel);await sel.atlas.job;
   const gl=R.getContext(),pixel=new Uint8Array(4),ext=gl.getExtension('WEBGL_debug_renderer_info');
   function render(){frm();gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)}
   function measure(){
     render();const samples=[];
     for(let i=0;i<5;i++){
       const t=performance.now();render();samples.push(Math.round(performance.now()-t));
     }
     return {samples,fps:5000/samples.reduce((a,b)=>a+b)};
   }
   const clean=measure();
   brush=11;
   for(let j=0;j<20&&MatterBrush.nodes.length<MatterBrush.cap;j++){
     const e={clientX:innerWidth*.5-110,clientY:innerHeight*.5-100+10*j,pointerId:1};
     MatterBrush.paint(e,true);e.clientX+=220;MatterBrush.paint(e);MatterBrush.end();
   }
   brush=-1;
   const painted=measure();
   return {driver:ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),width:gl.drawingBufferWidth,height:gl.drawingBufferHeight,
     touch:Pilot.touch,tier:renderTier.level,particles:MatterBrush.nodes.length,clean,painted};
 });
 console.log(JSON.stringify(result));
}).catch(e=>{console.error(e);process.exitCode=1});
