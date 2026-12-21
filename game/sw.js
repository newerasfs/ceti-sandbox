// Offline copy is scoped to the current game folder.
importScripts('./js/config.js');
const prefix='ceti/'+self.registration.scope+'@';
const version=prefix+'ceti-landscapes-7';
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
 "assets/maps.json", "MAPS.md", "maps.html", "assets/CREDITS.txt", "manifest.json"
];
const images=[DETAIL_MAP,...Object.values(SOLAR_MAPS).flatMap(o=>Object.values(o).filter(x=>typeof x==='string'&&x.startsWith('assets/')))];
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const store=await caches.open(version);
 const all=[...core,...images];
 // A partial install remains playable if a user deleted an individual image.
 async function fill(){
  while(all.length){
   const url=all.shift();
   try{const response=await fetch(url);if(response.ok)await store.put(url,response)}
   catch(error){console.warn('Пропуск в автономной копии',url,error)}
  }
 }
 await Promise.all([fill(),fill()]);
 await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith(prefix)&&key!==version)await caches.delete(key);
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const req=event.request;
 if(req.method!=='GET'||!req.url.startsWith(self.registration.scope))return;
 const url=new URL(req.url);
 url.search='';url.hash='';
 if(url.href===self.registration.scope)url.pathname+='index.html';
 const local=url.href.slice(self.registration.scope.length);
 if(!local.startsWith("assets/planets/")&&!core.includes(local)&&!images.includes(local))return;
 event.respondWith((async()=>{
  const store=await caches.open(version);
  try{
   const response=await fetch(req);
   if(response.ok){
    try{await store.put(url.href,response.clone())}catch{}
   }
   return response;
  }catch(e){return (await store.match(url.href))||Response.error()}
 })());
});
