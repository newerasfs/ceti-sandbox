/* js/ui-panels.js - Planet editor sliders, selection frame, system map
 * Defines: sv, syncEd, selFrame, drawMap
 * Needs:   ui-actions.js (A), state.js
 * (classic script: top-level const/let/function are shared globals across all js/*.js)
 */
// editor, panels, time buttons
const sv=(i,v)=>{const e=$(i);e.value=v;const output=e.parentElement.querySelector('output');if(output)output.textContent=e.value};
function syncEd(b){sv('zs',b.zk||1);sv('rt',b.rot==null?.35:b.rot);sv('ad',b.av??1);sv('ah',b.aerosols??1)}
function resizeRingSamples(b,f,massFactor){
 alignShepherds(b);
 if(b.pgxRing){
  const ring=b.pgxRing,oldInner=ring.inner,oldWidth=ring.outer-ring.inner;
  ringProfile(ring,0);
  for(let i=0;i<nd;i++){
    if(pgxDust.owner[i]!==b||!pgxDust.seeded[i])continue;
    const k=3*i,p=ringScratch.p.fromArray(DP,k).sub(b.pos);
    const a=p.length()*f/b.vr;
    const aNew=ring.inner+pgClamp((a-oldInner)/oldWidth)*(ring.outer-ring.inner);
    const scale=f*aNew/Math.max(.0001,a);
    p.multiplyScalar(scale).add(b.pos).toArray(DP,k);
    ringScratch.v.fromArray(DV,k).sub(b.vel).multiplyScalar(Math.sqrt(massFactor/scale)).add(b.vel).toArray(DV,k);
  }
  ringPerturbers(ring);syncDrivers(ring,0,true);
}
}
function editMass(factor){
  if(!sel)return;
  if(sel.dk)return resizeBlackHole(sel,sel.m*factor);
  sel.m*=factor;
  if(!sel.star){sel.mE=sel.m/3e-6;resizeRingSamples(sel,1,factor)}
}
$('zs').oninput=e=>{const b=sel;if(!b||b.star)return;const k=+e.target.value,f=k/(b.zk||1);b.zk=k;b.rE*=f;b.m*=f**3;b.mE=b.m/3e-6;b.vr=EARTH_SCENE*b.rE;b.mesh.scale.setScalar(b.vr);b.u.rr.value=b.vr;resizeRingSamples(b,f,f**3)};
$('rt').oninput=e=>{if(sel&&!sel.star){sel.rot=+e.target.value;sel.pgxL=null;sel.pgxAxis=false}};
$('ad').oninput=e=>{const b=sel;if(!b||b.star)return;if(b.a0==null)b.a0=b.atm||1;b.av=+e.target.value;b.atm=b.a0*b.av;if(b.kind=='airless'&&b.atm>.05)b.kind='rock'};
$('ah').oninput=e=>{const b=sel;if(!b||b.star)return;b.aerosols=+e.target.value;AirColumn.update(b)};
Object.assign(A,{unring:()=>{if(!sel||sel.star)return say('Выберите планету');pgxUnring(sel,true);say('Кольца убраны')},
impactJoin:()=>launchExample(sel,'join'),impactGraze:()=>launchExample(sel,'graze'),
impactEject:()=>launchExample(sel,'eject'),impactStream:()=>launchExample(sel,'stream'),
pgxMoon:()=>{if(!sel?.pg)return say('Выберите каменистую планету');pgxMoon(sel);say('Луна пересекает предел Роша')},
pgxMars:()=>{if(!sel?.pg)return say('Выберите каменистую планету');pgxThrow(sel,.532,1.22,34,true);say('Марс на встречной траектории')},
hurl:()=>{if(!sel)return say('Выберите цель');pgxThrow(sel,+$('pgxRadius').value,+$('pgxSpeed').value,+$('pgxAngle').value,false,$('kd').value);say('Новая планета запущена')}});
$('pgxSlow').onchange=e=>pgx.slow=e.target.checked;
function selFrame(){const f=$('sf');if(!sel||vm==='surf'||(sel.star&&C.position.distanceTo(sel.pos)<12*sel.vr)||((sel.dk||sel.spin)&&sel.vr*C.zoom*innerHeight>C.position.distanceTo(sel.pos)*5)){f.hidden=true;return}const v=sel.pos.clone().project(C);if(v.z>1){f.hidden=true;return}const d=C.position.distanceTo(sel.pos),rp=Math.min(400,Math.max(30,sel.vr*(sel.star?3:1.3)/(d*Math.tan(C.fov*.00873))*innerHeight*.5*C.zoom));f.classList.toggle('close-globe',!!sel.pgxRing||(!sel.star&&rp>52));f.hidden=false;f.style.cssText='width:'+rp*2+'px;height:'+rp*2+'px;left:'+((v.x*.5+.5)*innerWidth-rp)+'px;top:'+((-v.y*.5+.5)*innerHeight-rp)+'px'}
/* Selection outline and system map */
function bodyType(b){return b.stable?'Стабильная чёрная дыра':b.star?ru(b.star[0]):MOON_TYPES[b.special]?.[0]||WORLD_TYPES[b.variant]?.label||ru(b.cls||cls(b))}
/* Обзор тел. Узлы живут ровно столько, сколько их объекты в B.
   Иерархия опирается на назначенные орбиты, включая кинематические спутники. */
const mc=$('mc'),mx=mc.getContext('2d'),drawer=$('drawer'),primary=$('primaries'),secondary=$('moons');
const catalogue=new Map(),roots=[],ordered=[],priority=[],mapGlobeCache=new WeakMap();
const mapGlobeSize=160,numberRU=new Intl.NumberFormat('ru-RU',{maximumSignificantDigits:5});
const fmt=n=>numberRU.format(n);
let mapGlobeRenderer,branch=null,mapPreview=null,flight=null,shownFocus=null,nextAudit=0,thumbBudget=0;
function mapGeology(b){return b.pg?.show&&b.pg.packed&&b.pg.mat?b.pg:null}
function appearance(b){
 if(b.star)return b.dk?'bh:'+Number(!!b.stable)+'/'+b.m:b.star[4];
 const u=b.u;
 return [b.atlas.epoch,b.cls,mapGeology(b)?.geo.id,b.pi,u.c1.value.getHex(),u.c2.value.getHex(),
   Math.round(u.sea.value*50),Math.round(u.ice.value*30),Math.round(b.water*30),
   Math.round(b.T/40),Math.round(b.atm*5),b.pgxRing?.kind,b.pgxRing?.preset,b.previewRevision].join('/');
}
// Один WebGL-буфер. Прокси разделяют геометрию, текстуры и материалы
// основной сцены, но сохраняют собственные матрицы и порядок отрисовки.
// Two outstanding bodies, at most two images each. The GL pixel pack
// binding is external to Three's state cache, including on failure.
const thumbQueue=[],thumbBuffers=[],thumbBytes=mapGlobeSize*mapGlobeSize*4;
let idleThumb=null,nextIdleThumb=0;
function globeImage(pixels){
  const size=mapGlobeSize;
  const image=document.createElement('canvas');image.width=image.height=size;
  const ctx=image.getContext('2d'),data=ctx.createImageData(size,size);
  // Прозрачные оболочки в WebGL имеют предварительно умноженный цвет.
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
   const k=((size-1-y)*size+x)*4,j=(y*size+x)*4,a=pixels[k+3];
   if(!a)continue;
   for(let c=0;c<3;c++)data.data[j+c]=pixels[k+c]*255/a;
   data.data[j+3]=a;
  }
  ctx.putImageData(data,0,0);return image;
}
function discardThumbs(){
 thumbQueue.length=thumbBuffers.length=0;idleThumb=null;
}
cv.addEventListener('webglcontextlost',discardThumbs);
function pollThumbs(){
 const job=thumbQueue[0];
 if(!job)return;
 const gl=R.getContext(),status=gl.clientWaitSync(job.fence,0,0);
 if(status===gl.TIMEOUT_EXPIRED)return;
 thumbQueue.shift();gl.deleteSync(job.fence);
 const old=gl.getParameter(gl.PIXEL_PACK_BUFFER_BINDING);
 try{
  const {b,cache}=job;
  if(status===gl.WAIT_FAILED||!B.includes(b)||cache.key!==appearance(b))return;
  const pixels=mapGlobeRenderer.pixels;
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER,job.buffer);
  gl.getBufferSubData(gl.PIXEL_PACK_BUFFER,0,pixels);
  cache.image=globeImage(pixels);
  if(job.count===2){
   gl.getBufferSubData(gl.PIXEL_PACK_BUFFER,thumbBytes,pixels);
   cache.card=globeImage(pixels);
  }else cache.card=cache.image;
  cache.stamp=performance.now();mapGlobeCache.set(b,cache);
 }finally{
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER,old);thumbBuffers.push(job.buffer);
 }
}
function renderMapGlobe(b,async=R.capabilities.isWebGL2){
 if(async&&(thumbQueue.length>=2||thumbQueue.some(job=>job.b===b)))return;
 const size=mapGlobeSize;
 if(!mapGlobeRenderer){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(36,1,.01,100);
  const target=new T.WebGLRenderTarget(size,size);
  const pixels=new Uint8Array(size*size*4),clearColor=new T.Color();
  const pool=Array.from({length:8},()=>{
   const proxy=new T.Mesh(smallShell,null);
   proxy.frustumCulled=false;proxy.matrixAutoUpdate=false;scene.add(proxy);return proxy;
  });
  mapGlobeRenderer={scene,camera,target,pixels,clearColor,pool};
 }
 const {scene,camera,target,pixels,clearColor,pool}=mapGlobeRenderer;
 const gl=R.getContext(),pack=gl.PIXEL_PACK_BUFFER;
 const recycled=async&&thumbBuffers.pop();
 const buffer=async?(recycled||gl.createBuffer()):null;
 if(async&&!buffer)return;
 let count=0,submitted=false;
 const previous=R.getRenderTarget(),alpha=R.getClearAlpha(),ring=b.pgxRing;
 const oldFade=b.u?.pgFade.value.clone(),oldPx=b.pgPx,oldCut=b.u?.surveyCut?.value.w;
 if(oldCut)b.u.surveyCut.value.w=0;
 const starK=b.star&&!b.dk?b.mesh.material.uniforms.k.value:0;
 const originalGeometry=b.mesh.geometry;
 const ringShown=ring?.mesh.visible,rearShown=ring?.rear.visible;
 const center=b.u?.ringCenter.value.clone(),pc=b.am?.material.uniforms.pc.value.clone();
 const clouds=b.cm?.material.visible,air=b.am?.material.visible;
 const visible=[],direction=V3(),restore=[];
 R.getClearColor(clearColor);
 function include(source,geometry=source.geometry){
  const proxy=pool[visible.length];
  proxy.geometry=geometry;proxy.material=source.material;
  proxy.matrix.copy(source.matrixWorld);
  const m=proxy.matrix.elements;
  m[12]-=b.pos.x;m[13]-=b.pos.y;m[14]-=b.pos.z;
  proxy.matrixWorldNeedsUpdate=true;proxy.visible=true;
  proxy.renderOrder=source.renderOrder;proxy.onBeforeRender=source.onBeforeRender;
  visible.push(proxy);
  if(!source.material.visible){restore.push(source.material);source.material.visible=true}
 }
 function capture(radius){
  camera.position.copy(direction).multiplyScalar(radius/Math.sin(camera.fov*Math.PI/360));
  camera.near=radius*.05;camera.far=radius*20;
  camera.lookAt(ZERO);camera.updateProjectionMatrix();camera.updateMatrixWorld();
  if(ring&&radius>b.vr*1.2){
   const q={view:new T.Matrix3().setFromMatrix4(camera.matrixWorldInverse),
    focal:size*camera.projectionMatrix.elements[5]/2,dpr:1,quality:1,star:mainStar(),
    fromHost:camera.position.clone(),bx:V3(),by:V3(),bz:V3(),beam:V3(),light:V3(),p:V3(),camera};
   if(pgxUpdateRingShadow(ring,q)){include(ring.rear);include(ring.mesh)}
  }
  R.render(scene,camera);
  if(buffer){
   const old=gl.getParameter(gl.PIXEL_PACK_BUFFER_BINDING);
   try{
    gl.bindBuffer(pack,buffer);
    if(!count&&!recycled)gl.bufferData(pack,thumbBytes*2,gl.STREAM_READ);
    gl.readPixels(0,0,size,size,gl.RGBA,gl.UNSIGNED_BYTE,count++*thumbBytes);
   }finally{gl.bindBuffer(pack,old)}
   return null;
  }
  R.readRenderTargetPixels(target,0,0,size,size,pixels);
  return globeImage(pixels);
 }
 try{
  R.setClearColor(0,0);R.setRenderTarget(target);
  const yaw=brightAngle(b),pitch=approachPitch(b,yaw);
  direction.set(Math.sin(pitch)*Math.cos(yaw),Math.cos(pitch),Math.sin(pitch)*Math.sin(yaw));
  if(sel===b&&vm!=='surf'&&!flight&&!ringFocus&&fol===b)
   direction.subVectors(C.position,b.pos).normalize();
  if(!b.star){
   if(!$('mp').hidden||!async)buildShadows(b);
   b.pgPx=size*.45;b.previewPass=true;try{planetView(b)}finally{b.previewPass=false}
   b.u.ringCenter.value.set(0,0,0);b.am.material.uniforms.pc.value.set(0,0,0);
   b.u.pgFade.value.set(1,1);
  }
  b.grp.updateMatrixWorld(true);
  for(const p of pool)p.visible=false;
  if(b.dk){
   include(b.dk);
   direction.set(0,0,1);pool[0].matrix.makeRotationZ(b.dk.rotation.z).scale(V3(b.vr,b.vr,b.vr));
  }else if(b.star){
   include(b.mesh,SPH);b.mesh.material.uniforms.k.value=1;
  }else{
   const g=mapGeology(b);
   include(b.mesh,g?.geo||SPH);
   if(g)pool[0].material=g.mat;
   if(b.u.at.value>.00001&&b.u.cloudAmount.value>.002)include(b.cm,smallShell);
   if(b.u.at.value>.001)include(b.am,smallShell);
  }
  const image=capture(b.vr*(b.dk?6.5:1.075));
  const card=ring?capture(b.vr*Math.max(1.25,ring.outer*(1+ring.e)*1.04)):image;
  const cache={image,card,key:appearance(b),direction,pose:bq(b).clone(),stamp:performance.now()};
  if(buffer){
   const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
   if(fence){thumbQueue.push({b,cache,buffer,count,fence});submitted=true;gl.flush()}
  }else mapGlobeCache.set(b,cache);
 }finally{
  if(buffer&&!submitted)gl.deleteBuffer(buffer);
  if(b.star&&!b.dk)b.mesh.material.uniforms.k.value=starK;
  if(oldFade){
   if(oldCut)b.u.surveyCut.value.w=oldCut;
   b.u.pgFade.value.copy(oldFade);b.pgPx=oldPx;b.mesh.geometry=originalGeometry;
   b.u.ringCenter.value.copy(center);b.am.material.uniforms.pc.value.copy(pc);
   if(ring){ring.mesh.visible=ringShown;ring.rear.visible=rearShown}
  }
  for(const m of restore)m.visible=false;
  if(oldFade){b.cm.material.visible=clouds;b.am.material.visible=air}
  for(const p of pool){p.material=null;p.geometry=smallShell;p.onBeforeRender=T.Object3D.prototype.onBeforeRender;p.visible=false}
  R.setRenderTarget(previous);R.setClearColor(clearColor,alpha);
 }
}
function drawMapGlobe(ctx,b,x,y,radius){
 const globe=mapGlobeCache.get(b)?.image;
 if(globe)ctx.drawImage(globe,x-radius,y-radius,2*radius,2*radius);
}
function paintThumb(canvas,b){
 const cache=mapGlobeCache.get(b);
 if(!cache&&canvas.subject===b)return;
 if(canvas.cached===cache&&canvas.subject===b)return;
 const first=canvas.subject!==b;
 canvas.subject=b;canvas.cached=cache;
 const ctx=canvas.getContext('2d');
 ctx.clearRect(0,0,canvas.width,canvas.height);
 if(cache){
  ctx.drawImage(cache.card,0,0,canvas.width,canvas.height);
  if((first||!canvas.ready)&&!reduceMotion.matches)canvas.animate([{opacity:0},{opacity:1}],{duration:180});
  canvas.ready=true;
 }else canvas.ready=false;
}
const previewDirection=V3();
function ensureThumb(b){
 if(!thumbBudget||thumbQueue.some(job=>job.b===b))return;
 const cache=mapGlobeCache.get(b);
 if(cache&&cache.key===appearance(b)){
  if(b!==sel||flight||vm==='surf'||!fol||ringFocus||performance.now()-cache.stamp<350)return;
  const sameView=previewDirection.subVectors(C.position,b.pos).normalize().dot(cache.direction)>.997;
  if(sameView&&(paused||performance.now()-cache.stamp<900||Math.abs(cache.pose.dot(bq(b)))>.985))return;
 }
 if(b!==sel&&b!==mapPreview&&frameWork.end<=performance.now()&&fc%6)return;
 thumbBudget--;
 if(R.capabilities.isWebGL2){renderMapGlobe(b);return}
 // WebGL1 only. Schedule a single visible request outside the frame.
 if(idleThumb||performance.now()<nextIdleThumb)return;
 const request=idleThumb={b};
 const paint=()=>{
   if(idleThumb!==request)return;
   idleThumb=null;
   if(document.hidden||contextLost||opening.suspended()||flight||P.size||!B.includes(b))return;
   if(!drawer.classList.contains('open')&&$('mp').hidden&&(b!==sel||$('info-chip').hidden))return;
   nextIdleThumb=performance.now()+400;
   renderMapGlobe(b,false);
 };
 if(window.requestIdleCallback)requestIdleCallback(paint,{timeout:1000});else setTimeout(paint,80);
}
function nodeFor(b){
 return {b,name:bodyName(b),parent:null,children:[],tile:null,line:null,
  r:V3(),v:V3(),h:V3(),u:V3(),w:V3(),color:0,depth:0,alpha:1,labelWidth:0};
}
function rootOf(n){while(n.parent&&!n.parent.b.star)n=n.parent;return n}
function cleanNode(n){
 if(n.line){orbitScene.remove(n.line);n.line.geometry.dispose();n.line.material.dispose()}
 n.tile?.remove();mapGlobeCache.delete(n.b);catalogue.delete(n.b);
 if(n.line)n.line=null;
 if(n===branch)branch=null;
 if($('info-chip').firstElementChild.subject===n.b){
  const c=$('info-chip').firstElementChild;c.cached=c.subject=null;
 }
 if(shownFocus===n.b)shownFocus=null;
 if(n.b===mapPreview)chooseMap(null);
 if(n.b===chart.anchor)chart.anchor=null;
 if(n.b===flight?.b)cancelFlight();
}
function audit(){
 const live=new Set(B),star=mainStar();
 for(const n of catalogue.values())if(!live.has(n.b))cleanNode(n);
 for(const b of B){
  if(!catalogue.has(b))catalogue.set(b,nodeFor(b));
  const n=catalogue.get(b);

  n.children.length=0;n.parent=null;n.name=bodyName(b);
 }
 roots.length=ordered.length=priority.length=0;
 for(const n of catalogue.values()){
  const b=n.b;
  let p=catalogue.get(b.par);
  if(!p&&b!==star)p=b.star?catalogue.get(star):catalogue.get(par(b));
  for(let a=p;a;a=a.parent)if(a===n){p=null;break}
  n.parent=p||null;
  n.dist=b.pos.distanceToSquared(p?p.b.pos:star?.pos||ZERO);
  if(p)p.children.push(n);
  if(!p||p.b.star||b.star)roots.push(n);
  priority.push(n);
 }
 const byDistance=(a,b)=>a.dist-b.dist;
 for(const n of priority){
  n.children.sort(byDistance);
  n.depth=0;
  for(let q=n;q.parent&&!q.parent.b.star;q=q.parent)n.depth++;
  ordered.push(n);
 }
 roots.sort((a,b)=>Number(b.b.star)-Number(a.b.star)||byDistance(a,b));
 ordered.sort((a,b)=>a.depth-b.depth);
 priority.sort((a,b)=>Number(b.b.star)-Number(a.b.star)||a.depth-b.depth||b.b.vr-a.b.vr);
 if(!branch?.children.length||branch.b.star)branch=null;
 if(drawer.classList.contains('open'))populate();
 if(!$('finder').hidden)searchResults();
 else if($('results').childElementCount)$('results').replaceChildren();
 $('map-empty').hidden=!!B.length;
}
function tile(n){
 const el=document.createElement('div');el.className='tile';el.nodeRef=n;
 el.innerHTML='<button class="preview"><canvas width="144" height="144" aria-hidden="true"></canvas><span></span><small></small></button><button class="more" aria-controls="satellites"></button>';
 const [go,more]=el.children;
 osBtn(more,'dots','');
 go.onclick=()=>travelTo(n.b);
 more.onclick=()=>{
  branch=n===branch?null:n;populate();
  if(branch){secondary.scrollLeft=0;reveal(rootOf(branch));positionBranch();if(!document.activeElement?.isConnected||!el.isConnected)secondary.querySelector('button')?.focus()}
 };
 n.tile=el;return el;
}
function fillRail(rail,list){
 if(!list.length){rail.textContent='В системе нет объектов';return}
 if(!rail.children.length)rail.textContent='';
 for(let i=0;i<list.length;i++){
  const n=list[i],el=n.tile||tile(n),[go,more]=el.children;
  if(rail.children[i]!==el)rail.insertBefore(el,rail.children[i]||null);
  const title=bodyType(n.b);
  if(go.title!==n.name+' · '+title){
   go.title=n.name+' · '+title;go.setAttribute('aria-label','Перелететь к объекту «'+n.name+'»');
   go.children[1].textContent=n.name;go.querySelector('small').textContent=title;
   more.setAttribute('aria-label','Спутники · '+n.name);
  }
  more.hidden=!n.children.length||!!n.b.star;
  more.setAttribute('aria-expanded',String(n===branch));
  go.setAttribute('aria-current',String(n.b===shownFocus));
  paintThumb(go.firstChild,n.b);
 }
 while(rail.children.length>list.length)rail.lastElementChild.remove();
 edgeMask(rail);
}
function populate(){
 fillRail(primary,roots);
 $('satellites').hidden=!branch;
 if(branch){
  if($('ancestor').dataset.parentName!==branch.name){
   $('ancestor').dataset.parentName=branch.name;
   osBtn($('ancestor'),branch.depth?'al':'x','Спутники · '+branch.name);
  }
  fillRail(secondary,branch.children);
  positionBranch();
 }
}
$('ancestor').onclick=()=>{branch=branch?.depth?branch.parent:null;populate()};
function positionBranch(){
 if(!branch)return;
 const anchor=rootOf(branch).tile,panel=$('satellites');
 if(!anchor)return;
 const r=anchor.getBoundingClientRect(),width=drawer.clientWidth;
 const pin=Math.max(16,Math.min(width-16,r.left+r.width/2-drawer.getBoundingClientRect().left));
 const x=Math.min(width-panel.offsetWidth,Math.max(0,pin-panel.offsetWidth/2));
 panel.style.left=x+'px';panel.style.setProperty('--pin',pin-x+'px');
}
function edgeMask(el){
 el.style.setProperty('--l',el.scrollLeft>1?'26px':'0px');
 el.style.setProperty('--r',el.scrollWidth-el.clientWidth-el.scrollLeft>1?'26px':'0px');
 if(el===primary)positionBranch();
}
function reveal(n){
 if(!n?.tile?.isConnected)return;
 const el=n.tile,rail=el.parentNode,r=el.getBoundingClientRect(),view=rail.getBoundingClientRect();
 const delta=r.left<view.left+8||r.right>view.right-8?r.left+r.width/2-view.left-view.width/2:0;
 if(delta)rail.scrollBy({left:delta,behavior:'smooth'});
}
for(const rail of [primary,secondary]){
 let drag=null,skip=false,wheelEnd;
 rail.onscroll=()=>edgeMask(rail);
 new ResizeObserver(()=>edgeMask(rail)).observe(rail);
 rail.onwheel=e=>{
  e.preventDefault();
  clearTimeout(wheelEnd);
  rail.classList.add('rolling');
  wheelEnd=setTimeout(()=>rail.classList.remove('rolling'),160);
  rail.scrollLeft+=(Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY)*(e.deltaMode?32:1);
 };
 rail.onpointerdown=e=>{
  skip=false;
  if(e.pointerType==='mouse'&&!e.button)drag={x:e.clientX,left:rail.scrollLeft};
 };
 rail.onpointermove=e=>{
  if(!drag||Math.abs(e.clientX-drag.x)<5&&!skip)return;
  skip=true;rail.setPointerCapture(e.pointerId);rail.classList.add('dragging');
  rail.scrollLeft=drag.left+drag.x-e.clientX;
 };
 const release=()=>{drag=null;rail.classList.remove('dragging')};
 rail.onpointerup=rail.onpointercancel=rail.onlostpointercapture=release;
 rail.onpointerleave=()=>{if(!skip)release()};
 rail.addEventListener('click',e=>{if(skip&&e.detail)e.stopImmediatePropagation()},true);
 rail.onkeydown=e=>{
  const box=e.target.closest('.tile');if(!box)return;
  const next=e.key==='ArrowRight'?box.nextElementSibling:e.key==='ArrowLeft'?box.previousElementSibling:null;
  if(next){e.preventDefault();next.firstChild.focus({preventScroll:true});reveal(next.nodeRef)}
  if(e.key==='ArrowDown'&&!box.lastChild.hidden){
   e.preventDefault();if(branch!==box.nodeRef)box.lastChild.click();secondary.querySelector('button')?.focus();
  }
  if(e.key==='ArrowUp'&&branch){const back=branch;$('ancestor').click();back.tile.firstChild.focus()}
 };
}
function toggleDrawer(on){
 drawer.inert=!on;drawer.classList.toggle('open',on);
 for(const id of ['burger','map-burger'])$(id).setAttribute('aria-expanded',String(on));
 branch=null;shownFocus=null;
 if(on){
  $('finder').hidden=$('layers').hidden=toolsPanel.hidden=true;
  audit();syncFocus(true);
 }else $('satellites').hidden=true;
}
function syncFocus(force){
 const b=$('mp').hidden?sel:mapPreview||sel;
 if(!force&&shownFocus===b)return;
 shownFocus=b;const n=catalogue.get(b);
 branch=n?.depth?n.parent:null;populate();
 if(n){reveal(rootOf(n));if(branch)reveal(n)}
}
function updateBrowser(){
 const now=performance.now(),open=drawer.classList.contains('open');
 if(now>nextAudit||catalogue.size!==B.length){audit();nextAudit=now+450}
 pollThumbs();thumbBudget=1;
 if(open||!$('mp').hidden){
   const focus=$('mp').hidden?sel:mapPreview;
   if(focus&&B.includes(focus))ensureThumb(focus);
 }
 if(sel&&!$('info-chip').hidden&&$('mp').hidden){
  ensureThumb(sel);paintThumb($('info-chip').firstElementChild,sel);
 }
 if(!open)return;
 syncFocus(false);
 for(const rail of [primary,secondary]){
  if(rail===secondary&&!branch)continue;
  const w=rail.firstElementChild?.offsetWidth+8;
  if(!w)continue;
  for(let i=Math.floor(rail.scrollLeft/w);i<Math.ceil((rail.scrollLeft+rail.clientWidth)/w);i++){
   const el=rail.children[i];if(!el)continue;
   const b=el.nodeRef.b;ensureThumb(b);paintThumb(el.firstChild.firstChild,b);
  }
 }
}
/* Перелёт. Сначала поворачиваем камеру на цель, затем сокращаем расстояние
   по логарифмической шкале. Все смещения вычисляются в double относительно цели. */
const travelEye=V3(),travelDir=V3(),travelDelta=V3(),travelQ=new T.Quaternion();
function distanceFor(b){
 const aspect=Math.max(1,innerHeight/innerWidth);
 return b.vr*(b.dk?13:b.spin?155:b.pgxRing?Math.max(7.6,6.1*aspect):Math.max(4.5,2.85*aspect));
}
function brightAngle(b){
 const s=mainStar();
 return s&&s!==b?Math.atan2(s.pos.z-b.pos.z,s.pos.x-b.pos.x)+.68:cam.th;
}
function approachPitch(b,angle){
 if(b.dk)return Math.PI/2-.095-Math.atan(Math.tan(b.tilt+b.dk.rotation.z)*Math.cos(angle));
 // Угол к плоскости колец сохраняет видимость делений при случайной долготе планеты.
 const axis=b.pgxRing?.axis;
 if(!axis)return 1.17;
 const a=axis.x*Math.cos(angle)+axis.z*Math.sin(angle);
 const phase=Math.atan2(a,axis.y);
 const tilt=Math.acos(pgClamp(.4/Math.hypot(a,axis.y),0,1));
 return pgClamp(phase+(phase>0?Math.PI-tilt:tilt),.42,2.72);
}
function travelTo(b){
 if(!B.includes(b))return;
 if(!$('mp').hidden)A.closeMap();
 toggleDrawer(false);$('finder').hidden=toolsPanel.hidden=true;
 cancelFlight();
 const delta=C.position.clone().sub(b.pos),from=delta.length(),look=C.getWorldDirection(V3()).negate();
 if(vm==='surf')exitSurf();
 vm='free';brush=-1;thr=false;select(b);collapsed=true;syncHUD();
 const yaw=Math.atan2(delta.z,delta.x),pitch=Math.acos(pgClamp(delta.y/(from||1),-1,1));
 const angle=brightAngle(b)-yaw;
 flight={b,start:performance.now(),from,yaw,pitch,dyaw:Math.atan2(Math.sin(angle),Math.cos(angle)),
  targetPitch:approachPitch(b,brightAngle(b)),q:new T.Quaternion().setFromUnitVectors(look,delta.normalize()),look,
  duration:matchMedia('(prefers-reduced-motion: reduce)').matches?1:1550};
 cam.f=b;cam.o.set(0,0,0);
}
function cancelFlight(){
 if(!flight)return;
 flight=null;cam.dg=cam.d;cam.f=null;fol=null;osBtn($('lk'),'lk','Закрепить');
}
function advanceFlight(){
 const f=flight,b=f.b,t=pgClamp((performance.now()-f.start)/f.duration);
 const turn=sstep(0,.28,t),move=sstep(.2,1,t),arc=sstep(.3,.96,t);
 const th=f.yaw+arc*f.dyaw,ph=f.pitch+(f.targetPitch-f.pitch)*arc;
 const dist=Math.exp((1-move)*Math.log(Math.max(f.from,b.vr*1.04))+move*Math.log(distanceFor(b)));
 travelDir.set(Math.sin(ph)*Math.cos(th),Math.cos(ph),Math.sin(ph)*Math.sin(th));
 travelEye.copy(b.pos).addScaledVector(travelDir,dist);
 // Держим камеру вне поверхности при сближении с другим телом.
 let near=dist*.006;
 for(const o of B){
  const clearance=o.vr*1.035;
  const gap=travelEye.distanceTo(o.pos);
  near=Math.min(near,Math.max(o.vr*.001,gap-o.vr)*.3);
  if(gap<clearance)
   travelEye.copy(travelDelta.copy(travelEye).sub(o.pos).setLength(clearance)).add(o.pos);
 }
 travelDir.copy(travelEye).sub(b.pos);
 cam.d=cam.dg=travelDir.length();
 if(turn<1)travelDir.copy(f.look).applyQuaternion(travelQ.identity().slerp(f.q,turn));
 else travelDir.normalize();
 cam.th=Math.atan2(travelDir.z,travelDir.x);cam.ph=Math.acos(pgClamp(travelDir.y,-1,1));
 cam.t.copy(travelEye).addScaledVector(travelDir,-cam.d);C.up.set(0,1,0);setCam();
 C.near=Math.max(1e-12,near);
 if(t>=1){flight=null;cam.t.copy(b.pos);cam.f=fol=b}
}
/* Карта. Ортографическая проекция общей сцены, без постобработки.
   До загрузки в GPU координаты остаются локальными и двойной точности. */
const orbitScene=new T.Scene(),atlasCam=new T.OrthographicCamera(0,1,1,0,.1,10);
atlasCam.position.z=2;orbitScene.background=new T.Color(0x070d14);
const chart={anchor:null,center:V3(),offset:V3(),right:V3(),down:V3(),scale:1,goal:1,fit:1,
 yaw:0,tilt:.38,pivotX:0,pivotY:0,cx:0,cy:0,w:0,h:0,fitMode:true};
const layers={paths:true,names:true,moons:true,dust:true,rings:true,axes:true,grid:false};
const orbitColors=[0x92adbf,0x849daf,0xb0bec7,0x8db0b6],atlasOrigin=V3();
const unitX=v=>v.dot(chart.right),unitY=v=>v.dot(chart.down);
function mapBasis(){
 const m=chart,c=Math.cos(m.yaw),s=Math.sin(m.yaw),k=Math.cos(m.tilt);
 m.right.set(c,0,s);m.down.set(-s*k,-Math.sin(m.tilt),c*k);
}
function mapSize(){
 const m=chart,p=Math.min(devicePixelRatio,MOB?1.5:2);
 m.w=innerWidth;m.h=innerHeight;mc.width=Math.round(m.w*p);mc.height=Math.round(m.h*p);
 mx.setTransform(mc.width/m.w,0,0,mc.height/m.h,0,0);
 mx.font='13px "Segoe UI", Arial, sans-serif';mx.textBaseline='middle';
 atlasCam.right=m.w;atlasCam.top=m.h;atlasCam.updateProjectionMatrix();
 m.cx=m.w*.5;m.cy=m.h*.5;
}
function stateOrbit(n){
 n.valid=false;
 if(!n.parent)return;
 const b=n.b,o=n.parent.b,mu=G*(b.m+o.m),{r,v,h,u,w}=n;
 r.subVectors(b.pos,o.pos);v.subVectors(b.vel,o.vel);h.crossVectors(r,v);
 const d=r.length(),hh=h.lengthSq();
 if(!(d>0&&mu>0&&hh>1e-36))return;
 h.normalize();n.i=Math.acos(pgClamp(h.y,-1,1))*180/Math.PI;
 if(b.rail?.host===o&&!b.rail.days){
  n.e=0;n.p=b.rail.a*o.vr;u.set(Math.cos(o.tilt),Math.sin(o.tilt),0);
  n.period=pgTau*d/v.length();
 }else{
  n.p=hh/mu;
  u.copy(r).multiplyScalar(v.lengthSq()-mu/d).addScaledVector(v,-r.dot(v)).divideScalar(mu);
  n.e=u.length();
  if(n.e<1e-10){n.e=0;u.copy(r)}
  u.normalize();
 }
 w.crossVectors(h,u).normalize();
 n.peri=n.p/(1+n.e);n.apo=n.e<1?n.p/(1-n.e):Infinity;
 n.a=n.e===1?Infinity:n.peri/(1-n.e);
 if(b.rail?.days)n.period=b.rail.days/365.25;else if(!b.rail)n.period=n.e<1?pgTau*Math.sqrt(n.a**3/mu):Infinity;
 n.valid=Number.isFinite(n.peri)&&n.p>0;
}
function fitMap(){
 audit();mapSize();
 const m=chart,s=mainStar();m.yaw=0;m.tilt=.38;mapBasis();
 m.anchor=s;m.offset.set(0,0,0);m.center.copy(s?.pos||ZERO);
 let radius=.001;
 for(const n of ordered){
  stateOrbit(n);
  radius=Math.max(radius,n.b.pos.distanceTo(m.center)+n.b.vr*2);
  if(n.valid&&Number.isFinite(n.apo)&&!n.depth&&n.apo<Math.max(1e4*AU_SCENE,radius*20))
   radius=Math.max(radius,n.apo+n.parent.b.pos.distanceTo(m.center));
 }
 m.scale=m.fit=m.goal=.42*Math.min(m.w-40,m.h-80)/(B.length?radius:1);
 m.fitMode=true;m.pivotX=m.cx;m.pivotY=m.cy;
}
function zoomMap(factor,x=chart.cx,y=chart.cy){
 const m=chart;m.fitMode=false;m.pivotX=x;m.pivotY=y;
 m.goal=pgClamp(m.goal*factor,Math.min(m.fit*.02,1e-4),1e12);
}
function panMap(dx,dy){
 const m=chart;
 m.offset.addScaledVector(m.right,-dx/m.scale).addScaledVector(m.down,-dy/m.scale);m.fitMode=false;
}
function centerMap(b,mode='body'){
 const n=catalogue.get(b);if(!n)return;
 const m=chart;m.anchor=b;m.offset.set(0,0,0);
 const a=mode==='rings'?b.vr*(b.pgxRing?.outer||2)*1.25:
   mode==='moons'?n.children.reduce((r,c)=>Math.max(r,c.b.pos.distanceTo(b.pos)*1.2),b.vr*2):0;
 m.pivotX=m.cx;m.pivotY=m.cy;m.fitMode=false;
 if(a)m.goal=.35*Math.min(m.w,m.h)/a;
 else if(n.depth&&n.r.length()*m.goal<40){
  m.goal=Math.min(1e12,65/Math.max(1e-12,n.r.length()));
 }
 if(innerWidth<900||innerHeight<600)$('map-info').classList.add('compact');
}
function lineFor(n){
 if(!n.line){
  const g=new T.BufferGeometry(),buf=new T.BufferAttribute(new Float32Array(6*128),3);
  g.setAttribute('position',buf.setUsage(T.DynamicDrawUsage));
  n.line=new T.LineSegments(g,new T.LineBasicMaterial({transparent:true,depthWrite:false,depthTest:false}));
  n.line.frustumCulled=false;orbitScene.add(n.line);
 }
 return n.line;
}
// Рациональная квадратичная дуга в однородных координатах. Отбрасываем
// невидимые ветви по выпуклой оболочке, делим до ошибки < 0,24 пикселя.
let segments,used;
function arcSegment(ax,ay,aw,bx,by,bw,cx,cy,cw,level){
 const m=chart,x=ax/aw,y=ay/aw,X=cx/cw,Y=cy/cw,k=bx/bw,l=by/bw;
 if(bw>0&&(Math.max(x,k,X)<-1||Math.min(x,k,X)>m.w+1||Math.max(y,l,Y)<-1||Math.min(y,l,Y)>m.h+1))return;
 const dx=X-x,dy=Y-y,t=pgClamp(((k-x)*dx+(l-y)*dy)/(dx*dx+dy*dy||1));
 if(level<32&&(bw<=0||(k-x-t*dx)**2+(l-y-t*dy)**2>.055)){
  const abx=(ax+bx)/2,aby=(ay+by)/2,abw=(aw+bw)/2,bcx=(bx+cx)/2,bcy=(by+cy)/2,bcw=(bw+cw)/2;
  const u=(abx+bcx)/2,v=(aby+bcy)/2,w=(abw+bcw)/2;
  arcSegment(ax,ay,aw,abx,aby,abw,u,v,w,level+1);
  arcSegment(u,v,w,bcx,bcy,bcw,cx,cy,cw,level+1);
  return;
 }
 // Clip before conversion to float32, including almost straight escape paths.
 let lo=0,hi=1;
 if(dx){lo=Math.max(lo,((dx>0?-2:m.w+2)-x)/dx);hi=Math.min(hi,((dx>0?m.w+2:-2)-x)/dx)}
 if(dy){lo=Math.max(lo,((dy>0?-2:m.h+2)-y)/dy);hi=Math.min(hi,((dy>0?m.h+2:-2)-y)/dy)}
 if(hi<lo)return;
 if(used+6>segments.length){const big=new Float32Array(segments.length*2);big.set(segments);segments=big}
 segments[used++]=x+lo*dx;segments[used++]=m.h-y-lo*dy;segments[used++]=0;
 segments[used++]=x+hi*dx;segments[used++]=m.h-y-hi*dy;segments[used++]=0;
}
function orbitPath(n){
 if(n.line)n.line.visible=false;
 if(!n.valid||!layers.paths||!n.alpha)return;
 const m=chart,s=m.scale,host=n.parent.b,focus=n.b===mapPreview;
 atlasOrigin.subVectors(host.pos,m.center);
 const x=m.cx+s*unitX(atlasOrigin),y=m.cy+s*unitY(atlasOrigin);
 const ux=unitX(n.u)*s,uy=unitY(n.u)*s,vx=unitX(n.w)*s,vy=unitY(n.w)*s;
 n.px=x+ux*n.peri;n.py=y+uy*n.peri;n.ax=x-ux*n.apo;n.ay=y-uy*n.apo;
 const reach=n.apo*s;
 if(reach<1||x+reach<0||y+reach<0||x-reach>m.w||y-reach>m.h)return;
 const line=lineFor(n),g=line.geometry;
 // Reuse only exactly equal projected arcs. The clipping rectangle and
 // escape asymptote are part of the key. Labels and picking stay live.
 const key=n.pathKey??=new Float64Array(11);
 const length=n.e<1?0:n.r.length();
 if(key[0]!==x||key[1]!==y||key[2]!==ux||key[3]!==uy||key[4]!==vx||key[5]!==vy||
    key[6]!==m.w||key[7]!==m.h||key[8]!==n.p||key[9]!==n.e||key[10]!==length||
    n.pathScale!==s||n.pathPeri!==n.peri){
   key.set([x,y,ux,uy,vx,vy,m.w,m.h,n.p,n.e,length]);n.pathScale=s;n.pathPeri=n.peri;
   segments=g.attributes.position.array;used=0;
   // r = p / (1 + e cos ν). Ограничиваем открытые ветви за границей поля.
   const far=Math.max(n.r.length()*2,n.peri*2,(Math.hypot(x,y)+m.w+m.h)*1e5/s);
   const end=n.e<1?Math.PI:Math.acos(pgClamp((n.p/far-1)/n.e,-1+1e-15,1));
   const step=end/2,half=Math.cos(step/2);
   for(let j=-2;j<2;j++){
    const a=j*step,c=a+step,b=a+step*.5;
    const ca=Math.cos(a),cb=Math.cos(b),cc=Math.cos(c),sa=Math.sin(a),sb=Math.sin(b),sc=Math.sin(c);
    const wa=1+n.e*ca,wb=half+n.e*cb,wc=1+n.e*cc;
    arcSegment(x*wa+n.p*(ux*ca+vx*sa),y*wa+n.p*(uy*ca+vy*sa),wa,
      x*wb+n.p*(ux*cb+vx*sb),y*wb+n.p*(uy*cb+vy*sb),wb,
      x*wc+n.p*(ux*cc+vx*sc),y*wc+n.p*(uy*cc+vy*sc),wc,0);
   }
   n.pathCount=used;
   if(!used)return;
   if(segments!==g.attributes.position.array){
    g.dispose();g.setAttribute('position',new T.BufferAttribute(segments,3).setUsage(T.DynamicDrawUsage));
   }
   g.setDrawRange(0,used/3);
   const attr=g.attributes.position;attr.updateRange.offset=0;attr.updateRange.count=used;attr.needsUpdate=true;
 }
 if(!n.pathCount)return;
 line.material.color.setHex(focus?0x9ed6e5:orbitColors[n.color]);
 line.material.opacity=n.alpha*(focus?.99:n.depth?.48:.62);line.renderOrder=focus?2:1;line.visible=true;
}
/* Слои карты и подписи. Буфер занятых прямоугольников переиспользуется. */
const labelBoxes=new Float64Array(4096);
let boxCount=0,nextReadout=0;
function reserve(x,y,w,h){
 if(boxCount>=labelBoxes.length)return;
 labelBoxes[boxCount++]=x;labelBoxes[boxCount++]=y;labelBoxes[boxCount++]=x+w;labelBoxes[boxCount++]=y+h;
}
function freeSpace(x,y,w,h){
 if(x<4||y<4||x+w>chart.w-4||y+h>chart.h-4||boxCount===labelBoxes.length)return false;
 for(let i=0;i<boxCount;i+=4)
  if(x<labelBoxes[i+2]&&x+w>labelBoxes[i]&&y<labelBoxes[i+3]&&y+h>labelBoxes[i+1])return false;
 return true;
}
function inChart(x,y,r=0){return x>=-r&&x<=chart.w+r&&y>=-r&&y<=chart.h+r}
function circleAt(x,y,r,stroke=false){
 mx.beginPath();mx.arc(x,y,r,0,pgTau);if(stroke)mx.stroke();else mx.fill();
}
function renderParticles(pool,size){
 const m=chart,p=pool.p,o=m.center,s=m.scale;
 for(let i=0;i<pool.count;i++){
  if(pool.owner[i]&&(!layers.rings||pool.seeded[i]))continue;
  const j=i*3;
  atlasOrigin.set(p[j]-o.x,p[j+1]-o.y,p[j+2]-o.z);
  const x=m.cx+unitX(atlasOrigin)*s,y=m.cy+unitY(atlasOrigin)*s;
  if(inChart(x,y)){const d=size*pgClamp(pool.size[i],.5,2.1);mx.fillRect(x,y,d,d)}
 }
}
function drawGrid(){
 const m=chart;
 atlasOrigin.subVectors(m.anchor?.pos||ZERO,m.center);
 const x=m.cx+unitX(atlasOrigin)*m.scale,y=m.cy+unitY(atlasOrigin)*m.scale;
 mx.strokeStyle='#637b9040';mx.lineWidth=1;
 for(let r=10**Math.ceil(Math.log10(20/m.scale))*m.scale;r<m.w+m.h;r*=10){
  mx.beginPath();mx.ellipse(x,y,r,r*Math.cos(m.tilt),0,0,pgTau);mx.stroke();
 }
}
function drawMapRings(n){
 const ring=n.b.pgxRing,f=n.b.vr*chart.scale;
 if(!ring||!layers.rings||ring.outer*f<5||!inChart(n.x,n.y,ring.outer*f*1.3))return;
 const ux=unitX(ring.x)*f,uy=unitY(ring.x)*f,vx=unitX(ring.y)*f,vy=unitY(ring.y)*f;
 mx.save();mx.transform(ux,uy,vx,vy,n.x,n.y);
 if(!ring.measured&&!ring.breach){
   mx.globalAlpha=sstep(0,1,ring.formation.x)*(1-ring.loss);
   mx.rotate(ring.apsis);mx.scale(1,Math.sqrt(1-ring.e*ring.e));
   mx.fillStyle='#b8b2a753';mx.beginPath();
   for(const a of [ring.inner,ring.outer]){
     mx.moveTo(a*(1-ring.e),0);mx.arc(-ring.e*a,0,a,0,pgTau);
   }
   mx.fill('evenodd');mx.restore();return;
 }
 const rows=12,sectors=96;
 mx.fillStyle='#b8b2a7';
 for(let j=0;j<rows;j++){
   const t=(j+.5)/rows,a=ring.inner+t*(ring.outer-ring.inner);
   const start=.31*t;
   const alpha=ring.measured?.42*sstep(0,1,ring.formation.x)*pgClamp(ring.optical*laneAt(ring,a,0)*RING.tauMax):
      .34*sstep(start,start+.69,ring.formation.x)*(1-ring.loss);
   if(alpha<.001)continue;
   for(let i=0;i<sectors;i++){
     const p=pgTau*i/sectors,q=pgTau*(i+1.025)/sectors;
     mx.globalAlpha=ring.measured?pgClamp(alpha*measuredSector(ring,a,.5*(p+q))):
       alpha*(1-sstep(0,.91,breachAt(ring,a,(p+q)*.5)));
     mx.beginPath();
     for(let k=0;k<4;k++){
       const angle=k===1||k===2?q:p;
       const rad=(ring.inner+(j+(k>1?1.02:0))*(ring.outer-ring.inner)/rows)*
         (1-ring.e**2)/(1+ring.e*Math.cos(angle-ring.apsis));
       mx.lineTo(rad*Math.cos(angle),rad*Math.sin(angle));
     }
     mx.closePath();mx.fill();
   }
 }
 mx.restore();
}
function drawMarker(n){
 n.label=false;
 if(n.alpha<=0)return;
 const b=n.b,selected=b===mapPreview,real=b.vr*chart.scale;
 const r=n.radius=Math.hypot(real,b.star?5:n.depth?2.45:3.6),x=n.x,y=n.y;
 mx.globalAlpha=n.alpha;
 drawMapRings(n);
 if(!inChart(x,y,r+12))return;
 const t=sstep(3,10,real);
 if(t<1||!mapGlobeCache.has(b)||r>=1e6){
  mx.fillStyle=selected?'#9ed6e5':b.star?'#ffebc5':n.depth?'#a1b5c3':'#d0dbe4';
  if(r<1e6)circleAt(x,y,r);else if(Math.hypot(x,y)<r)mx.fillRect(0,0,chart.w,chart.h);
 }
 if(t>0&&r<1e6){
  ensureThumb(b);mx.globalAlpha=t*n.alpha;drawMapGlobe(mx,b,x,y,r*1.075);mx.globalAlpha=n.alpha;
 }
 if(selected&&r<1e6){
  mx.strokeStyle='#9ed6e5';mx.lineWidth=1.5;circleAt(x,y,r+6,true);
 }
 reserve(x-r-3,y-r-3,2*r+6,2*r+6);
}
function labelBody(n){
 if(!layers.names||!n.alpha||!inChart(n.x,n.y,n.radius))return;
 const selected=n.b===mapPreview,gap=n.radius+(selected?12:7);
 const fade=selected||!n.parent||n.depth?1:sstep(4,12,n.r.length()*chart.scale);
 if(fade<.08)return;
 if(!n.labelWidth)n.labelWidth=Math.ceil(mx.measureText(n.name).width)+10;
 const w=n.labelWidth;
 for(let j=0;j<10;j++){
  const side=j%2===0?1:-1,k=j>>1,offset=k===0?0:(k%2?1:-1)*(k<3?19:39);
  const x=n.x+side*gap-(side<0?w:0),y=n.y+offset-10;
  if(!freeSpace(x,y,w,20))continue;
  reserve(x,y,w,20);
  n.label=true;n.lx=x;n.ly=y;
  mx.globalAlpha=n.alpha*fade;
  if(offset){
   mx.strokeStyle='#90a7b27a';mx.lineWidth=1;mx.beginPath();mx.moveTo(n.x+side*n.radius,n.y);
   mx.lineTo(x+(side<0?w:0),y+10);mx.stroke();
  }
  mx.fillStyle='#070d14ce';mx.fillRect(x,y,w,20);
  mx.fillStyle=selected?'#9ed6e5':n.depth?'#b9c9d4':'#e0e9f1';mx.fillText(n.name,x+5,y+10);
  return;
 }
}
function apsis(x,y,peri,selected){
 if(!inChart(x,y))return;
 mx.strokeStyle=selected?'#9ed6e5':'#8298a7';mx.lineWidth=1;
 const r=selected?4:2;
 mx.beginPath();mx.moveTo(x,y-r);mx.lineTo(x+r,y);mx.lineTo(x,y+r);mx.lineTo(x-r,y);mx.closePath();mx.stroke();
 if(selected&&freeSpace(x+6,y-9,90,18)){
  reserve(x+6,y-9,90,18);mx.fillStyle='#9ed6e5';mx.fillText(peri?'Перицентр':'Апоцентр',x+8,y);
 }
}
function updateMapView(){
 const m=chart;
 if(m.scale!==m.goal){
  const next=Math.abs(Math.log(m.goal/m.scale))<.0005?m.goal:m.scale*(m.goal/m.scale)**.32;
  const shift=1/m.scale-1/next;
  m.offset.addScaledVector(m.right,(m.pivotX-m.cx)*shift).addScaledVector(m.down,(m.pivotY-m.cy)*shift);
  m.scale=next;
 }
 m.center.copy(m.anchor?.pos||ZERO).add(m.offset);
 let index=0;
 for(const n of ordered){
  stateOrbit(n);
  atlasOrigin.subVectors(n.b.pos,m.center);
  n.x=m.cx+unitX(atlasOrigin)*m.scale;n.y=m.cy+unitY(atlasOrigin)*m.scale;
  if(!n.depth){n.color=n.parent?n.parent.index%4:index%4;n.alpha=1}
  else{
   const span=n.r.length()*m.scale;
   n.color=(n.parent.index%3)+1;
   n.alpha=layers.moons?n.parent.alpha*sstep(6,28,span):0;
  }
  n.index=index++;
  orbitPath(n);
 }
}
// Пересчитываем зоны панелей только при изменении размеров.
const obstacles=['map-bar','map-info','map-zoom','layers','scale'];
let obstacleDirty=true,obstacleCount=0;
const panelObserver=new ResizeObserver(()=>obstacleDirty=true);
for(const id of obstacles)panelObserver.observe($(id));
addEventListener('resize',()=>obstacleDirty=true);
function reservePanels(){
 if(obstacleDirty){
  boxCount=0;
  for(const id of obstacles){
   const el=$(id);if(el.hidden)continue;
   const rect=el.getBoundingClientRect();reserve(rect.x,rect.y,rect.width,rect.height);
  }
  obstacleCount=boxCount;obstacleDirty=false;
 }
 boxCount=obstacleCount;
}
function drawMap(){
 const m=chart,now=performance.now();
 updateMapView();R.render(orbitScene,atlasCam);
 mx.clearRect(0,0,m.w,m.h);mx.globalAlpha=1;
 if(layers.grid)drawGrid();
 if(layers.dust){
  mx.fillStyle='#9aaebe5c';renderParticles(pgxDust,1.15);
  mx.fillStyle='#c2d0d799';renderParticles(FRG,1.7);
 }
 boxCount=0;
 if(now>=nextReadout){readout();nextReadout=now+180}
 reservePanels();
 const focus=catalogue.get(mapPreview);
 for(let i=priority.length-1;i>=0;i--)if(priority[i]!==focus)drawMarker(priority[i]);
 if(focus){drawMarker(focus);labelBody(focus)}
 for(const n of priority)if(n!==focus)labelBody(n);
 if(layers.axes&&layers.paths)for(const n of ordered){
  if(!n.line?.visible||n.e<1e-8||n.peri*m.scale<12&&n!==focus)continue;
  mx.globalAlpha=n.alpha*(n===focus?1:.65);
  apsis(n.px,n.py,true,n===focus);
  if(n.e<1)apsis(n.ax,n.ay,false,n===focus);
 }
 mx.globalAlpha=1;
}
const fields=['Центр орбиты','Спутники','Радиус','Масса','Большая полуось','Эксцентриситет','Наклонение','Период','Перицентр','Апоцентр'];
const values=fields.map(label=>{
 const row=document.createElement('div');row.className='kv';
 row.innerHTML='<span>'+label+'</span><span></span>';$('parameters').append(row);
 return row.lastChild;
});
function scientific(value){
 if(!value||Math.abs(value)<1e7&&Math.abs(value)>=.0001)return fmt(value);
 const exp=Math.floor(Math.log10(Math.abs(value)));
 const digits=String(exp).replace(/[-0-9]/g,d=>d==='-'?'⁻':'⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)]);
 return fmt(value/10**exp)+' × 10'+digits;
}
const distanceText=a=>!Number.isFinite(a)?'—':Math.abs(a)<.001*AU_SCENE?fmt(PGSC.km(a))+' км':fmt(a/AU_SCENE)+' а. е.';
function readout(){
 const span=130/chart.scale,unit=span<.001*AU_SCENE?AU_KM/AU_SCENE:1/AU_SCENE;
 const decade=10**Math.floor(Math.log10(span*unit)),ratio=span*unit/decade;
 const key=(ratio>5?5:ratio>2?2:1)*decade/unit;
 $('scale').style.width=key*chart.scale+'px';$('scale').firstChild.textContent=distanceText(key);
 const n=catalogue.get(mapPreview);
 if(!n)return;
 const b=n.b,period=n.period*365.25;
 $('map-name').textContent=n.name;$('map-type').textContent=bodyType(b);
 $('map-moons').hidden=!n.children.length||!!b.star;$('map-rings').hidden=!b.pgxRing;
 const data=[n.parent?.name||'—',b.star?'—':n.children.length,
  fmt(b.star?(b.dk?b.m*BH_OPTICS.rsKmPerSolarMass:b.star[3]*SUN_KM):b.rE*PGSC.earthKm)+' км',
  scientific(b.m*PGSC.solarKg)+' кг',distanceText(n.a),fmt(n.e),fmt(n.i)+'°',
  !Number.isFinite(period)?'Незамкнутая':period<1?fmt(period*24)+' ч':fmt(period)+' сут',
  distanceText(n.peri),distanceText(n.apo)];
 for(let i=0;i<values.length;i++)values[i].textContent=i>3&&!n.valid?'—':data[i];
}
function chooseMap(b){
 mapPreview=b;obstacleDirty=true;$('map-info').hidden=!b;
 if(!b)return;
 $('map-info').classList.toggle('compact',innerWidth<900||innerHeight<600);
 $('map-data').scrollTop=0;nextReadout=0;readout();
}
function pickMap(x,y){
 let best=null,score=Infinity;
 for(const n of priority){
  if(n.alpha<.28)continue;
  if(n.label&&x>=n.lx&&x<=n.lx+n.labelWidth&&Math.abs(y-n.ly-10)<12){best=n;break}
  const dist=Math.hypot(x-n.x,y-n.y);
  if(dist<Math.max(22,n.radius)&&dist<score){score=dist;best=n}
 }
 chooseMap(best?.b||null);
}
const pointers=new Map();
let gesture=null;
mc.onpointerdown=e=>{
 mc.setPointerCapture(e.pointerId);mc.classList.add('dragging');
 pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
 gesture={moved:pointers.size>1||e.button!==0,x:e.clientX,y:e.clientY};
};
mc.onpointermove=e=>{
 const p=pointers.get(e.pointerId);if(!p)return;
 const x=e.clientX,y=e.clientY,dx=x-p.x,dy=y-p.y;
 if(!gesture.moved&&Math.hypot(x-gesture.x,y-gesture.y)<5)return;
 gesture.moved=true;
 if(pointers.size>1){
  for(const q of pointers.values())if(p!==q){
   const ratio=Math.hypot(x-q.x,y-q.y)/Math.max(1,Math.hypot(p.x-q.x,p.y-q.y));
   zoomMap(ratio,(x+q.x)/2,(y+q.y)/2);panMap(dx/2,dy/2);break;
  }
 }else if(e.buttons&2){
  chart.yaw-=dx*.006;chart.tilt=pgClamp(chart.tilt+dy*.005,0,1.5);mapBasis();
 }else panMap(dx,dy);
 p.x=x;p.y=y;
};
mc.onpointerup=mc.onpointercancel=mc.onlostpointercapture=e=>{
 if(!pointers.delete(e.pointerId)||pointers.size)return;
 if(e.type==='pointerup'&&!gesture.moved)pickMap(e.clientX,e.clientY);
 mc.classList.remove('dragging');
};
mc.oncontextmenu=e=>e.preventDefault();
mc.onwheel=e=>{e.preventDefault();zoomMap(Math.exp(pgClamp(-e.deltaY*(e.deltaMode?.06:.0025),-2,2)),e.clientX,e.clientY)};
mc.onkeydown=e=>{
 if(e.key==='+'||e.key==='=')zoomMap(2);
 if(e.key==='-')zoomMap(.5);
 if(e.key.startsWith('Arrow'))panMap(48*((e.key==='ArrowLeft')-(e.key==='ArrowRight')),48*((e.key==='ArrowUp')-(e.key==='ArrowDown')));
};
addEventListener('resize',()=>{if(!$('mp').hidden)chart.fitMode?fitMap():mapSize()});

const viewPoint=V3();
let hasFraming=false;
function frameView(){
 if(vm==='surf'){SurveyFlight.frame();return}
 const panel=[$('tools'),$('settings'),$('info')].find(e=>!e.hidden);
 if(innerWidth>=900||flight||!sel||!panel||vm==='surf'||ringFocus||document.body.classList.contains('nohud')){
  if(hasFraming){C.zoom=1;C.clearViewOffset();hasFraming=false}
  return;
 }
 const rect=panel.getBoundingClientRect(),w=innerWidth,h=innerHeight;
 C.updateMatrixWorld();
 viewPoint.copy(sel.pos).applyMatrix4(C.matrixWorldInverse);
 const depth=-viewPoint.z,top=$('sr').getBoundingClientRect().bottom+8;
 if(depth<=sel.vr||rect.top<=top){
  if(hasFraming){C.zoom=1;C.clearViewOffset();hasFraming=false}
  return;
 }
 const free=rect.top-top,focusY=top+free/2;
 const focal=h/(2*Math.tan(C.fov*Math.PI/360));
 const radius=focal*sel.vr*(sel.dk?5.4:sel.spin?6:sel.pgxRing?sel.pgxRing.outer*(1+sel.pgxRing.e):sel.star?1.35:Math.max(1.3,sel.ahv||1))/Math.sqrt(depth*depth-sel.vr*sel.vr);
 C.zoom=Math.min(1,(free/2-8)/radius,(w/2-12)/radius);
 C.zoom=Math.max(.01,C.zoom);
 C.setViewOffset(w,h,viewPoint.x*focal*C.zoom/depth,h/2-viewPoint.y*focal*C.zoom/depth-focusY,w,h);
 hasFraming=true;
}
