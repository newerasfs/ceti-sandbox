/* HUD state and touch interactions */
const ui=document.body,toolsPanel=$('tools'),toolScroll=$('tsc');
const uiAction=name=>document.querySelector('[data-a="'+name+'"]');
const pressed=(button,on)=>{button.classList.toggle('on',on);button.setAttribute('aria-pressed',String(on))};
function setSnap(index){
 toolsPanel.dataset.snap=index;
 $('grip').setAttribute('aria-label','Высота панели: '+['минимум','половина','максимум'][index]);
 toolScroll.inert=index===0&&innerWidth<900;
}
function snapHeights(){
 const viewport=window.innerHeight,dock=viewport-toolsPanel.getBoundingClientRect().bottom;
 const top=$('sr').getBoundingClientRect().bottom+10;
 const max=Math.max(60,viewport-dock-top);
 return [60,Math.min(max,Math.max(190,viewport*.42)),max];
}
setSnap(1);
A.snap=()=>setSnap((Number(toolsPanel.dataset.snap)+1)%3);
{
 const grip=$('grip');
 let drag=null,skipClick=false;
 grip.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0)return;
  skipClick=false;
  drag={id:e.pointerId,y:e.clientY,height:toolsPanel.getBoundingClientRect().height};
  grip.setPointerCapture(e.pointerId);
 });
 grip.addEventListener('pointermove',e=>{
  if(!drag||drag.id!==e.pointerId)return;
  const delta=drag.y-e.clientY;
  if(!skipClick&&Math.abs(delta)<6)return;
  skipClick=true;
  const heights=snapHeights(),height=Math.max(heights[0],Math.min(heights[2],drag.height+delta));
  toolsPanel.classList.add('drag');toolsPanel.style.setProperty('--drag-height',height+'px');
 });
 const finish=(e,cancelled)=>{
  if(!drag||drag.id!==e.pointerId)return;
  if(skipClick&&!cancelled){
   const height=toolsPanel.getBoundingClientRect().height,heights=snapHeights();
   const nearest=heights.reduce((best,p,i)=>Math.abs(p-height)<Math.abs(heights[best]-height)?i:best,0);
   setSnap(nearest);
  }
  drag=null;
  toolsPanel.classList.remove('drag');toolsPanel.style.removeProperty('--drag-height');
 };
 grip.addEventListener('pointerup',e=>finish(e,false));
 grip.addEventListener('pointercancel',e=>finish(e,true));
 grip.addEventListener('click',e=>{if(skipClick&&e.detail){e.stopPropagation();skipClick=false}},true);
}
addEventListener('resize',()=>setSnap(Number(toolsPanel.dataset.snap)));

function toolTab(create){
 $('planet-tools').hidden=create;$('create-tools').hidden=!create;
 pressed(uiAction('tabe'),!create);pressed(uiAction('tabc'),create);
 if(innerWidth<900&&toolsPanel.dataset.snap==='0')setSnap(1);
 toolScroll.scrollTop=0;
}
A.tabe=()=>toolTab(false);
A.tabc=()=>toolTab(true);
A.climate=button=>{
 const content=$('climate-controls');
 content.hidden=!content.hidden;
 button.setAttribute('aria-expanded',String(!content.hidden));
};
A.segment=button=>{
 for(const b of $('segments').children){
  const active=b===button;
  pressed(b,active);$('create-'+b.dataset.segment).hidden=!active;
 }
 toolScroll.scrollTop=0;
};
for(const [key,type] of Object.entries(WORLD_TYPES))$('kd').add(new Option(type.label,key));
$('lkd').replaceChildren(...Array.from($('kd').options,o=>o.cloneNode(true)));
TITAN_PROFILES.forEach((v,i)=>$('titan-profile').add(new Option(v.name,i)));
for(const [a,b] of [['kd','lkd'],['lkd','kd']])$(a).onchange=()=>{
 $(b).value=$(a).value;
 $('titan-style').hidden=$('kd').value!=='cryo';
};

/* Обработчики интерфейса. Карта использует тот же цикл симуляции. */
A.smap=()=>{
 if(!$('mp').hidden)return A.closeMap();
 cancelFlight();toggleDrawer(false);
 $('menu').hidden=$('settings').hidden=toolsPanel.hidden=$('finder').hidden=true;
 $('mp').hidden=false;ui.classList.add('mapping');$('mp').prepend(drawer,$('finder'));
 fitMap();chooseMap(null);$('mc').focus({preventScroll:true});
};
A.closeMap=()=>{
 toggleDrawer(false);$('finder').hidden=$('layers').hidden=true;
 $('mp').hidden=true;ui.classList.remove('mapping');ui.append(drawer,$('finder'));
 mapPreview=null;chart.anchor=null;pointers.clear();mc.classList.remove('dragging');$('maps').focus({preventScroll:true});
};
A.layers=()=>{$('layers').hidden=!$('layers').hidden;toggleDrawer(false)};
A.browse=()=>{
 const open=!drawer.classList.contains('open');
 toggleDrawer(open);
};
A.slower=()=>setTimeRate(speed*.033/2);
A.faster=()=>setTimeRate(speed*.033*2);
A.create=()=>{if(toolsPanel.hidden)A.tools();toolTab(true)};
A.search=()=>{
 toggleDrawer(false);$('layers').hidden=true;
 const field=$('query');$('finder').hidden=!$('finder').hidden;
 if(!$('finder').hidden){field.value='';audit();field.focus()}
};
function searchResults(){
 const q=$('query').value.toLowerCase().trim().replaceAll('ё','е');
 const host=$('results');let i=0;
 for(const n of priority)if((n.name+" "+MatterBrush.summary(n.b)).toLowerCase().replaceAll('ё','е').includes(q)){
  let el=host.children[i++];
  if(!el){
   if(host.firstChild?.nodeType===3)host.textContent='';
   el=document.createElement('button');el.className='b';el.innerHTML='<span></span><small></small>';
   el.onclick=()=>{
    $('finder').hidden=true;
    if($('mp').hidden)travelTo(el.body);
    else{chooseMap(el.body);centerMap(el.body)}
   };
   host.append(el);
  }
  if(el.body!==n.b)enterUI(el,Math.min(i,5)*14,4,0);
  el.body=n.b;el.firstChild.textContent=n.name;el.querySelector('small').textContent=n.depth?n.parent.name:bodyType(n.b);
 }
 while(host.children.length>i)host.lastElementChild.remove();
 if(!i)host.textContent='Объекты не найдены';
}
$('query').oninput=searchResults;
$('query').onkeydown=e=>{
 if(e.key==='Enter')$('results').querySelector('button')?.click();
 if(e.key==='ArrowDown')$('results').querySelector('button')?.focus();
};
const layerNames={paths:'Орбиты',names:'Названия',moons:'Спутники',dust:'Пояса и обломки',rings:'Кольца',axes:'Апсиды',grid:'Масштабная сетка'};
for(const key in layers){
 const row=document.createElement('label'),input=document.createElement('input');
 input.type='checkbox';input.checked=layers[key];input.onchange=()=>layers[key]=input.checked;
 row.append(layerNames[key],input);$('layers').append(row);
}
$('map-in').onclick=()=>zoomMap(2.5);
$('map-out').onclick=()=>zoomMap(.4);
$('map-fit').onclick=()=>{chooseMap(null);fitMap()};
$('map-tilt').onclick=()=>{chart.tilt=chart.tilt<.1?.38:chart.tilt<.8?1.1:0;mapBasis()};
$('map-center').onclick=()=>centerMap(mapPreview);
$('map-rings').onclick=()=>{centerMap(mapPreview,'rings');$('map-info').classList.add('compact')};
$('map-moons').onclick=()=>{layers.moons=true;$('layers').children[2].querySelector('input').checked=true;centerMap(mapPreview,'moons');$('map-info').classList.add('compact')};
$('travel').onclick=()=>travelTo(mapPreview);
$('expand-details').onclick=()=>$('map-info').classList.toggle('compact');
$('deselect').onclick=()=>chooseMap(null);
document.addEventListener('pointerdown',e=>{
 if(e.target.closest('#c,[data-a=vorb],[data-a=vfree],[data-a=lock],[data-a=ringclose]'))cancelFlight();
 if(!e.target.closest('#finder,[data-a=search]'))$('finder').hidden=true;
 if(!e.target.closest('#layers,[data-a=layers]'))$('layers').hidden=true;
 if(drawer.classList.contains('open')&&!e.target.closest('#drawer,[data-a=browse]'))toggleDrawer(false);
 else if(branch&&!e.target.closest('#satellites,.more')){branch=null;populate()}
},true);
cv.addEventListener('wheel',cancelFlight,{capture:true,passive:true});
Pilot.onKey(e=>{
 if(e.key==='Escape'){
  if(!$('finder').hidden)$('finder').hidden=true;
  else if(!$('layers').hidden)$('layers').hidden=true;
  else if(drawer.classList.contains('open')){toggleDrawer(false);$($('mp').hidden?'burger':'map-burger').focus()}
  else if(flight)cancelFlight();
  else return;
  e.preventDefault();e.stopImmediatePropagation();return;
 }
 if(!e.target.closest('input,select,#drawer')&&KM[e.code])cancelFlight();
 if(e.key==='ArrowDown'&&e.target.matches('[data-a=browse]')){
  e.preventDefault();if(!drawer.classList.contains('open'))toggleDrawer(true);
  (primary.querySelector('[aria-current=true]')||primary.querySelector('button'))?.focus({preventScroll:true});
 }
},true);

let collapsed=false;
A.imin=()=>{
 collapsed=!collapsed;syncHUD();
 (collapsed?$('info-chip'):$('ia')).focus({preventScroll:true});
};
A.cl=()=>select(null);
const selectBody=select;
select=b=>{
 const previous=sel;
 if(flight&&flight.b!==b)cancelFlight();
 if(b!==previous){
  collapsed=false;
  $('isc').scrollTop=0;
 }
 selectBody(b);
 syncHUD();
};
A.vsurf=()=>SurveyFlight.quickLand(sel);
A.exitSurface=()=>{SurveyFlight.leave();syncHUD()};
A.pause=()=>{if(exposureMode.value)return say('Пауза фоторежима');paused=!paused;syncHUD()};
A.pgMode=()=>{PGK.debug=(PGK.debug+1)%3;syncHUD()};
A.ringt=()=>sel&&!sel.star&&(sel.pgxRing||sel.rmesh)?A.unring():A.ring();
// Launch an ordinary simulated body toward a visible, populated lane.
// The trajectory is free after launch and uses the same swept collision test.
A.ringpass=()=>{
 const b=sel,r=b?.pgxRing;
 if(!r?.stable||r.optical<.0001)return say('Кольца ещё не сформировались');
 const view=C.position.clone().sub(b.pos).normalize();
 const side=view.dot(r.axis)<0?-1:1;
 const radial=V3().crossVectors(r.axis,view);
 if(radial.lengthSq()<1e-6)radial.copy(r.x);
 radial.normalize();
 if(radial.dot(b.u.uL.value)<0)radial.negate();
 radial.applyAxisAngle(r.axis,rnd(-.19,.19));
 const phi=Math.atan2(radial.dot(r.y),radial.dot(r.x));
 let best=-1,a=r.inspectRadius;
 for(let j=0;j<160;j++){
   const t=.1+.8*(j+.5)/160,at=r.inner+t*(r.outer-r.inner);
   const tau=laneAt(r,at,0)*(1-breachAt(r,at,phi))*(.8+.2*Math.sin(Math.PI*t));
   if(tau>best){best=tau;a=at}
 }
 const distance=b.vr*a*(1-r.e**2)/(1+r.e*Math.cos(phi-r.apsis));
 const size=Math.min(.23,.067*b.rE),v=Math.sqrt(G*b.m/distance);
 const rock=mk({name:'Астероид '+(++cn),kind:'airless',rE:size,mE:.65*size**3,atm:0});
 // Tangential speed supports the radius until the inclined orbit crosses the plane.
 const tangent=V3().crossVectors(r.axis,radial);
 rock.pos.copy(b.pos).addScaledVector(radial,distance).addScaledVector(r.axis,side*.4*distance);
 rock.vel.copy(b.vel).addScaledVector(tangent,.94*v).addScaledVector(r.axis,-side*1.48*v);
 rock.pgxAim=b;add(rock);rock.par=b;
 if(innerWidth<900){toolsPanel.hidden=true;collapsed=true;syncHUD()}
 pgx.slowLeft=Math.max(pgx.slowLeft,2*distance/v);
 say(paused?'Астероид готов. Нажмите «Пуск»':'Астероид летит к кольцам');
};
A.ringclose=()=>{
 if(!sel?.pgxRing)return;
 toolsPanel.hidden=true;
 collapsed=true;
 pgxInspectRing(sel.pgxRing);
 syncHUD();
};
$('cloud-preset').onchange=e=>{
 if(!sel||sel.star)return;
 sel.cloudPreset=e.target.value;
 sel.previewRevision=(sel.previewRevision||0)+1;
 syncHUD();
};
$('ring-preset').addEventListener('change',()=>{
 if(!sel||sel.star)return;
 const key=$('ring-preset').value;
 if(sel.pgxRing?.preset)pgxSeedRing(sel,MOB?2500:5000,key);
 else sel.ringPreset=key;
 syncHUD();
});

const normalTools=A.tools;
A.tools=()=>{
 $('mp').hidden=true;
 normalTools();
 if(!toolsPanel.hidden&&sel&&innerWidth<900&&fol!==sel){
  fol=sel;osBtn($('lk'),'ul','Открепить');
 }
};
{
 const settings=A.settings;
 A.settings=()=>{$('mp').hidden=true;settings()};
 const menu=A.menu;
 A.menu=()=>{$('mp').hidden=true;menu()};
}
$('surface-hud').querySelector('[data-a=exitSurface]').title='На орбиту (Esc)';
uiAction('vorb').title='Орбитальный вид';
uiAction('vfree').title='Свободный вид';

const pendingRemovals=[];
function updateDeleteToast(){
 const entry=pendingRemovals.at(-1);
 $('delete-toast').hidden=!entry;
 if(entry)$('delete-message').textContent='Удалено: '+bodyName(entry.body);
}
function finishRemoval(entry,restore){
 if(!entry)return;
 pendingRemovals.splice(pendingRemovals.indexOf(entry),1);
 clearTimeout(entry.timer);
 updateDeleteToast();
 const {body,index,ring,children,nova}=entry;
 if(restore){
  B.splice(Math.min(index,B.length),0,body);
  if(body.star||body.m>1e-8)GS.push(body);
  SR=B.filter(b=>b.star);
  S.add(body.grp);
  if(body.ln)S.add(body.ln);
  if(ring){ring.suspended=false;RNG.list.push(ring);pgxBins()}
  for(const child of children)if(B.includes(child)&&!child.par){
    child.par=body;
    const orbit=entry.orbits.get(child);
    if(orbit){child.rail=orbit;railStep(child,0)}
  }
  if(nova){
    if(!NV)NV=nova;
    else{body.mesh.scale.setScalar(body.vr);body.mesh.material.uniforms.col.value.copy(nova.initial)}
  }
  select(body);
 }else rm(body);
}
A.rem=()=>{
 const body=sel;
 if(!body)return;
 const index=B.indexOf(body),children=B.filter(b=>b.par===body),ring=body.pgxRing,nova=NV?.s===body&&!NV.x?NV:null;
 if(nova)NV=null;
 else if(NV?.s===body)endNova();
 B.splice(index,1);
 const gravityIndex=GS.indexOf(body);
 if(gravityIndex>=0)GS.splice(gravityIndex,1);
 SR=B.filter(b=>b.star);
 S.remove(body.grp);
 if(body.ln)S.remove(body.ln);
 if(ring){
  const ringIndex=RNG.list.indexOf(ring);
  if(ringIndex>=0)RNG.list.splice(ringIndex,1);
  ring.suspended=true;ring.mesh.visible=ring.rear.visible=false;
 }
 const orbits=new Map();
 for(const child of children){
   if(child.rail)orbits.set(child,child.rail);
   child.par=null;child.rail=null;
 }
 select(null);
 const entry={body,index,ring,children,nova,orbits,timer:setTimeout(()=>finishRemoval(entry,false),5000)};
 pendingRemovals.push(entry);updateDeleteToast();
};
A.undo=()=>finishRemoval(pendingRemovals.at(-1),true);
for(const action of ['def','emp','ran','remnants']){
 const run=A[action];
 A[action]=()=>{for(const entry of [...pendingRemovals])finishRemoval(entry,false);run()};
}

const planetActions=['ringt','moon','moons','smash','heat','cool','kick','noatm','clean'];
const editSliders=['ad','ah','rt','zs'];
let hudState='';
function syncHUD(){
 const b=sel,planet=!!b&&!b.star,surface=vm==='surf',ring=planet&&!!(b.pgxRing||b.rmesh);
 const parent=planet&&par(b),flood=planet&&b.kind!=='cryo'&&b.kind!=='gas'&&b.kind!=='ice',impact=!!b?.pg;
 const unavailableNova=isPulsar(b?.star)||b?.star===ST[10],nova=!!NV;
 const state=[b?.id,b?.name,b?.cloudPreset,b?.ringPreset,b?.pgxRing?.origin,!!b,planet,surface,vm,ring,!!parent,flood,impact,unavailableNova,nova,!!fol,paused,PGK.debug,
  $('pr').hidden,collapsed,thr,brush,toolsPanel.hidden].join();
 if(state===hudState)return;
 hudState=state;
 ui.classList.toggle('surface',surface);
 $('surface-hud').hidden=!surface;
 uiAction('vsurf').hidden=!planet;
 uiAction('vsurf').parentElement.classList.toggle('has-landing',planet);
 $('ring-observer').hidden=!surface||!ring;
 $('info').hidden=!b||collapsed||surface;
 $('info-chip').hidden=!b||!collapsed||surface;
 const pauseButton=$('pb'),pauseLabel=paused?'Пуск':'Пауза';
 osBtn(pauseButton,paused?'pl':'pa','');pressed(pauseButton,paused);
 pauseButton.setAttribute('aria-label',pauseLabel);
 $('tbt').setAttribute('aria-expanded',String(!toolsPanel.hidden));
 for(const key of planetActions)uiAction(key).disabled=!planet;
 for(const key of ['near','far','stop'])uiAction(key).disabled=!parent;
 for(const key of ['m2','m5','hurl','comet','shower'])uiAction(key).disabled=!b;
 for(const key of ['pgxMoon','pgxMars','impactJoin','impactGraze','impactEject','impactStream'])uiAction(key).disabled=!impact;
 for(const id of editSliders){
  const e=$(id);e.disabled=!planet;e.closest('.slider')?.classList.toggle('unavailable',!planet);
  const reset=e.parentElement.querySelector('.range-reset');
  if(reset)reset.disabled=!planet;
 }
 $('rep').disabled=!planet;
 uiAction('swapStar').disabled=!b;
 $('companion-hint').hidden=!planet||!SR.length;
 $('planet-hint').hidden=planet;
 $('planet-hint').firstElementChild.textContent=b?'Для этих действий нужна планета.':'Сначала выберите планету.';
 $('orbit-hint').hidden=!planet||!!parent;
 $('flood-hint').hidden=!planet||flood;
 $('flood-hint').textContent=b?.kind==='cryo'?'Метановые озёра зависят от температуры и атмосферы. Потоп недоступен.':'У гиганта нет твёрдой поверхности для потопа.';
 $('launch-hint').hidden=!!b;
 $('impact-hint').hidden=impact;
 $('replace-hint').hidden=planet;
 uiAction('flood').disabled=!flood;
 uiAction('nova').disabled=unavailableNova||nova;
 $('star-hint').hidden=!b?.star||!(unavailableNova||nova);
 $('star-hint').textContent=unavailableNova?'Компактный остаток уже не взорвётся.':'Сверхновая уже идёт.';
 osBtn(uiAction('ringt'),ring?'ur':'ri',ring?'Убрать кольца':'Добавить кольца');
 pressed(uiAction('ringt'),ring);
 $('cloud-preset').value=b?.cloudPreset||'auto';
 $('cloud-preset').disabled=!planet;
 $('ring-preset').value=b?.ringPreset||'auto';
 $('ring-preset').disabled=!planet||!!(b?.pgxRing&&!b.pgxRing.preset);
 uiAction('ringclose').disabled=!b?.pgxRing;
 uiAction('ringpass').hidden=!b?.pgxRing;
 for(const mode of ['orb','free'])pressed(uiAction('v'+mode),vm===mode);
 pressed($('lk'),!!fol);pressed(uiAction('repl'),!$('pr').hidden);
 pressed(uiAction('thr'),thr);
 osBtn(uiAction('pgMode'),'gr',['Сетка выключена','Суша / вода','Плиты'][PGK.debug]);
 pressed(uiAction('pgMode'),PGK.debug>0);
 Array.from($('pal').children).forEach((button,i)=>pressed(button,i===brush));
 if(b)updateIdentity(b);
}

/* Range gestures leave native vertical scrolling in control until horizontal intent is clear. */
for(const input of document.querySelectorAll('#tools input[type=range],#info input[type=range]')){
 if(input.closest('#brushes'))input.addEventListener('input',()=>input.nextElementSibling.value=input.value);
 const oldLabel=input.closest('label'),name=document.createElement('label');
 name.className='slider-name';name.htmlFor=input.id;
 name.textContent=Array.from(oldLabel.childNodes).filter(node=>node.nodeType===Node.TEXT_NODE).map(node=>node.textContent).join('').trim();
 const slider=document.createElement('div'),gesture=document.createElement('span'),reset=document.createElement('button');
 slider.className='slider';gesture.className='range-gesture';gesture.setAttribute('aria-hidden','true');
 reset.type='button';reset.className='b square range-reset';reset.title='По умолчанию: '+name.textContent;
 reset.setAttribute('aria-label',reset.title);osBtn(reset,'rs','');
 const output=oldLabel.querySelector('output')||document.createElement('output');
 output.htmlFor=input.id;
 const defaultValue=input.value;
 const emit=()=>input.dispatchEvent(new Event('input',{bubbles:true}));
 reset.onclick=()=>{input.value=input.dataset.reset??defaultValue;emit()};
 slider.append(name,input,output,gesture,reset);oldLabel.replaceWith(slider);
 if(!output.textContent)output.textContent=input.value;
 const panel=input.closest('.hud');
 let start=null;
 let min,max;
 gesture.addEventListener('pointerdown',e=>{
  if(input.disabled||!e.isPrimary||e.button!==0)return;
  min=Number(input.min);max=Number(input.max);
  const rect=input.getBoundingClientRect(),track=Math.max(1,rect.width-26);
  const left=rect.left+13,thumb=left+track*(input.valueAsNumber-min)/(max-min);
  start={id:e.pointerId,x:e.clientX,y:e.clientY,left,track,thumb,drag:false,vertical:false};
  gesture.setPointerCapture(e.pointerId);
 });
 gesture.addEventListener('pointermove',e=>{
  if(!start||start.id!==e.pointerId||start.vertical)return;
  const dx=e.clientX-start.x,dy=e.clientY-start.y;
  if(!start.drag){
   if(Math.abs(dy)>7&&Math.abs(dy)>=Math.abs(dx)){start.vertical=true;return}
   if(Math.abs(dx)<8||Math.abs(dx)<=Math.abs(dy)*1.15)return;
   start.drag=true;panel.classList.add('is-adjusting');slider.classList.add('active-slider');
  }
  const x=Math.abs(start.x-start.thumb)<=22?start.thumb+dx:e.clientX;
  const next=min+(max-min)*Math.max(0,Math.min(1,(x-start.left)/start.track));
  const before=input.value;
  input.value=next;
  if(input.value!==before)emit();
 });
 const end=(e,tap)=>{
  if(!start||start.id!==e.pointerId)return;
  if(tap&&!start.drag&&!start.vertical&&Math.hypot(e.clientX-start.x,e.clientY-start.y)<8&&Math.abs(start.thumb-e.clientX)<=22)
   input.focus({preventScroll:true});
  if(start.drag&&tap)input.dispatchEvent(new Event('change',{bubbles:true}));
  start=null;
  panel.classList.remove('is-adjusting');slider.classList.remove('active-slider');
 };
 gesture.addEventListener('pointerup',e=>end(e,true));
 gesture.addEventListener('pointercancel',e=>end(e,false));
 gesture.addEventListener('lostpointercapture',e=>end(e,false));
}

document.addEventListener('click',syncHUD);
Pilot.onKey(e=>{
 if(e.key==='Escape'&&!e.defaultPrevented){
  if(!$('mp').hidden)A.closeMap();
  else if(vm==='surf')A.exitSurface();
  syncHUD();
 }
 if(/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)||e.ctrlKey||e.metaKey)return;
 if(e.code==='BracketLeft'||e.code==='BracketRight'){
  const direction=e.code==='BracketLeft'?-1:1;
  setTimeRate(speed*.033*1.05**direction);
 }
});
new MutationObserver(syncHUD).observe(toolsPanel,{attributes:true,attributeFilter:['hidden']});
setInterval(syncHUD,150);
syncHUD();

/* Only fade an edge when more content can be scrolled into view. */
const scrollers=Array.from(document.querySelectorAll('.sc'));
let fadeFrame=0;
function refreshFades(){
 if(fadeFrame)return;
 fadeFrame=requestAnimationFrame(()=>{
  fadeFrame=0;
  for(const e of scrollers){
   e.style.setProperty('--t',e.scrollTop>1?'16px':'0px');
   e.style.setProperty('--b',e.scrollHeight-e.clientHeight-e.scrollTop>1?'16px':'0px');
   e.style.setProperty('--l',e.scrollLeft>1?'16px':'0px');
   e.style.setProperty('--r',e.scrollWidth-e.clientWidth-e.scrollLeft>1?'16px':'0px');
   if(e===toolScroll){
    toolsPanel.style.setProperty('--tool-fade-top',e.style.getPropertyValue('--t'));
    toolsPanel.style.setProperty('--tool-fade-bottom',e.style.getPropertyValue('--b'));
   }
  }
 });
}
for(const e of scrollers){
 e.addEventListener('scroll',refreshFades,{passive:true});
 new ResizeObserver(refreshFades).observe(e);
 new MutationObserver(refreshFades).observe(e,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','open']});
}
$('pr').addEventListener('wheel',e=>{
 if(!e.deltaX&&$('pr').scrollWidth>$('pr').clientWidth){$('pr').scrollLeft+=e.deltaY;e.preventDefault()}
},{passive:false});
addEventListener('resize',refreshFades);
document.addEventListener('transitionend',refreshFades);
refreshFades();

// Обновляем заливку ползунков после смены выбранного тела.
const editorSelect=select;
select=b=>{editorSelect(b);if(b)for(const e of document.querySelectorAll('.slider input'))syncRange(e)};
const originalTools=A.tools;
A.tools=()=>{originalTools();if(!toolsPanel.hidden)toolTab(false)};
for(const [id,title] of [['def','Солнечная система'],['emp','Пустая система'],['ran','Случайная система'],['remnants','Остатки сверхновых']]){
 const run=A[id];A[id]=()=>{cancelFlight();run();$('mbt').querySelector('span').textContent=title};
}
function syncRange(el){el.style.setProperty('--progress',100*(el.valueAsNumber-Number(el.min))/(Number(el.max)-Number(el.min))+'%')}
for(const el of document.querySelectorAll('.slider input')){
 syncRange(el);el.addEventListener('input',()=>syncRange(el));
}
for(const button of document.querySelectorAll('button[aria-label]'))if(!button.title)button.title=button.getAttribute('aria-label');
new MutationObserver(records=>{for(const r of records)r.target.title=r.target.getAttribute('aria-label')})
 .observe(ui,{subtree:true,attributes:true,attributeFilter:['aria-label']});
// Анимируем изменения состояния, не перезапуская движение при обновлении чисел.
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');
function enterUI(el,delay=0,x=0,y=5){
 if(reduceMotion.matches||!el||!el.getClientRects().length)return;
 el.animate([{opacity:0,translate:x+'px '+y+'px'},{opacity:1,translate:'0 0'}],
  {duration:185,delay,fill:'backwards',easing:'cubic-bezier(.2,.72,.24,1)'});
}
function enterGroup(parent){
 let index=0;
 for(const el of parent.children){
  if(el.hidden)continue;
  enterUI(el,Math.min(index++,6)*15);
 }
}
for(const id of ['sr','utilities','tb','actions'])enterUI($(id),0,0,id==='tb'||id==='actions'?8:-8);
document.addEventListener('toggle',e=>{
 if(e.target.tagName==='DETAILS'&&e.target.open)enterUI(e.target.lastElementChild);
},true);
const motionObserver=new MutationObserver(records=>{
 if(reduceMotion.matches)return;
 for(const change of records){
  const el=change.target;
  if(change.attributeName==='hidden'){
   if(el.hidden)continue;
   if(el===secondary.parentElement)enterGroup(secondary);
   else if(el.id==='mp')for(const id of ['map-bar','map-zoom','scale'])enterUI($(id));
   else if(el.matches('#info,#tools,#settings,#menu,#layers,#finder'))enterGroup(el);
   else if(el.matches('#planet-tools,#create-tools,.create-segment,#climate-controls,#pr,#ss,.hint,.notice'))enterUI(el);
  }else if(change.attributeName==='class'){
   if(el===drawer&&el.classList.contains('open'))enterGroup(primary);
   if(el.id==='map-info'&&!el.classList.contains('compact'))enterUI($('map-data'));
  }else if(change.attributeName==='aria-pressed'&&change.oldValue!==el.getAttribute('aria-pressed')){
   enterUI(el.querySelector('.i'),0,0,2);
  }
 }
});
motionObserver.observe(ui,{subtree:true,attributes:true,attributeOldValue:true,attributeFilter:['hidden','aria-pressed']});
for(const el of [drawer,$('map-info')])motionObserver.observe(el,{attributes:true,attributeFilter:['class','hidden'],subtree:true});

// Первый кадр в освещённом полушарии. Генератор и начальная скорость времени прежние.
solar();
function focusStart(b){
 select(b);collapsed=true;syncHUD();cam.t.copy(sel.pos);cam.f=sel;
 cam.th=brightAngle(sel);cam.ph=approachPitch(sel,cam.th);cam.dg=cam.d=distanceFor(sel);setCam();
}
const pickName=pick(PL)[0];
focusStart(B.find(b=>b.name===pickName));
aimGalaxy();
// Prepare the initial game state before the first frame.
thermo(0,0);

// The shell keeps this camera intact while the simulation is paused.
const opening=window.cetiShell;
audit();
opening.connect({
 warm(){frm()},
 resume(delay){
  if(flight)flight.start+=delay;
  clk.getDelta();
  frame();
 },
 pause(){
  cancelAnimationFrame(frameRequest);
  toggleDrawer(false);
  Pilot.reset();
 }
});
