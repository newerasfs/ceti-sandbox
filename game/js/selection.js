/* js/ui-selection.js - Selection and info panel; star-size and black-hole sliders (builds #szp/#bhp inside #ss)
 * Defines: select (patched with updSS), info, setRadiusControl, updSS
 * Needs:   data.js (BH_THERMAL), index.html DOM
 * (classic script: top-level const/let/function are shared globals across all js/*.js)
 */
/* Display names only. Simulation keys and generated body identities remain stable. */
const RU={Tethys:'Тефия',Dione:'Диона',Iapetus:'Япет',Miranda:'Миранда',Ariel:'Ариэль',Umbriel:'Умбриэль',Vesta:'Веста',Pluto:'Плутон',Charon:'Харон',Ceres:'Церера',Enceladus:'Энцелад',
 'Sun':'Солнце','Mercury':'Меркурий','Venus':'Венера','Earth':'Земля','Mars':'Марс',
 'Jupiter':'Юпитер','Saturn':'Сатурн','Uranus':'Уран','Neptune':'Нептун',
 'Moon':'Луна','Phobos':'Фобос','Deimos':'Деймос','Io':'Ио','Europa':'Европа','Ganymede':'Ганимед','Callisto':'Каллисто','Rhea':'Рея',
 'Titan':'Титан','Titania':'Титания','Oberon':'Оберон','Triton':'Тритон',
 'Aster':'Астер','Nyx':'Никс','Kora':'Кора','Vela':'Вела','Thule':'Туле',
 'Orin':'Орин','Zeph':'Зеф','Lyra':'Лира','Tamsin':'Тамсин','Custom':'Планета',
 'M-type Red Dwarf':'Красный карлик (M)','K-type Orange Dwarf':'Оранжевый карлик (K)',
 'G-type Yellow Dwarf':'Жёлтый карлик (G)','A/F-type Blue-White Star':'Бело-голубая звезда (A/F)',
 'B-type Blue Star':'Голубая звезда (B)','Red Giant':'Красный гигант','White Dwarf':'Белый карлик',
 'Neutron Star / Pulsar':'Нейтронная звезда / пульсар','Red Supergiant':'Красный сверхгигант',
 'Blue Supergiant':'Голубой сверхгигант','Wolf-Rayet':'Звезда Вольфа — Райе','Black Hole':'Чёрная дыра',
 'Gas Giant':'Газовый гигант','Oceanic Giant':'Океанический гигант','Ice Giant':'Ледяной гигант',
 'Super-Earth':'Суперземля','Island World':'Островной мир','Lacustrine World':'Озёрный мир',
 'Marine World':'Морской мир','Oceanic World':'Океанический мир','Superoceanic World':'Сверхокеанический мир',
 'Venusian World':'Венероподобный мир','Martian World':'Марсоподобный мир',
 'Titan-like World':'Титаноподобный мир','Glacial World':'Ледниковый мир','Hothouse World':'Жаркий мир',
 'Frozen World':'Замёрзший мир','Lava World':'Лавовый мир','Desert World':'Пустынный мир',
 'Airless World':'Безатмосферный мир',
 'Earth-like':'Землеподобная','Ocean world':'Мир-океан','Gas giant':'Газовый гигант',
 'Ice giant':'Ледяной гигант','Ocean giant':'Океанический гигант','Lava world':'Лавовый мир',
 'Ice world':'Ледяной мир','Desert (Mars)':'Пустыня (Марс)','Venus-like':'Венероподобная',
 'Titan-like':'Титаноподобная','Airless rock':'Безатмосферная','Super-Jupiter':'Суперюпитер',
 'Mega-Earth':'Мегаземля','Pulsar':'Пульсар'
};
const ru=s=>RU[s]||s;
function bodyName(b){
 return ru(b.name).replace(/^(Custom|Aster|Nyx|Kora|Vela|Thule|Orin|Zeph|Lyra|Tamsin|BH|K)(?=-\d)/,s=>s==='BH'?'ЧД':s==='K'?'К':ru(s));
}

function select(b){Pilot.refocus();if(vm==='surf'&&sel!==b)exitSurf();ringFocus=null;sel=b;$('info').hidden=!b;if(!b){vm='free';C.fov=50;fol=null;$('pr').hidden=true}if(b){if(!b.star)syncEd(b);$('pp').hidden=!!b.star;$('ss').hidden=!b.star;$('pr').hidden=true;fol=b;cam.dg=Math.max(b.vr*(b.dk?Math.max(14,11*innerHeight/innerWidth):b.spin?Math.max(155,99*innerHeight/innerWidth):b.pgxRing?Math.max(9,6.35*innerHeight/innerWidth):b.star?5:8),.0003);osBtn($('lk'),'ul','Открепить');info();}}
function updateIdentity(b){
 const name=bodyName(b),primary=b.rail?.host;
 const type=primary?.name==='Saturn'?'Спутник Сатурна':primary?.name==='Jupiter'?'Спутник Юпитера':bodyType(b);
 for(const id of ['identity','info-chip']){
  const element=$(id);
  element.querySelector('.nm').textContent=name;
  element.querySelector('.cl').textContent=type;
 }
 $('info-chip').setAttribute('aria-label','Развернуть карточку: '+name+', '+type);
}
function info(){const b=sel;if(!b)return;updateIdentity(b);const row=(k,v)=>`<div class="kv"><span>${k}</span><span>${v}</span></div>`;
let h='';
if(b.systemSeed!=null)h+=row('Код системы',String(b.systemSeed).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c])));
if(b.star){const s=b.star,q=habitableDistance(b)/AU_SCENE;h+=row('Масса',b.m.toFixed(2)+' M☉')+(b.dk?row('Радиус Шварцшильда',fmt(b.m*BH_OPTICS.rsKmPerSolarMass)+' км'):row('Радиус',radiusText(s)))+row(isPulsar(s)?'Тепловая светимость':'Светимость',(+b.L.toPrecision(4)).toLocaleString('ru-RU',{maximumSignificantDigits:4})+' L☉')+(b.dk?row('Температура диска',Math.round(b.diskK).toLocaleString('ru-RU')+' К'):row('Температура поверхности',s[5]+' К'))+row(isPulsar(s)?'Зона умеренного нагрева':'Обитаемая зона',fmt(q*ORBIT.hzInner)+'–'+fmt(q*ORBIT.hzOuter)+' а. е.')}
else{const mE=b.m/3e-6,c=b.cls||cls(b),e=elems(b),at=c.includes('Giant')||c=='Gas Giant'?'Толща H₂ и He':({'Venusian World':b.atm.toFixed(2)+' бар · CO₂ и пар','Titan-like World':(b.atm>0?b.atm.toFixed(2)+' бар · дымка N₂ и CH₄':'Нет'),'Airless World':'Нет','Lava World':'Пары горных пород'})[c]||b.atm.toFixed(2)+' бар'+(b.hydrogen&&b.atm>0?' · H₂':''),
sf=c.includes('Giant')?'Нет твёрдой поверхности':c=='Lava World'?'Расплавленная магма':c=='Airless World'?'Голая порода и металл':c=='Venusian World'?(b.water>.03?'Океаны испарились':'Выжженная порода'):c=='Frozen World'?'Замёрзшие океаны и ледяная кора':b.water>.03?'Жидкие океаны ('+(b.water*100|0)+'% воды)':'Сухая пустыня';
h+=row('Температура',b.T.toFixed(0)+' К ('+(b.T-273).toFixed(0)+' °C)')+row('Масса',mE<.001?(mE*5.9722e24).toExponential(3)+' кг':mE.toFixed(mE<10?3:1)+' M⊕')+row('Радиус',b.rE<.1?(b.rE*EARTH_KM).toFixed(1)+' км':b.rE.toFixed(2)+' R⊕')+row('Плотность',(5.51*mE/b.rE**3).toFixed(2)+' г/см³')+row('Гравитация',(9.81*mE/b.rE**2).toPrecision(3)+' м/с²')+row('Атмосфера',at)+row('Поверхность',worldSurface(b)||sf);
if(b.par&&b.kind==='rock'&&b.water>WORLD_GEN.surface.water){
 const wet=surfaceHabitat(b,b.T,radiationHazard(b).dose);
 h+=row('Условия для жизни',wet?'На поверхности':b.special==='underice'?'Подо льдом':'Вне умеренного диапазона');
}
if(b.special){
 h+=row('Особенности',MOON_TYPES[b.special][1]);
 if(b.tidalHeat!=null)h+=row('Приливный нагрев','+'+b.tidalHeat.toFixed(2)+' К');
}
if(b.hazeProfile)h+=row('Дымка',b.hazeProfile.name);
if(b.solution)h+=row('Раствор','H₂O · '+(100*b.solution.fraction).toFixed(1)+'% NH₃')+row('Замерзание',Math.round(b.freeze)+' К');
if(b.air&&b.atm>0)h+=row('Давление',b.atm.toPrecision(3)+' бар')+row('Шкала высоты',(b.air.H/1000).toFixed(1)+' км')+row('Состав',Object.keys(b.air.mix).join(' · '));
const atlas=b.atlas;
const preparing=atlas.pending&&atlas.target>512;
h+=row('Картография',preparing?'Подготовка '+atlas.target+' × '+atlas.target/2+
  (atlas.progress==null?'':' · '+atlas.progress+' %'):atlas.label||atlas.grid?.label||
  (atlas.started&&!atlas.done?'Загрузка':'Процедурная модель'));
if(b.ocean){
 const o=b.ocean,active=b.water>.01&&b.atm>.01&&b.T>o.freeze&&b.T<335;
 h+=row('Состав морей',o.fluid)+row('Биохимия',o.bio)+row('Активность',active?['','В освещённой воде','На мелководье','В глубине','У источников'][o.niche]:'Вне температурного диапазона или нет среды');
}
if(b.special||SR.some(s=>s.dk||isPulsar(s.star))){
 const {field,hostShield,dose}=radiationHazard(b);
 h+=row('Магнитная защита',field.toFixed(1)+' × Земля'+(hostShield>.1?' · поле планеты-хозяина':''));
 h+=row('Радиация у поверхности',dose>.1?'Высокая':dose>WORLD_GEN.maxDose?'Умеренная':'Низкая');
}
/*P:5G*/if(b.pg)h+=pgInfo(b,row);
const r=b.pgxRing;
if(r){
 const maturity=Math.round(r.maturity*100),cohesion=Math.round(r.cohesion*100);
 h+=row('Кольца',ringShapeName[r.kind])+row('Происхождение',ringOriginName[r.origin])+
   row('Уплощение',maturity+' %')+row('Связанные скопления',cohesion+' %')+
   row('Лёд / порода / углерод',r.mix[2].toLocaleString('ru-RU',{style:'percent',maximumFractionDigits:0})+' / '+
     r.mix[0].toLocaleString('ru-RU',{style:'percent',maximumFractionDigits:0})+' / '+
     r.mix[1].toLocaleString('ru-RU',{style:'percent',maximumFractionDigits:0}));
}
if(e)h+=row('Центр орбиты',bodyName(e.p))+row('Большая полуось',e.a>0?distanceText(e.a):'Незамкнутая')+row('Эксцентриситет',e.e.toFixed(3))+row('Наклонение',e.i.toFixed(1)+'°')}
const drawn=MatterBrush.summary(b);if(drawn)h+=row('Вещество кисти',drawn);
$('it').innerHTML=h}
function radiusText(s){
 return starRadius(s).toLocaleString('ru-RU',{maximumFractionDigits:4})+(isPulsar(s)?' км':' R☉');
}
function setRadiusControl(input,s){
 const [, ,step,lo,mid,hi]=stellarModels[starType(s)];
 input.min=lo[0];input.max=hi[0];input.step=step;
 input.dataset.reset=mid[0];input.value=starRadius(s);
 input.setAttribute('aria-valuetext',radiusText(s));
 const hint=input.id==='ssl'?'size-range':'new-range';
 $(hint).textContent='Диапазон от '+lo[0].toLocaleString('ru-RU',{maximumFractionDigits:4})+
   ' до '+hi[0].toLocaleString('ru-RU',{maximumFractionDigits:4})+(isPulsar(s)?' км':' R☉');
}
$('ss').insertAdjacentHTML('beforeend','<div id="szp"><label>Радиус звезды<input id="ssl" type="range" min=".82" max="1.49" step=".001" value="1"><output id="sso"></output></label><p class="hint" id="size-range"></p></div><div id="bhp" hidden><h4>Чёрная дыра</h4><label>Размер (масса)<input id="bsl" type="range" min=".5" max="5.3" step=".05" value="1"><output id="bso"></output></label></div>');
$('bsl').min=bhRamp.lo;$('bsl').max=bhRamp.hi;
$('ssl').oninput=e=>{
 const b=sel;if(!b?.star||b.dk||NV?.s===b)return;
 const st=starModel(starType(b.star),e.target.valueAsNumber);
 const prior={m:b.m,L:b.L,vr:b.vr};
 b.star=st;b.m=st[1];b.L=st[2];b.vr=ORBIT.solarRadius*st[3];
 b.mesh.scale.setScalar(b.vr);
 const u=b.mesh.material.uniforms;
 u.col.value.copy(stellarTint(st));
 if(u.kelvin)u.kelvin.value=st[5];
 adjustStellarOrbits(b,b,prior);
 if(fol===b){
   cam.dg*=b.vr/prior.vr;
   cam.d=Math.max(cam.d,b.vr*1.15);
 }
 updateRadiusOutput(e.target,st);
 info();
};
function updateRadiusOutput(input,s){
 const value=radiusText(s);
 input.setAttribute('aria-valuetext',value);
 $(input.id==='ssl'?'sso':'new-radius-out').textContent=value;
}
function resizeBlackHole(b,mass){
 const prior={m:b.m,L:b.L,vr:b.vr};
 bhSize(b,mass);
 adjustStellarOrbits(b,b,prior);
 if(fol===b){cam.dg*=b.vr/prior.vr;cam.d=Math.max(cam.d,b.vr*1.8)}
 if(sel===b){updSS();info()}
}
$('bsl').oninput=e=>{if(sel?.dk)resizeBlackHole(sel,10**e.target.valueAsNumber)};
function updSS(){
 const b=sel;
 if(!b?.star)return;
 const bh=!!b.dk;
 $('bhp').hidden=!bh;$('szp').hidden=bh;if(bh){
   $('bhp').querySelector('h4').textContent=bodyType(b);
   $('bsl').dataset.reset=Math.log10(b.stable?STABLE.mass:ST[10][1]);
   $('bsl').value=Math.log10(b.m);$('bso').textContent=bhMassLabel(b);
   $('bsl').setAttribute('aria-valuetext',bhMassLabel(b));syncRange($('bsl'));
 }else{setRadiusControl($('ssl'),b.star);updateRadiusOutput($('ssl'),b.star)}
}
const _sel=select;select=function(b){_sel(b);updSS()};
