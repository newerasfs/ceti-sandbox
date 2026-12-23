// Offline copy is scoped to the current game folder.
importScripts('./js/config.js');
const prefix='ceti/'+self.registration.scope+'@';
const version=prefix+'ceti-perf-7';
const core=[
 "assets/models/grove-compact.glb",
 "assets/models/alien-near.glb",
 "assets/models/alien.glb",
 "assets/models/geology-near.glb",
 "assets/models/geology.glb",
 "assets/models/grove-near.glb",
 "assets/models/grove.glb",
 "assets/materials/outcrop.basis",
 "lib/BasisTextureLoader.js",
 "lib/basis/basis_transcoder.js",
 "lib/basis/basis_transcoder.wasm",
 "assets/materials/normal-height.basis",
 "assets/materials/albedo-rough.basis",
 "assets/textures/weather.rgba",
 "assets/textures/fronts.jpg",
 "assets/CREDITS.txt",
 "assets/ui/Manrope.ttf",
 "assets/ui/Plex.ttf",
 "assets/ui/ceti.svg",
 "assets/ui/icons.svg",
 "css/style.css",
 "css/glass.css",
 "lib/liquid-glass.min.js",
 "js/glass.js",
 "index.html",
 "interface.html",
 "js/actions.js",
 "js/thermal.js",
  "js/atlas.js",
 "js/atmosphere.js",
 "js/backdrop.js",
 "js/bodies.js",
 "js/camera.js",
  "js/input.js",
 "js/clouds.js",
 "js/collisions.js",
 "js/config.js",
 "js/controls.js",
 "js/core.js",
 "js/data.js",
 "js/debris.js",
 "js/icons.js",
 "js/impacts.js",
 "js/kinetic-state.js",
 "js/kinetic-tools.js",
  "js/material.js",
  "js/continuum.js",
  "js/streams.js",
  "js/grains.js",
  "js/aggregates.js",
  "js/clock.js",
 "js/lighting.js",
 "js/main.js",
 "js/map-worker.js",
 "js/maps.js",
 "js/nova.js",
 "js/orientation.js",
 "js/panels.js",
 "js/particle-pool.js",
 "js/particles.js",
 "js/pg-jobs.js",
 "js/pg-render.js",
 "js/pg-sim.js",
 "js/pg-state.js",
 "js/pg-topology.js",
 "js/physics.js",
 "js/planets.js",
 "js/photo.js",
  "js/render.js",
 "js/ring-render.js",
 "js/rings.js",
 "js/species.js",
  "js/scatter.js",
 "js/selection.js",
 "js/settings.js",
 "js/shortcuts.js",
 "js/star-shaders.js",
 "js/stars.js",
 "js/start.js",
 "js/state.js",
 "js/systems.js",
 "js/terrain.js",
 "js/terrain-kernel.js",
 "js/terrain-worker.js",
 "js/tides.js",
 "js/brush.js",
  "js/tools.js",
 "js/ui.js",
 "lib/CopyShader.js",
 "lib/EffectComposer.js",
 "lib/LuminosityHighPassShader.js",
 "lib/RenderPass.js",
 "lib/ShaderPass.js",
 "lib/UnrealBloomPass.js",
 "lib/three.min.js",
 "assets/maps.json", "MAPS.md", "maps.html", "manifest.json"
];
const images=[DETAIL_MAP,...Object.values(SOLAR_MAPS).flatMap(o=>Object.values(o).filter(x=>typeof x==='string'&&x.startsWith('assets/')))];
const installFiles=new Set([...core,...images]);
const optional=[...installFiles].filter(file=>file.startsWith('assets/')&&!file.startsWith('assets/ui/'));
const critical=[...installFiles].filter(file=>!optional.includes(file));
const inScope=url=>url.startsWith(self.registration.scope);
const world=url=>inScope(url)&&url.slice(self.registration.scope.length).startsWith('assets/planets/');

self.addEventListener('install',event=>event.waitUntil((async()=>{
 const store=await caches.open(version);
 // Critical files first. Complete both phases before activation so an
 // interrupted upgrade never replaces a working offline installation.
 async function fill(files){
   let i=0,failed;
   async function fetchNext(){
     while(i<files.length&&!failed){
       const file=files[i++];
       try{
         const response=await fetch(file,{cache:'reload'});
         if(!response.ok)throw Error(file+' HTTP '+response.status);
         await store.put(file,response);
       }catch(error){failed=error}
     }
   }
   await Promise.all([fetchNext(),fetchNext()]);
   if(failed)throw failed;
 }
 try{
   await fill(critical);
   await fill(optional);
   // Refresh exactly the previously visited world's files, including GLB
   // fallback assets. Do not fetch the complete authoring collection.
   const revisits=new Set();
   for(const key of await caches.keys())if(key.startsWith(prefix)&&key!==version){
     const old=await caches.open(key);
     for(const req of await old.keys())if(world(req.url))revisits.add(req.url);
   }
   await fill([...revisits]);
 }catch(error){
   await caches.delete(version);
   console.warn('Автономная копия не обновлена',error);throw error;
 }
 await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith(prefix)&&key!==version)await caches.delete(key);
 await self.clients.claim();
})()));

const writes=new Set();
async function lookup(req,url){
 const store=await caches.open(version);
 const hit=await store.match(url);
 if(hit)return {response:hit};
 // Limit cloned response streams. Under pressure wait for a free slot
 // before fetching another file, never after returning its response.
 while(writes.size>=4)await Promise.race(writes);
 let release;
 const slot=new Promise(resolve=>{release=resolve});
 writes.add(slot);
 const done=()=>{writes.delete(slot);release()};
 try{
   const response=await fetch(req);
   if(!response.ok){done();return {response}}
   const saving=store.put(url,response.clone()).catch(error=>{
     console.warn('Не удалось сохранить ресурс',url,error);
   }).finally(done);
   return {response,saving};
 }catch(error){done();throw error}
}
self.addEventListener('fetch',event=>{
 const req=event.request;
 if(req.method!=='GET'||!inScope(req.url)||req.headers.has('range'))return;
 const url=new URL(req.url);
 url.search='';url.hash='';
 if(url.href===self.registration.scope)url.pathname+='index.html';
 const local=url.href.slice(self.registration.scope.length);
 if(!world(url.href)&&!installFiles.has(local))return;
 const task=lookup(req,url.href);
 event.respondWith(task.then(result=>result.response));
 event.waitUntil(task.then(result=>result.saving,()=>{}));
});
