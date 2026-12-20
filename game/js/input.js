// Физические клавиши не зависят от раскладки. Менять привязки здесь.
const KM={KeyW:'w',ArrowUp:'w',KeyS:'s',ArrowDown:'s',KeyA:'a',ArrowLeft:'a',KeyD:'d',ArrowRight:'d',
 ShiftLeft:'sh',ShiftRight:'sh',Space:'up',KeyC:'down',ControlLeft:'down',ControlRight:'down',KeyQ:'left',KeyE:'right',KeyH:'hint',KeyP:'photo'};
const KY=Object.create(null);
const Pilot=(()=>{
 const held=new Set(),handlers=[],velocity=V3(),input=V3(),origin=V3(),forward=V3(),anchor=V3();
 const hint=document.createElement('div');
 hint.id='pilot-hint';document.body.append(hint);
 const touch=navigator.maxTouchPoints>0&&!matchMedia('(pointer:fine)').matches;
 let show=true,jump=false,roll=0,rate=1,manual=false,host=null;
 function reset(){
   held.clear();jump=false;velocity.setScalar(0);
   for(const k in KY)KY[k]=0;
   P.clear();ts=null;
   if(typeof MatterBrush!=='undefined')MatterBrush.end();
 }
 function refocus(){manual=false;host=null;roll=0;velocity.setScalar(0)}
 const editing=e=>e.target?.closest?.('input,textarea,select,[contenteditable=true],dialog[open],#drawer');
 function keys(e){
   if(e.type==='keyup'){
     held.delete(e.code);
     const k=KM[e.code];if(k)KY[k]=+Array.from(held).some(code=>KM[code]===k);
     return;
   }
   if(e.defaultPrevented||document.body.classList.contains('opening')||e.isComposing)return;
   if(e.key==='Escape'){
     if(e.repeat||document.querySelector('dialog[open]'))return;
     for(const fn of handlers){fn(e);if(e.defaultPrevented)break}
     return;
   }
   if(editing(e)||e.metaKey||e.altKey||e.ctrlKey&&!['ControlLeft','ControlRight'].includes(e.code))return;
   const k=KM[e.code];
   if(!k){for(const fn of handlers)fn(e);return}
   if(e.target?.matches?.('[data-a=browse]')&&e.code==='ArrowDown'){for(const fn of handlers)fn(e);return}
   if(!$('mp').hidden||e.target?.closest?.('button')&&e.code==='Space'&&e.target.matches(':focus-visible'))return;
   if(!e.code.startsWith('Control'))e.preventDefault();
   if(e.repeat||held.has(e.code))return;
   if(k==='hint'){show=!show;hint.hidden=!show;return}
   if(k==='photo'){$('render-mode').value=exposureMode.value?'hdr':'photo';$('render-mode').dispatchEvent(new Event('change'));return}
   cancelFlight();held.add(e.code);KY[k]=1;
   if(k==='up'&&vm==='surf')jump=true;
 }
 addEventListener('keydown',keys);
 addEventListener('keyup',keys);
 addEventListener('blur',reset);
 document.addEventListener('visibilitychange',reset);
 document.addEventListener('focusin',e=>{if(editing(e))reset()});
 cv.addEventListener('pointerdown',()=>document.activeElement?.blur(),true);
 function wheel(e){
   if(touch||ringFocus||vm==='orb'||e.shiftKey)return false;
   rate=pgClamp(rate*Math.exp(-Math.sign(e.deltaY)*.27),.015,36);
   return true;
 }
 function tick(dt){
   hint.hidden=touch||!show||!$('mp').hidden||!!exposureMode.value||brush>=0;
   const text=vm==='surf'?'WASD · шаг   Shift · бег   Пробел · прыжок   Esc · взлёт   H · скрыть':
     'WASD · полёт   Пробел / C · высота   Q / E · крен   Мышь с зажатием · обзор   Колесо ×'+rate.toFixed(2).replace('.',',')+'   Shift + колесо · зум   H · скрыть';
   if(hint.textContent!==text)hint.textContent=text;
   if(vm==='surf'||ringFocus||flight||!$('mp').hidden){refocus();return}
   input.set((KY.d|0)-(KY.a|0),(KY.up|0)-(KY.down|0),(KY.s|0)-(KY.w|0));
   const bank=(KY.left|0)-(KY.right|0);
   if(!manual&&!input.lengthSq()&&!bank)return;
   if(!manual||host!==fol){
     manual=true;host=fol;vm='free';cam.dg=cam.d;
     if(host){if(cam.f===host)cam.t.copy(host.pos).add(cam.o);anchor.copy(host.pos)}
   }
   if(host){origin.subVectors(host.pos,anchor);cam.t.add(origin);anchor.copy(host.pos)}
   roll=(roll+dt*bank*1.45)%pgTau;
   C.up.set(0,1,0);setCam();C.rotateZ(roll);
   let range=cam.d;
   for(const b of B)range=Math.min(range,Math.max(b.vr*.08,C.position.distanceTo(b.pos)-b.vr));
   input.normalize().applyQuaternion(C.quaternion).multiplyScalar(rate*range*.72);
   velocity.lerp(input,1-Math.exp(-11*dt)).clampLength(0,range*3);
   cam.t.addScaledVector(velocity,dt);C.position.addScaledVector(velocity,dt);
   C.near=Math.max(1e-12,.002*range);
 }
 function look(dx,dy){
   if(touch||ringFocus||vm!=='free')return false;
   if(!manual){host=fol;if(host)anchor.copy(host.pos);manual=true;cam.dg=cam.d}
   cam.th+=(dx*Math.cos(roll)+dy*Math.sin(roll))*.004;
   cam.ph=pgClamp(cam.ph-(dy*Math.cos(roll)-dx*Math.sin(roll))*.004,.001,Math.PI-.001);
   forward.setFromSphericalCoords(cam.d,cam.ph,Math.PI/2-cam.th);
   cam.t.copy(C.position).sub(forward);return true;
 }
 return {touch,reset,refocus,look,wheel,tick,get manual(){return manual},
   onKey(fn){handlers.push(fn)},jump(){const j=jump;jump=false;return j}};
})();
