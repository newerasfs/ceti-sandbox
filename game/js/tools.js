/* js/tools.js - Element brushes, planet tools, replacement presets, editor action handlers (extend A)
 * Defines: EL, paint, mv2, rep, openRep, need (+ Object.assign(A, ...) tool actions)
 * Needs:   ui-actions.js (A), data.js (PRE), debris.js, collisions.js
 * (classic script: top-level const/let/function are shared globals across all js/*.js)
 */
function mv2(f){const s=sel,p=s&&!s.star?par(s):null;if(!p)return say('Выберите планету или спутник');s.rail=null;const r=s.pos.clone().sub(p.pos);s.pos.copy(p.pos).addScaledVector(r,f);s.vel.sub(p.vel).multiplyScalar(1/Math.sqrt(f)).add(p.vel)}
/*P:1I*/ function toolHot(b,d){const h=b.hot||0;b.hot=0;const base=tgt(b);b.hot=h;if(!isFinite(base)){return}b.hot=Math.max(3-base,Math.min(TMAX,h+d));/*P:5D*/if(b.pg)pgGlobal(b,b.hot-h)}// tools feed the INPUT offset hot only (clamped); T/Ti/sv relax gradually in thermo, never snapped here
Object.assign(A,{vfree:()=>setView('free'),vorb:()=>sel?setView('orb'):say('Сначала выберите тело'),
/*P:1I*/ heat:()=>{if(sel&&!sel.star){toolHot(sel,900);say('Нагрев +900 К')}else say('Сначала выберите планету')},cool:()=>{if(sel&&!sel.star){toolHot(sel,-350);say('Охлаждение −350 К')}else say('Сначала выберите планету')},
shower:()=>{if(sel)pgxRain(sel,false);else say('Выберите цель')},
ring:()=>{if(!sel||sel.star)return say('Выберите планету');mkRing(sel,MOB?2500:5000)},
moon:()=>{const b=sel;if(!b||b.star)return say('Сначала выберите планету');const p=mainStar(),hill=p?b.pos.distanceTo(p.pos)*Math.cbrt(b.m/(3*p.m)):1,am=Math.min(b.vr*rnd(2.2,3.5),hill*.45);if(am<b.vr*1.7)return say('Сфера Хилла слишком мала для устойчивой орбиты спутника.');const mo=rndP(pick(['rock','airless']));mo.rE=rnd(.1,.4);mo.mE=mo.rE**3.7;const q=mk(mo);orb(q,b,am,.02,rnd(0,15));add(q)},
smash:()=>{const s=sel;if(!s||s.star)return say('Сначала выберите планету');shatter(s,s.pos,s.vel,rnd(.8,2))},near:()=>mv2(.8),far:()=>mv2(1.25),
nova:()=>startNova(sel),
clean:()=>{MatterBrush.clear(true);if(sel)mapGlobeCache.delete(sel);if(sel&&sel.pg){sel.pg.tag.fill(0);sel.pg.marked=false;pgAll(sel.pg)}if(sel&&sel.u)for(const v of sel.u.sp.value)v.w=0}});
// Transfer a family before rm() detaches its children and disposes resources.
// A physical collapse conserves instantaneous velocity and can unbind orbits.
function replaceBody(old,spec,collapse=false){
 const index=B.indexOf(old);
 if(index<0||!spec)return null;
 const b=mk(spec),focus=sel===old,follow=fol===old,preview=mapPreview===old;
 b.pos.copy(old.pos);b.vel.copy(old.vel);
 if(flight?.b===old)cancelFlight();
 if(vm==='surf'&&focus)exitSurf();
 if(!collapse&&(NV?.s===old||NV?.nb===old))endNova();
 if(b.star&&!collapse)adjustStellarOrbits(old,b,old);
 else{
   if(!b.star&&old.par){b.par=old.par;b.assignedOrbit=true}
   for(const child of B)if(child.par===old){
     child.rail=null;child.par=b;child.assignedOrbit=true;
     if(!collapse){
       const ratio=Math.sqrt((b.m+child.m)/(old.m+child.m));
       child.vel.sub(old.vel).multiplyScalar(ratio).add(b.vel);
     }
   }
 }
 mapGlobeCache.delete(old);
 if(cam.f===old)cam.f=null;
 rm(old);add(b);
 B.splice(B.indexOf(b),1);B.splice(index,0,b);
 SR=B.filter(x=>x.star);
 for(const body of B)if(!body.star)buildShadows(body);
 if(!collapse&&b.star)zeroP(true);
 particleVersion++;nextAudit=0;
 if(focus){
   const distance=cam.dg;
   select(b);
   if(collapse)cam.dg=distance;
   if(!follow)fol=null;
 }else if(follow)fol=b;
 if(preview){audit();chooseMap(b)}
 $('pr').hidden=true;
 return b;
}
function rep(o,st){
 if(!sel)return;
 if(o.star)return replaceBody(sel,o);
 return replaceBody(sel,st?{name:o[0],star:o}:{name:o[0],kind:o[1],rE:o[2],mE:o[3],water:o[4],atm:o[5],hot:o[6]||0,tilt:sel.tilt||0});
}
function openRep(){
 const p=$('pr');
 if(!sel)return;
 if(!p.hidden){p.hidden=true;return}
 p.replaceChildren();
 const choices=[false,true].map(stable=>[compactPreset(stable).name,()=>replaceBody(sel,compactPreset(stable))]);
 if(sel.star)for(const star of ST.slice(0,stellarModels.length))choices.push([ru(star[0]),()=>rep(star,1)]);
 else for(const q of PRE)choices.push([ru(q[0]),()=>q[1]==='star'?rep(ST[6],1):rep(q)]);
 for(const [name,run] of choices){
   const button=document.createElement('button');
   button.className='b';button.textContent=name;button.onclick=run;p.append(button);
 }
 p.hidden=false;p.scrollLeft=0;
}
A.repl=openRep;
const need=()=>{const b=sel;if(!b||b.star){say('Выберите планету');return null}return b};
Object.assign(A,{moons:()=>{for(let i=0;i<3;i++)A.moon()},kick:()=>{const b=need();if(b)b.rail=null;if(b)b.vel.add(V3(rnd(-1,1),rnd(-.3,.3),rnd(-1,1)).multiplyScalar(2))},
stop:()=>{const b=need(),p=b&&par(b);if(p){b.rail=null;b.vel.copy(p.vel);say('Падение на звезду')}},m2:()=>editMass(2),m5:()=>editMass(.5),
noatm:()=>{const b=need();if(b){b.atm=0;b.a0=null;if(b.kind!=='cryo')b.kind='airless';sv('ad',1)}},flood:()=>{const b=need();if(!b||b.kind==='cryo'||b.kind=='gas'||b.kind=='ice')return;b.water=Math.min(1,(b.water>0?b.water:0)+.35);if(b.kind=='airless')b.kind='rock';if(b.atm<.3)b.atm=1;if(b.pg)pgSolveSea(b)},
comet:()=>{if(!sel)return say('Выберите цель');pgxRain(sel,true);say('Комета летит к цели')}});
