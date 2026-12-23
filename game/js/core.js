/* js/core.js - Core: constants, helpers, renderer, scene, camera, resize
 * Defines: T, G, MOB, $, rnd, pick, V3, cl, sstep, cv, R (WebGLRenderer), S (Scene), C (camera), CP, UH, rs()
 * Needs:   THREE + postprocessing scripts (local) and the DOM from index.html
 * (classic script: top-level const/let/function are shared globals across all js/*.js)
 */
// Keep the existing Earth mesh, and convert all astronomical lengths to scene units.
// Positions are scene lengths, time is in years, and masses are in solar masses.
const EARTH_KM=6371, SUN_KM=695700, AU_KM=149597870.7, EARTH_SCENE=.00107;
const AU_SCENE=AU_KM*EARTH_SCENE/EARTH_KM;
function stellarFlux(star,distanceSquared){
 return star.L*AU_SCENE**2/Math.max(1e-18,distanceSquared);
}
// Normalise the Solar + Earth two-body year to exactly one Julian year at 1 AU.
const T=THREE,G=4*Math.PI*Math.PI*AU_SCENE**3/(1+3e-6),MOB=matchMedia('(pointer:coarse)').matches||innerWidth<700,$=i=>document.getElementById(i),rnd=(a,b)=>a+Math.random()*(b-a),pick=a=>a[Math.random()*a.length|0],V3=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),cl=x=>isFinite(x)?Math.min(2e6*AU_SCENE,Math.max(.00002,x)):10,sstep=(a,b,x)=>(x=Math.min(1,Math.max(0,(x-a)/(b-a))))*x*(3-2*x);
// Collision tuning. The existing fracture slider multiplies both strength limits.
const FRACTURE={
  maxFragments:MOB?2048:5120, maxDebris:MOB?3600:8400,
  cells:MOB?256:512, samples:MOB?3:5, spray:MOB?48:112,
  contactBudget:MOB?15000:48000, abrasion:.065, abrasionSpeed:180,
  orbitArc:4.7, orbitCount:10, orbitSpan:5, grains:MOB?32000:100000,
  strength:1, stiffness:14, tidal:1, waveSpeed:1.55,
  rockStrength:1.7, minShardRadius:2e-7, climateSeconds:1.45
};
const renderTiers={
  economy: {level:0,dpr:MOB?.85:1,bloom:.32,air:4,cloud:5,aa:'fxaa',msaa:0,aniso:2,detail:.55,cover:.52,lod:.66},
  balanced:{level:1,dpr:MOB?1:1.35,bloom:.46,air:6,cloud:9,aa:'fxaa',msaa:2,aniso:4,detail:.85,cover:.83,lod:.88},
  high:    {level:2,dpr:MOB?1.35:2,bloom:.68,air:10,cloud:15,aa:'smaa',msaa:4,aniso:8,detail:1.2,cover:1,lod:1.15},
  ultra:   {level:3,dpr:MOB?1.8:2.5,bloom:.87,air:16,cloud:26,aa:'taa',msaa:4,aniso:16,detail:1.75,cover:1.35,lod:1.54}
};
function automaticTier(){
 const mem=navigator.deviceMemory||4,cores=navigator.hardwareConcurrency||4;
 return mem<=2||cores<=4||MOB&&mem<=4?'economy':MOB||mem<8||cores<8?'balanced':'high';
}
let renderTier=renderTiers[automaticTier()];
function visualTier(){return Math.min(2,renderTier.level)}
const cv=$('c'),R=new T.WebGLRenderer({canvas:cv,logarithmicDepthBuffer:true,antialias:true,powerPreference:'high-performance'});R.setPixelRatio(Math.min(devicePixelRatio,renderTier.dpr));R.setClearColor(0x020408);
// The depth range spans metres near small moons and thousands of AU
// at the star field. Use the same log of view distance on every 3D pass.
// log(1 + z) loses sub-km differences in the simulation's AU coordinates.
const preciseDepth=R.capabilities.isWebGL2||!!R.extensions.get('EXT_frag_depth');
const hdrBuffers=R.capabilities.isWebGL2&&R.extensions.has('EXT_color_buffer_float');
// Фильтруем цвет, рельеф и зерно. Карты индексов, упакованные высоты
// и буферы симуляции требуют точного доступа к отдельным отсчётам.
const imageFilters=(()=>{
 const live=new Set(),limit=Math.max(1,R.capabilities.getMaxAnisotropy());
 function forget(e){live.delete(e.target);e.target.removeEventListener('dispose',forget)}
 function apply(t){
   const compressed=t.isCompressedTexture,ok=!compressed||t.mipmaps.length>1;
   const aniso=ok?Math.min(limit,renderTier.aniso):1;
   const min=ok?T.LinearMipmapLinearFilter:T.LinearFilter;
   if(t.anisotropy!==aniso||t.minFilter!==min||t.magFilter!==T.LinearFilter||t.generateMipmaps!==(!compressed)){
     t.minFilter=min;t.magFilter=T.LinearFilter;t.anisotropy=aniso;
     t.generateMipmaps=!compressed;
     if(t.image)t.needsUpdate=true;
   }
   if(!live.has(t)){live.add(t);t.addEventListener('dispose',forget)}
   return t;
 }
 return {apply,refresh(){for(const t of live)apply(t)}};
})();
const spaceDepthGL=`
float spaceDepth(float distanceZ){
 return clamp((log2(max(distanceZ,1.e-13))+42.)/70.,0.,1.);
}
`;
if(preciseDepth){
 T.ShaderChunk.logdepthbuf_fragment=`
 #if defined(USE_LOGDEPTHBUF) && defined(USE_LOGDEPTHBUF_EXT)
 gl_FragDepthEXT=vIsPerspective==0.0?gl_FragCoord.z:
   clamp((42.-log2(max(gl_FragCoord.w,1.e-10)))/70.,0.,1.);
 #endif`;
}else{
 // Devices without fragment depth keep the standard projection throughout.
 T.ShaderChunk.logdepthbuf_vertex='';
}
function spaceMaterial(options){
 if(options.fragmentShader.includes('#define CETI_FRAGMENT'))options.extensions={...options.extensions,derivatives:true};
 if(options.fragmentShader.includes('#define CETI_FRAGMENT')&&(R.capabilities.isWebGL2||R.extensions.has('EXT_shader_texture_lod'))){
   options.extensions={...options.extensions,shaderTextureLOD:true};
   options.defines={...options.defines,CETI_GRAD:1};
 }
 if(options.uniforms?.chartInfo&&options.vertexShader.includes('atlasBed')&&R.capabilities.maxVertexTextures>0)
   options.defines={...options.defines,CARTOGRAPHY:1};
 if(preciseDepth){
   options.extensions={...options.extensions,fragDepth:true};
   // A ring proxy uses the actual ray/plane intersection for its depth.
   if(!options.fragmentShader.includes('gl_FragDepthEXT')){
     options.fragmentShader=spaceDepthGL+options.fragmentShader.replace(/void\s+main\s*\(\s*\)\s*\{/,
       '$&\n gl_FragDepthEXT=spaceDepth(1./gl_FragCoord.w);\n');
   }
 }
 return new T.ShaderMaterial(options);
}
const S=new T.Scene(),C=new T.PerspectiveCamera(50,1,.01,5e6*AU_SCENE);
var CP,bloom,UH={value:innerHeight};
function sizeComposer(w,h,ratio){
 if(!CP)return;
 // r128 setPixelRatio calls setSize internally. Apply both dimensions
 // together to avoid allocating the old size at the new density.
 if(CP._width!==w||CP._height!==h||CP._pixelRatio!==ratio){
   CP._pixelRatio=ratio;CP.setSize(w,h);
 }else bloom.setSize(w*ratio,h*ratio);
}
function rs(){
 UH.value=innerHeight;R.setSize(innerWidth,innerHeight);
 C.aspect=innerWidth/innerHeight;C.updateProjectionMatrix();
 sizeComposer(innerWidth,innerHeight,R.getPixelRatio());
}
addEventListener('resize',rs);rs();
