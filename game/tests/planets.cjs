// Fixed lighting, temperature and time for comparable orbital captures.
// CAPTURES=path CHROMIUM=/path/to/chromium node tests/planets.cjs
const fs=require('node:fs'),path=require('node:path');
const run=require('./browser.cjs');
const {CAPTURES,SEEDS,TYPES,BENCH,SIZE,VIEWS,ATLAS}=process.env;
const examples={
 gas:[2,10,17,9,14,1],ice:[2,10,9,14,1,16],
 mars:[10,14,20,21,9,4],desert:[2,3,7,21,13,6],
 ocean:[1,3,5,7,9,11]
};
const types=(TYPES||'gas,ice,habitable,ammonia,super,mars,desert,ocean,frost').split(',');
if(CAPTURES)fs.mkdirSync(CAPTURES,{recursive:true});
run(async page=>{
 await page.evaluate(tier=>{
   if(tier&&tier!=='all')renderTier=renderTiers[tier];
   clear(); Math.random=SurveyField.random(1024);
   const star=add(mk({name:'Sun',star:ST[2]}));
   TU.value=0;
   const scene=new T.Scene(),camera=new T.PerspectiveCamera(26,1,.01,100);
   const target=new T.WebGLRenderTarget(1,1);
   const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
   // Keep the previous material alive through the next draw to avoid
   // forcing a new shader compilation between every pair of seeds.
   let previous;
   window.releasePrevious=()=>{if(previous)rm(previous)};
   window.subject=async(type,sd,width,tier)=>{
     if(tier)renderTier=renderTiers[tier];
     const tv=(sd*37+13)%240;
     const o={name:'Test',kind:'rock',rE:1,mE:1,sd,tv,water:0,atm:1,tilt:0};
     let temp=288;
     switch(type){
       case 'Earth':Object.assign(o,{name:type,fx:1,water:.71,tv:0});break;
       case 'Mars':Object.assign(o,{name:type,fx:1,rE:.53,mE:.107,atm:.006,tv:1});temp=212;break;
       case 'gas':Object.assign(o,{kind:type,rE:9,mE:200});temp=149;break;
       case 'ice':Object.assign(o,{kind:type,rE:4,mE:16});temp=81;break;
       case 'habitable':o.water=.54;break;
       case 'ammonia':{
         const key=sd%2?'ammonia':'mixed';
         Object.assign(o,{variant:key,water:sd%2?.94:.6,atm:1.3,solution:oceanChemistry[key],freeze:WORLD_TYPES[key].freeze});
         temp=225;break;
       }
       case 'super':Object.assign(o,{rE:1.8,mE:7,atm:1.45,hydrogen:sd%3===0});temp=271;break;
       case 'mars':Object.assign(o,{rE:.62,mE:.23,atm:.012});temp=221;break;
       case 'desert':temp=335;o.atm=.28;break;
       case 'ocean':o.variant=oceanKeys[(sd-1)%12];o.water=WORLD_TYPES[o.variant].water[0];break;
       case 'opal':Object.assign(o,{variant:type,water:.76,freeze:WORLD_TYPES[type].freeze});break;
       case 'beltsea':Object.assign(o,{variant:type,water:.42,freeze:WORLD_TYPES[type].freeze});temp=247;break;
       case 'frost':o.water=.51;temp=230;break;
       case 'airless':o.kind=type;o.atm=0;temp=260;break;
       default:throw Error(type);
     }
     const b=mk(o);b.pos.z=-AU_SCENE;add(b);b.T=b.Ti=temp;
     b.cls=cls(b);thVis(b,0,0);updateSeasons(b);
     const u=b.u;
     if(!b.belts&&!b.fx&&width){
       const f=SurveyField.profile(b),painter=terrainKernel.painter(f,width);
       for(let j=0;j<width/2;j++)painter.row(j);
       painter.grid.quick=true;PlanetAtlas.publish(b,painter.grid);
     }else{
       if(b.fx)sel=b;PlanetAtlas.request(b);await (b.atlas.job||b.atlas.pending);
     }
     if(b.fx){b.u.chartMode.value.y=1;b.atlas.switchTime=0}
     if(b.pg){
       const g=b.pg;pgSetup(b,g);pgPack(g,g.n);
       if(!g.vtf)pgCpu(g,g.n);
       pgFlush(g);g.mix=1;b.mesh.geometry=pgGeometryFor(b,190);
     }
     C.position.copy(b.pos);C.position.z+=b.vr*5;
     ringDraw.focal=950;
     b.pgPx=190;b.previewPass=true;planetView(b);b.previewPass=false;
     b.mesh.rotation.set(0,0,0);b.gl.visible=false;
     scene.add(b.mesh);b.mesh.position.set(0,0,0);
     u.ringCenter.value.set(0,0,0);
     if(type==='airless'&&(b.am.material.visible||b.cm.material.visible))throw Error('Airless shell');
     if(['habitable','mars','desert','super','ammonia','ocean','opal'].includes(type)){
       if(!b.am.material.visible||b.visualAir<1.015||b.visualAir>1.05)throw Error('Atmospheric extent');
     }
     window.drop=()=>{
       scene.remove(b.mesh);
       if(b.pgxRing)scene.remove(b.pgxRing.mesh,b.pgxRing.rear);
       releasePrevious();previous=b;
     };
     window.capture=(view,size,bench,film)=>{
       if(film){
         if(!CP)throw Error('Composer unavailable');
         R.setPixelRatio(1);R.setSize(size,size,false);
         CP.setPixelRatio(1);CP.setSize(size,size);
         CP.passes[0].scene=scene;CP.passes[0].camera=camera;
         CP.passes[1].setSize(Math.round(size*renderTier.bloom),Math.round(size*renderTier.bloom));
         CP.passes[2].resetExposure?.();
       }
       target.setSize(size,size);R.setRenderTarget(target);
       const ref=view==='reference';
       const direction=ref?(type==='Earth'?[.132,.349,.94]:[-.269,-.21,.92]):({Earth:[.68,.37,-.63],Mars:[.53,.1,1],north:[0,1,0],south:[0,-1,0],seam:[-1,0,0],rings:[.28,.39,1],close:[.08,.12,1]})[view]||(type==='Earth'?[.68,.37,-.63]:[0,0,1]);
       const rings=view==='rings';
       b.cm.visible=view!=='clear';
       if(rings&&!b.pgxRing){
         const ring=pgxSeedRing(b,50,'ice');
         ring.formation.x=1;ringProfile(ring,0);
         scene.add(ring.mesh,ring.rear);
       }
       const reach=rings?2.54:view==='far'?4.4:view==='close'?.55:1.16;
       camera.position.fromArray(direction).normalize().multiplyScalar(b.vr*reach/Math.sin(camera.fov*Math.PI/360));
       camera.near=b.vr*.05;camera.far=b.vr*50;
       camera.up.set(rings?-.28:0,1,0);
       if(ref&&type==='Mars')camera.up.set(.43,1.,.18);
       if(direction[1]===1||direction[1]===-1)camera.up.set(0,0,-direction[1]);
       camera.lookAt(ZERO);camera.updateProjectionMatrix();camera.updateMatrixWorld();
       if(ref)u.uL.value.set(type==='Earth'?-.45:.67,type==='Earth'?.168:.51,.77).normalize().applyQuaternion(camera.quaternion);
       else u.uL.value.set(view==='crescent'?-.9:-.65,.32,view==='night'?-4:view==='terminator'?0:view==='crescent'?-.53:.75).normalize().applyQuaternion(camera.quaternion);
       if(rings){
         const ring=b.pgxRing;
         ringDraw.star=star;
         const q={view:new T.Matrix3().setFromMatrix4(camera.matrixWorldInverse),
           focal:size*camera.projectionMatrix.elements[5]/2,dpr:1,quality:1,star,
           fromHost:camera.position.clone(),bx:V3(),by:V3(),bz:V3(),p:V3(),camera};
         if(!pgxUpdateRingShadow(ring,q))throw Error('Invisible ring');
         ring.mesh.position.set(0,0,0);ring.rear.position.set(0,0,0);
       }
       const pixels=new Uint8Array(4*size*size);
       function render(){
         if(film){
           R.setRenderTarget(null);CP.render(1/60);
           const gl=R.getContext();gl.readPixels(0,0,size,size,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
           return;
         }
         R.render(scene,camera);
         R.readRenderTargetPixels(target,0,0,size,size,pixels);
       }
       render();
       // A small fraction of a projected pixel of spin should not trigger a
       // large colour jump. Exclude the silhouette and the atmosphere.
       let motion;
       if(view==='far'){
         const first=pixels.slice(),saved=b.mesh.rotation.y;
         b.mesh.rotation.y+=.001;
         render();
         b.mesh.rotation.y=saved;
         let delta=0,channels=0;
         for(let y=0;y<size;y++)for(let x=0;x<size;x++){
           if(Math.hypot(x+.5-size*.5,y+.5-size*.5)>size*.09)continue;
           for(let k=4*(y*size+x),end=k+3;k<end;k++){
             delta+=Math.abs(first[k]-pixels[k]);channels++;
           }
         }
         motion=delta/channels;
         if(motion>5)throw Error('Unstable distant surface '+type+' '+motion);
         pixels.set(first);
       }
       const ms=[];
       if(bench){
         for(let j=0;j<bench+2;j++){
           const t=performance.now();render();if(j>=2)ms.push(performance.now()-t);
         }
         ms.sort((a,b)=>a-b);
       }
       R.setRenderTarget(null);
       if(view!=='night'&&!pixels.some((v,i)=>i%4!==3&&v>45))throw Error('Empty frame '+type);
       canvas.width=canvas.height=size;
       const data=ctx.createImageData(size,size);
       for(let j=0;j<size;j++)data.data.set(pixels.subarray(j*size*4,(j+1)*size*4),(size-1-j)*size*4);
       ctx.putImageData(data,0,0);
       return {image:canvas.toDataURL(),motion,median:ms[Math.floor(ms.length/2)],
         ms:bench?ms:undefined};
     };
     return {type,sd,tv:o.tv,tier,atlas:b.atlas.grid?.w,hdr:hdrBuffers,variant:o.variant,palette:b.belts?.palette,atm:b.am.material.visible?b.visualAir-1:0,cloud:b.cm.material.uniforms.cloudK.value,cls:b.cls,mobile:MOB};
   };
 },process.env.TIER);
 const tiers=process.env.TIER==='all'?['economy','balanced','high','ultra']:[process.env.TIER];
 if(BENCH)console.log(await page.evaluate(()=>{
   const gl=R.getContext(),e=gl.getExtension('WEBGL_debug_renderer_info');
   return e?gl.getParameter(e.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER);
 }));
 for(const tier of tiers)for(const type of types)for(const sd of (SEEDS?SEEDS.split(',').map(Number):examples[type]||[1,2,3,4,5,6])){
   const info=await page.evaluate(args=>subject(...args),[type,sd,Number(ATLAS||1024),tier]);
   for(const view of (VIEWS||'orbit').split(',')){
     const {image,median,motion,ms}=await page.evaluate(args=>capture(...args),[view,Number(SIZE||320),Number(BENCH),!!process.env.FILM]);
     if(CAPTURES)fs.writeFileSync(path.join(CAPTURES,[type,sd,view,...(tiers.length>1?[tier]:[])].join('-')+'.png'),Buffer.from(image.split(',')[1],'base64'));
     console.log(JSON.stringify({...info,view,median,motion,ms}));
   }
   await page.evaluate(()=>drop());
 }
 await page.evaluate(()=>releasePrevious());
}).catch(e=>{console.error(e);process.exitCode=1});
