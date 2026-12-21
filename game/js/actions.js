/* js/ui-actions.js - Action table A (data-a buttons), click delegation, time controls, say(); fills #st select
 * Defines: A, setTimeRate, say
 * Needs:   systems.js (solar, rand), state.js
 * (classic script: top-level const/let/function are shared globals across all js/*.js)
 */
ST.forEach((s,i)=>$('st').add(new Option(ru(s[0]),i)));
$('st').add(new Option(compactPreset(true).name,'stable'));
$('st').value=2;
// UI actions
const A={menu:()=>$('menu').hidden=!$('menu').hidden,tools:()=>$('tools').hidden=!$('tools').hidden,def:solar,remnants:restoreNebulae,emp:()=>{clear();view(6)},ran:rand,
thr:t=>{thr=!thr;t.classList.toggle('on',thr)},
lock:()=>{fol=fol?null:sel;osBtn($('lk'),fol?'ul':'lk',fol?'Открепить':'Закрепить')},cl:()=>select(null),
rogue:()=>{const s=mainStar()||{pos:ZERO},d=V3(rnd(-1,1),rnd(-.3,.3),rnd(-1,1)).normalize(),b=mk(rndP(pick(['rock','gas','ocean'])));b.pos.copy(s.pos).addScaledVector(d,s.star?Math.max(25*AU_SCENE,4*habitableDistance(s),safePeri(s,b)):25*AU_SCENE);b.vel.copy(s.pos).add(V3(rnd(-1,1),rnd(-1,1),rnd(-1,1)).multiplyScalar(4*AU_SCENE)).sub(b.pos).normalize().multiplyScalar(5*AU_SCENE);select(add(b))},
rnd:()=>{
 const s=SR[0],hz=s?habitableDistance(s):AU_SCENE;
 const taken=s&&B.some(b=>b.par===s&&Math.abs((elems(b,s)?.a||0)/hz-1)<.47);
 const o=rndP(s&&evolved(s)?pick(['ice','gas','cryo']):taken?pick(['airless','gas','ice','cryo']):undefined);
 if(isPulsar(s?.star)){
   if(!taken&&Math.random()<WORLD_GEN.pulsarWet){
     o.rE=rnd(...WORLD_GEN.wetRadius);o.mE=o.rE**3;
     worldProfile(o,'azure');pulseClimate(o,rnd);
     return make(o,hz,rnd(...WORLD_GEN.quiet),rnd(0,WORLD_GEN.inclination));
   }
   if(o.water>0){o.kind='rock';o.water=0;o.atm=rnd(...WORLD_GEN.dustAir);o.deriveAir=false}
 }
 else if(s&&!evolved(s)&&!isPulsar(s.star)&&Math.random()<WORLD_GEN.manualVariant)worldProfile(Object.assign(o,rndP('rock')),taken?pick(['ammonia','mixed']):pick(Object.keys(WORLD_TYPES)));
 make(o,hz*rnd(.62,3),rnd(.005,.08),rnd(0,5))
},
spawn:()=>{const k=$('kd').value,rE=+$('rs').value;make({name:'Custom-'+(++cn),kind:k,titanProfile:k==='cryo'&&$('titan-profile').value!==''?+$('titan-profile').value:null,rE,mE:k=='gas'?rE*rE*2.5:k=='ice'?.9*rE*rE:k=='ocean'?.9*rE**3:rE**3.7,water:k=='ocean'?1:k=='rock'?+$('wt').value/100:0,atm:k=='airless'?0:k=='cryo'?1.5:1},AU_SCENE*+$('ds').value,+$('ec').value,+$('ic').value)},
addstar:()=>addCompanion(newStarModel()),
swapStar:()=>{const s=newStarModel();replaceBody(sel,Array.isArray(s)?{name:s[0],star:s}:s)}};
document.addEventListener('click',e=>{const t=e.target.closest('[data-a]');if(!t)return;const f=A[t.dataset.a];if(f)f(t);if(t.closest('#menu'))$('menu').hidden=true});
$('fr').oninput=e=>FR=+e.target.value;$('tr').onchange=e=>trOn=e.target.checked;
const timeRange=$('time-rate'),timeValue=$('time-value');
const secondsPerYear=31557600, maxTimeRate=1e6;
const timeRangeLog=Math.log(maxTimeRate*secondsPerYear);
const rateNumber=new Intl.NumberFormat('ru-RU',{maximumSignificantDigits:4});
const timeUnits=[[1e6*secondsPerYear,'млн лет'],[1e3*secondsPerYear,'тыс. лет'],
 [secondsPerYear,'г.'],[secondsPerYear/12,'мес.'],[86400,'дн.'],[3600,'ч'],[60,'мин'],[1,'с']];
function formatTimeRate(rate){
 const seconds=Math.max(1,rate*secondsPerYear);
 const [unit,label]=timeUnits.find(([unit])=>seconds>=unit);
 return rateNumber.format(seconds/unit)+' '+label+'/с';
}
function setTimeRate(rate){
 rate=pgClamp(rate,1/secondsPerYear,maxTimeRate);
 speed=rate/.033;
 timeRange.value=Math.log(rate*secondsPerYear)/timeRangeLog;
 timeRange.style.setProperty('--time-fill',Number(timeRange.value)*100+'%');
 const label=formatTimeRate(rate);
 timeValue.value=label;
 timeRange.setAttribute('aria-valuetext',label);
}
timeRange.addEventListener('input',()=>{
 setTimeRate(Math.exp(Number(timeRange.value)*timeRangeLog)/secondsPerYear);
});
setTimeRate(7/365.25);
for(const i of document.querySelectorAll('#tools input[type=range]:not(#new-radius)')){const o=document.createElement('output');o.className='val';i.after(o);const u=()=>o.textContent=i.value;i.addEventListener('input',u);u()}
function say(m){const t=$('ts');t.textContent=m;t.hidden=false;clearTimeout(say.t);say.t=setTimeout(()=>t.hidden=true,2600)}

function blackHoleSelected(){return ['10','stable'].includes($('st').value)}
function newStarModel(){
 const radius=$('new-radius').valueAsNumber;
 return blackHoleSelected()?compactPreset($('st').value==='stable',10**radius):starModel(+$('st').value,radius);
}
function showNewSize(){
 const input=$('new-radius'),s=newStarModel();
 if(!s.star)return updateRadiusOutput(input,s);
 const text=fmt(s.m)+' M☉';
 $('new-radius-out').textContent=text;input.setAttribute('aria-valuetext',text);
}
function resetNewRadius(){
 const input=$('new-radius'),slider=input.closest('.slider'),bh=blackHoleSelected();
 if(slider){
   slider.querySelector('label').textContent=bh?'Масса':'Радиус звезды';
   const reset=slider.querySelector('button');
   reset.title=bh?'Исходная масса':'Исходный радиус';reset.setAttribute('aria-label',reset.title);
 }
 if(bh){
   input.min=bhRamp.lo;input.max=bhRamp.hi;input.step=.01;
   input.value=input.dataset.reset=Math.log10($('st').value==='stable'?STABLE.mass:ST[10][1]);
   $('new-range').textContent=$('st').value==='stable'?'Слабое излучение диска · близкие орбиты':'Горячий аккреционный диск';
 }else setRadiusControl(input,ST[+$('st').value]);
 showNewSize();
 if(slider)syncRange(input);
}
$('st').addEventListener('change',resetNewRadius);
$('new-radius').oninput=showNewSize;
resetNewRadius();

// Elapsed Julian years, with a conventional UTC epoch (the catalogue is not an ephemeris).
const simOutput=document.createElement('output'),simDate=new Date(0);
simOutput.id='sim-date';simOutput.setAttribute('aria-live','off');$('tb').appendChild(simOutput);
function simCalendar(years){
 const days=years*365.25,eras=Math.floor(days/146097);
 simDate.setTime(946684800000+Math.round((days-eras*146097)*86400000));
 const iso=simDate.toISOString();
 return iso.slice(8,10)+'.'+iso.slice(5,7)+'.'+(simDate.getUTCFullYear()+400*eras)+' '+iso.slice(11,19);
}
function simulationHUD(){
 const c=simClock;
 if(c.dt===0&&c.shown===c.years&&c.wasLimited===c.limited)return;
 c.shown=c.years;c.wasLimited=c.limited;
 let text=simCalendar(c.years);
 if(c.limited)text+=' · Заданная ×'+rateNumber.format(c.target*secondsPerYear)+
   ' / Фактическая ×'+rateNumber.format(c.actual*secondsPerYear);
 if(simOutput.value!==text)simOutput.value=text;
}
