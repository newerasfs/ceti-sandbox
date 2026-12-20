(()=>{const $=i=>document.getElementById(i),B=document.body,P=['tools','settings','menu'],L={tools:'tbt',settings:'stb',menu:'mbt'};
osDeco();let S={};try{S=JSON.parse(localStorage.getItem('os3d')||'{}')}catch(e){}
const put=()=>{try{localStorage.setItem('os3d',JSON.stringify(S))}catch(e){}},tr=$('tr'),bl=$('fxb');
const density=$('field-density'),hypotheses=$('field-hypotheses');
if([...density.options].some(o=>o.value===S.density))density.value=S.density;
hypotheses.checked=S.hypotheses!==false;
density.onchange=()=>{S.density=density.value;put()};
hypotheses.onchange=()=>{S.hypotheses=hypotheses.checked;put()};
const tierSelect=$('render-tier'),aa=$('render-aa'),ms=$('render-msaa');
for(const el of [aa,ms])if([...el.options].some(o=>o.value===S[el.id]))el.value=S[el.id];
ms.disabled=!frameAA.samples.length;
for(const opt of ms.options)if(+opt.value)opt.disabled=!frameAA.samples.includes(+opt.value);
if(ms.selectedOptions[0]?.disabled)ms.value='auto';
aa.disabled=!CP;
aa.onchange=ms.onchange=()=>{S[aa.id]=aa.value;S[ms.id]=ms.value;put();frameAA.reset()};
tierSelect.value=Object.prototype.hasOwnProperty.call(renderTiers,S.tier)?S.tier:'auto';
function applyRenderTier(){
 renderTier=renderTiers[tierSelect.value]||renderTiers[automaticTier()];
 imageFilters.refresh();frameAA.reset();
 R.setPixelRatio(Math.min(devicePixelRatio,renderTier.dpr));rs();
}
if(renderTier!==renderTiers[tierSelect.value])applyRenderTier();
tierSelect.onchange=()=>{applyRenderTier();S.tier=tierSelect.value;put()};
const cameraMode=$('render-mode'),evSlider=$('photo-ev'),evLabel=$('photo-value');
const evFormat=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:1,signDisplay:'exceptZero'});
cameraMode.value='hdr';
if(Number.isFinite(S.photoEV))evSlider.value=S.photoEV;
function syncExposure(){
 exposureMode.value=+(cameraMode.value==='photo');
 $('photo-controls').hidden=!exposureMode.value;
 photoEV.value=evSlider.valueAsNumber;Photo.toggle(!!exposureMode.value);
 const label=evFormat.format(photoEV.value)+' EV';
 evLabel.textContent=label;
 evSlider.setAttribute('aria-valuetext',label);
 evSlider.style.setProperty('--progress',((photoEV.value+6)/12*100)+'%');
}
function saveExposure(){
 syncExposure();S.cameraMode=cameraMode.value;S.photoEV=photoEV.value;put();
}
cameraMode.addEventListener('change',saveExposure);
evSlider.addEventListener('input',saveExposure);
syncExposure();
if(S.tr===false){tr.checked=false;tr.dispatchEvent(new Event('change'))}
if(S.bl===false){bl.checked=false;B.classList.add('flat')}
tr.addEventListener('change',()=>{S.tr=tr.checked;put()});
bl.addEventListener('change',()=>{B.classList.toggle('flat',!bl.checked);S.bl=bl.checked;put()});
A.hide=()=>{const o=B.classList.toggle('nohud');osBtn($('hdt'),o?'ey':'eo','');$('hdt').setAttribute('aria-label',o?'Показать интерфейс':'Скрыть интерфейс')};A.settings=()=>{$('settings').hidden=!$('settings').hidden};
P.forEach(id=>new MutationObserver(()=>{const o=!$(id).hidden;$(L[id]).classList.toggle('on',o);B.classList.toggle('o-'+id,o);if(o)P.forEach(k=>{if(k!=id)$(k).hidden=true})}).observe($(id),{attributes:true,attributeFilter:['hidden']}));
document.addEventListener('pointerdown',e=>['menu','settings'].forEach(id=>{const p=$(id);if(!p.hidden&&!p.contains(e.target)&&!e.target.closest('#'+L[id]))p.hidden=true}),true);
Pilot.onKey(e=>{if(e.key=='Escape')P.forEach(id=>$(id).hidden=true)});
})();
