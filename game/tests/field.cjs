const run=require('./browser.cjs');
const assert=require('node:assert/strict');

run(async page=>{
 const result=await page.evaluate(async()=>{
   const all=await (await fetch('data/planet_biospheres.json')).json();
   const expected=new Set([...Object.keys(WORLD_TYPES),...Object.keys(LK).map(name=>
     name.toLowerCase().replace(/[- ]/g,'_').replace(/_world$/,'')),'earth','io']);
   const check=(v,why)=>{if(!v)throw Error(why)};
   const mock=variant=>({b:{variant},gas:false});
   const ts=performance.now();
   let count=0,previous;
   for(const id of [...expected])if(id.endsWith('_giant'))expected.delete(id);
   for(const id of expected){
     check(all[id],id);
     await FieldModels.prepare(mock(id));
     const p=FieldModels.current;
     check(p.id===id&&p.ready&&p.entries.length===90&&p.texture&&p.albedo&&p.normal&&p.roughness,id+' incomplete');
     if(previous)check(previous.models.size===0&&previous.controller.signal.aborted,'cache leak');
     previous=p;
     for(const a of p.entries){
       for(let i=0;i<3;i++){
         const geom=FieldModels.make(null,a,i);
         check(geom&&geom.index.count>0,a.shape);
         geom.dispose();count++;
       }
     }
   }
   FieldModels.release();
   const pending=FieldModels.prepare(mock('jade'));
   const stale=FieldModels.current;
   await Promise.all([pending,FieldModels.prepare(mock('rust'))]);
   check(!stale.models.size&&FieldModels.current.id==='rust','late response');
   FieldModels.release();
   return {catalogs:expected.size,meshes:count,milliseconds:performance.now()-ts};
 });
 console.log('Load, switch, abort',result);
 await page.route('**/earth_flora_003.glb',route=>route.fulfill({status:404}));
 const missing=await page.evaluate(async()=>{
   await FieldModels.prepare({b:{variant:'earth'},gas:false});
   const pack=FieldModels.current;
   const n=pack.entries.length;
   FieldModels.release();
   return n;
 });
 assert.equal(missing,89);
 console.log('Missing asset skipped',missing);
 // Проверяем рабочий поток отдельно от совместимости с исходными GLB.
 const generated=await page.evaluate(async()=>{
   const ids=Object.keys(FieldGrowth.registry),previous=renderTier;
   const check=(v,why)=>{if(!v)throw Error(why)};
   let meshes=0,views=0,peakBytes=0;
   const mobile=renderTiers.economy;
   renderTier=mobile;
   for(const id of ids){
     const f={seed:747,b:{variant:id}};
     await FieldModels.prepare(f);
     const pack=FieldModels.current;
     check(surfaceTypes[id]&&FieldGrowth.registry[id].length===30,id);
     check(pack.depthSheet&&pack.entries.length===90&&pack.views===4,'Атлас '+id);
     const {data,width}=pack.texture.image,size=width/32;
     let bytes=0;
     for(const p of pack.entries){
       check(p.billboard?.every(x=>x>0)&&p.triangles.length===3,p.shape);
       for(let lod=0;lod<3;lod++){
         const m=pack.models.get(p.shape+'-'+lod);
         check(m.position.every(Number.isFinite)&&m.index.length>0&&m.index.length%3===0,p.shape);
         check(m.normal.length===m.position.length&&m.tissue.length*3===m.normal.length,p.shape);
         check(m.index.every(i=>i<m.tissue.length),p.shape);
         for(const v of Object.values(m))bytes+=v.byteLength;
         meshes++;
       }
       for(let j=0;j<pack.views;j++){
         const tile=pack.views*p.slot+j;
         let painted=false;
         for(let y=0;y<size&&!painted;y++){
           const start=4*((Math.floor(tile/32)*size+y)*width+tile%32*size);
           for(let x=0;x<size;x++)if(data[start+4*x+3]){painted=true;break}
         }
         check(painted,p.shape+' пустой ракурс '+j);views++;
       }
     }
     peakBytes=Math.max(peakBytes,bytes);
     await FieldModels.prepare(f);
     check(pack===FieldModels.current,'Повторная сборка '+id);
     FieldModels.release();
     check(!pack.models.size&&pack.controller.signal.aborted&&!pack.worker,'Освобождение '+id);
   }
   renderTier=previous;
   return {catalogs:ids.length,meshes,views,peakBytes};
 });
 console.log('Генерация и запекание',generated);
 assert.equal(generated.meshes,9180);
 const requests=[];
 page.on('request',req=>{if(req.url().includes('assets/planets/'))requests.push(req.url())});
 for(const kind of ['gas','ice','ocean']){
   const test=await page.evaluate(async kind=>{
     if(vm==='surf')SurveyFlight.leave(true);
     clear();renderTier=renderTiers.economy;
     add(mk({name:'Sun',star:ST[2]}));
     const b=mk({name:'Giant',kind,mE:217,rE:9,atm:1,sd:7,tv:2});
     b.pos.z=-5*AU_SCENE;add(b);b.T=147;b.cls=cls(b);sel=b;
     b.grp.position.copy(b.pos);thVis(b,0,0);planetView(b);
     b.grp.updateMatrixWorld(true);
     C.position.copy(b.pos).addScaledVector(V3(1,0,0),b.vr*2);
     C.lookAt(b.pos);C.updateProjectionMatrix();C.updateMatrixWorld();
     const clean=()=>!FieldModels.current&&!SurveyFlight.state.map?.scatter;
     draw();
     const orbit=clean();
     SurveyFlight.quickLand(b);
     await(b.atlas.job||b.atlas.pending);
     for(let i=0;i<120;i++)SurveyFlight.step(b,.05);
     draw();
     const deck=clean()&&!SurveyFlight.state.map&&$('landing-status').hidden;
     SurveyFlight.leave(true);
     return {orbit,deck};
   },kind);
   console.log(kind,test);
   assert(test.orbit&&test.deck);
 }
 assert.equal(requests.length,0);
}).catch(error=>{console.error(error);process.exitCode=1});
