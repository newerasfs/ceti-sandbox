const SurveyFlight=(()=>{
 const lift=$('cruise'),alt=$('nav-alt'),speedOut=$('nav-speed'),slider=$('nav-rate');
 const status=$('nav-state');
 const aim=V3(),side=V3(),up=V3(),v=V3(),q=new T.Quaternion(),m=new T.Matrix4();
 const initial=new T.Quaternion(),orbitQ=new T.Quaternion(),warp=V3(),delta=V3(),rel=V3();
 const eye=1.78;
 const stick={x:0,y:0};
 let jumpHeight=0,jumpSpeed=0;
 let removeControls=null,ascentTime=0;
 // Nonlinear graduations allow walking and fast ascent on the same short slider.
 function limit(){
   const value=+slider.value;
   return value<300?value/10:Math.round(30*10**((value-300)/225));
 }
 function deactivate(){
   removeControls?.();removeControls=null;slider.disabled=true;lift.hidden=true;
   if(Pilot.touch)Pilot.reset();
 }
 function activate(){
   if(removeControls||mode||!host)return;
   lift.hidden=false;slider.disabled=false;
   const zone=$('stick-zone'),node=$('stick'),nub=node.firstElementChild;
   zone.hidden=!Pilot.touch;
   let moveId=null,lookId=null,x0,y0,lx,ly,reach;
   function park(){
     moveId=null;stick.x=stick.y=0;velocity=0;
     node.style.left=node.style.top='50%';
     nub.style.transform='none';node.classList.remove('active');
   }
   const events=[];
   function on(element,type,fn){element.addEventListener(type,fn);events.push(()=>element.removeEventListener(type,fn))}
   function reset(){
     lookId=null;park();
     if(Pilot.touch)Pilot.reset();
   }
   function releasePointer(e){
     if(e.pointerId===moveId)park();
     if(e.pointerId===lookId)lookId=null;
   }
   on(cv,'pointerdown',e=>{
     if(mode||vm!=='surf'||!$('mp').hidden||moveId===e.pointerId||lookId===e.pointerId)return;
     const box=zone.getBoundingClientRect(),radius=box.width/2;
     const x=e.clientX-box.left-radius,y=e.clientY-box.top-radius,r=Math.hypot(x,y);
     if(!Pilot.touch||e.button===2||moveId!==null||r>radius||document.body.classList.contains('nohud')){
       if(lookId!==null)return;
       lookId=e.pointerId;lx=e.clientX;ly=e.clientY;
     }else{
       moveId=e.pointerId;x0=e.clientX;y0=e.clientY;
       // Constrain the entire base to the disc. Use the actual press as
       // input origin so a press on the outer edge starts at zero velocity.
       const k=Math.min(1,Math.max(0,radius-node.offsetWidth/2)/Math.max(r,1));
       node.style.left=radius+x*k+'px';node.style.top=radius+y*k+'px';
       reach=(node.clientWidth-nub.offsetWidth)/2;
       node.classList.add('active');
     }
     cv.setPointerCapture(e.pointerId);e.preventDefault();
   });
   on(cv,'pointermove',e=>{
     if(e.pointerId===lookId){
       drag(e.clientX-lx,e.clientY-ly);lx=e.clientX;ly=e.clientY;
     }else if(e.pointerId===moveId){
       const x=e.clientX-x0,y=e.clientY-y0,r=Math.hypot(x,y);
       const t=r?Math.min(1,reach/r):0;
       nub.style.transform='translate('+x*t+'px,'+y*t+'px)';
       const strength=sstep(4,reach,r);
       stick.x=r?strength*x/r:0;stick.y=r?-strength*y/r:0;
     }
   });
   for(const type of ['pointerup','pointercancel','lostpointercapture'])on(cv,type,releasePointer);
   on(slider,'input',indicators);on(window,'blur',reset);on(window,'resize',reset);
   on(document,'visibilitychange',reset);
   removeControls=()=>{events.forEach(off=>off());reset();zone.hidden=true};
 }
 // Swept camera path is computed relative to each moving body. Body and
 // camera positions here are doubles before the common render-origin shift.
 const previous=new WeakMap(),offset=V3(),motion=V3(),hitPoint=V3();
 let lastProbe=0,lastFollower=null;
 function bound(b){return Math.max(1.155,(b.visualAir||b.ahv||1)+.012)}
 function approach(){
   const now=++lastProbe,sameFrame=fol===lastFollower;lastFollower=fol;
   if(exposureMode.value||vm==='surf'||opening.active||ringFocus||flight||thr||brush>=0||!$('mp').hidden)return;
   let first=2,body=null;
   for(const b of B){
     if(b.star)continue;
     const radius=bound(b)*b.vr;
     offset.subVectors(C.position,b.pos);
     const last=previous.get(b)||{v:V3(),time:-1};
     let t=offset.lengthSq()<=radius*radius?1:2;
     if(sameFrame&&(!fol||b===fol)&&last.time===now-1&&last.v.lengthSq()>radius*radius){
       motion.subVectors(offset,last.v);
       const len=motion.lengthSq(),proj=last.v.dot(motion);
       const disc=proj*proj-len*(last.v.lengthSq()-radius*radius);
       if(len>0&&proj<0&&disc>=0){
         const enter=(-proj-Math.sqrt(disc))/len;
         if(enter>=0&&enter<=1)t=enter;
       }
     }
     if(t<first){
       body=b;first=t;hitPoint.copy(t===1?offset:last.v).lerp(offset,t).add(b.pos);
     }
     last.time=now;last.v.copy(offset);previous.set(b,last);
   }
   if(body){
     C.position.copy(hitPoint);
     if(sel!==body)select(body);
     begin(body,true);
   }
 }
 const fx=$('entry-fx'),pen=fx.getContext('2d');
 // The local weather clock runs only while exploring near the ground.
 let rainTime=0,rainStart=0,rainEnd=0;
 function forecast(){
   rainStart=rainTime+30+Math.random()*55;
   rainEnd=rainStart+6+Math.random()*8;
 }
 function showerLevel(dt){
   const methane=f.titan&&f.water>.01;
   if((host.name!=='Venus'&&!methane)||host.atm<.01||agl>=2200||mode)return 0;
   rainTime+=dt;
   if(rainTime>=rainEnd)forecast();
   const intensity=methane?.24+.76*sstep(.32,.68,pgNoise(sl.x*13+f.sd,sl.y*13,sl.z*13+clock*.01)):1;
   return intensity*sstep(rainStart,rainStart+2,rainTime)*(1-sstep(rainEnd-2,rainEnd,rainTime))*
          (1-sstep(180,2200,agl))*sstep(.05,.5,host.u.cloudK.value);
 }
 function entryEffects(dt){
   const r=f.R;
   const glow=mode>0&&f.air>.0001?sstep(.001,.017,agl/r)*(1-sstep(.035,.14,agl/r))*Math.min(1,velocity/440):0;
   const shower=showerLevel(dt);
   fx.hidden=glow+shower<.003;
   if(fx.hidden)return;
   const w=Math.min(900,innerWidth),h=Math.round(w*innerHeight/innerWidth);
   if(fx.width!==w||fx.height!==h){fx.width=w;fx.height=h}
   pen.clearRect(0,0,w,h);
   if(glow){
     pen.save();pen.scale(w,h);
     const gradient=pen.createRadialGradient(.5,.5,.26,.5,.5,.72);
     gradient.addColorStop(0,'rgba(249,113,51,0)');gradient.addColorStop(1,'rgba(255,123,45,.38)');
     pen.globalAlpha=glow;pen.fillStyle=gradient;pen.fillRect(0,0,1,1);pen.restore();
     C.rotateZ(.0013*glow*Math.sin(clock*58));
   }
   pen.beginPath();pen.lineWidth=1;
   pen.strokeStyle=shower?'rgba(246,220,192,'+(.34*shower)+')':'rgba(255,219,159,'+(.32*glow)+')';
   const fraction=t=>t-Math.floor(t);
   for(let i=1;i<=(shower?145:48);i++){
     const a=i*2.399963,t=fraction(i*.718+clock*(1.9+.38*Math.cos(i)));
     if(shower){
       const x=w*fraction(i*.379+clock*.074),y=t*h;pen.moveTo(x,y);pen.lineTo(x+1.6,y+7);
     }else{
       const r=.31+.44*t*t,dx=Math.cos(a)*w,dy=Math.sin(a)*h;
       pen.moveTo(w*.5+dx*r,h*.5+dy*r);pen.lineTo(w*.5+dx*(r+.062),h*.5+dy*(r+.062));
     }
   }
   pen.stroke();
 }
 let host=null,f,map=null,preload=null,dist=0,agl=0,mode=0,velocity=0;
 let clock=0,prevTime=0,realTime=0,tilt=0,turn=0,steer=false;
 let route=null,dest=null,journey=0,lastHUD=-1,quality=1,slow=0,avg=.02;
 let zoom0=1,framing=null,flightFov=50,frameStart=0,drive=0;
 const name=x=>x>=1e9?(x/1e9).toFixed(2)+' Гм':x>=1e6?(x/1e6).toFixed(2)+' Мм':
    x>=1e3?(x/1e3).toFixed(x>=1e5?0:1)+' км':x.toFixed(x<10?2:1)+' м';
 function indicators(){
   const field=map?.scatter;
   const hypothetical=field?.group.visible&&field.speculative&&!field.life;
   status.textContent=!mode&&!Pilot.touch&&!f.gas&&agl<=eye+.3?'Пешком':mode>0?'Спуск':mode<0?'Взлёт':hypothetical?'Реконструкция':f.gas?'Облака':'Полёт';
   alt.value='↑ '+name(Math.max(0,agl));
   const label=limit().toLocaleString('ru-RU',{maximumFractionDigits:1})+' м/с';
   slider.style.setProperty('--progress',100*slider.value/slider.max+'%');
   const walking=!Pilot.touch&&!mode&&!f.gas&&agl<=eye+jumpHeight+.3;
   slider.hidden=walking;
   speedOut.value=walking?(KY.sh?'Бег · 6 м/с':'Шаг · 1,75 м/с'):'Лимит '+label;slider.setAttribute('aria-valuetext',label);
   $('geo-open').querySelector('span').textContent=Geodesy.angles(sl).map(a=>a.toFixed(4)+'°').join('\n');
   lastHUD=clock;
 }
 function chooseSite(){
   // Optional guided approach only. A manual entry keeps its exact heading.
   const light=host.u.uL.value.clone().applyQuaternion(bq(host).invert());
   const rng=SurveyField.random(f.seed+12),p=V3(),data={};
   let best=-Infinity,target=sl.clone();
   for(let i=0;i<148;i++){
     if(i===0)p.copy(sl);
     else{
       const y=2*rng()-1,a=pgTau*rng(),r=Math.sqrt(1-y*y);
       p.set(r*Math.cos(a),y,r*Math.sin(a));
     }
     const day=p.dot(light);if(day<.19)continue;
     const h=f.gas?0:SurveyField.sample(f,p,data);
     const land=f.gas||data.dry>30||f.frost>.6;
     let slope=0;
     if(!f.gas&&land){
       for(const axis of [V3(1,0,0),V3(0,1,0),V3(0,0,1)]){
         const q=axis.multiplyScalar(24/f.R).add(p).normalize();
         slope+=Math.abs(SurveyField.sample(f,q)-h)/24;
       }
     }
     const score=p.dot(sl)-1.44*Math.min(.88,slope)-.46*Math.abs(day-.63)+(land?3:0)+
        (f.life&&data.moist>.24?.46:0)-Math.abs(h)*.000016;
     if(score>best){best=score;target.copy(p)}
   }
   return target;
 }
 const landing=$('landing-status');
 function quickLand(b){
   if(!b||b.star||!B.includes(b)||vm==='surf')return;
   begin(b,true);
   landing.hidden=false;
 }
 // Build the local terrain before moving the eye. During a jump there is
 // no need to wait for each intermediate level to morph on screen.
 function prepareLanding(){
   if(host.atlas.loading||host.atlas.pending)return false;
   if(!map){
     // Keep the sub-camera point. Site search is an explicit action in the coordinate dialog.
     shd.copy(Geodesy.frame(...Geodesy.angles(sl)).north);
     if(!f.gas){
       map=new SurveyMap(f,sl);
       map.root.visible=false;
     }
   }
   if(map&&!f.gas){
     const until=performance.now()+frameWork.slice('landing',MOB?7:12,1.5);
     do{
       map.stream(sl,eye,.18,Math.max(.5,until-performance.now()));
       if(map.last&&map.last.step<=.31)break;
     }while(performance.now()<until);
     if(!map.last||map.last.step>.31)return false;
     map.last.morph=1;
   }
   agl=eye;dist=f.R+bottom()+eye;
   pit=-.09;frameStart=clock-.52;zoom0=1;framing=null;
   landing.hidden=true;mode=0;activate();indicators();
   return true;
 }
 function release(){
   landing.hidden=true;
   FieldModels.release();
   map?.dispose();map=null;preload?.dispose();preload=null;
   if(host&&speed===realTime)setTimeRate(prevTime);
   if(quality<1){
     quality=1;R.setPixelRatio(Math.min(renderTier.dpr,devicePixelRatio));rs();
   }
   deactivate();fx.hidden=true;P.clear();
   $('geo-site').close();host=null;lift.hidden=true;mode=0;dest=route=null;
   yaw=0;ringSurfaceAltitude=0;
   C.zoom=1;C.clearViewOffset();hasFraming=false;
 }
 function acquire(b){
   host=b;updateSeasons(b);PlanetAtlas.request(b);f=SurveyField.profile(b);
   b.grp.updateMatrixWorld(true);
   m.copy(b.mesh.matrixWorld).invert();
   sl.copy(C.position).applyMatrix4(m);dist=sl.length()*f.R;sl.normalize();
   if(sl.lengthSq()<.5)sl.set(0,1,0);
   C.getWorldDirection(shd).transformDirection(m);
   pit=Math.asin(pgClamp(shd.dot(sl),-1,1));
   if(Math.abs(shd.dot(sl))>.9998)shd.set(0,1,0).applyQuaternion(C.quaternion).transformDirection(m)
     .multiplyScalar(pit>0?-1:1);
   tan2();initial.copy(C.quaternion);flightFov=C.fov;
   turn=tilt=yaw=0;steer=false;frameStart=clock;
   agl=dist-f.R-bottom();dist=Math.max(dist,f.R+bottom()+eye);
 }
 function begin(b,auto=false,find=false){
   if(!b||b.star||!B.includes(b))return;
   if(host)release();
   cancelFlight();ringFocus=null;fol=b;thr=false;brush=-1;
   Pilot.refocus();Pilot.jump();jumpHeight=jumpSpeed=0;
   vm='surf';clock=0;velocity=0;drive=0;rainTime=0;forecast();
   prevTime=speed*.033;setTimeRate(1/secondsPerYear);realTime=speed;
   zoom0=C.zoom;framing=C.view?.enabled?{...C.view}:null;
   acquire(b);mode=auto?1:0;
   if(!f.gas){
     GroundMaterials.prepare().catch(e=>console.error('Surface assets',e));
     syncField();
   }
   deactivate();P.clear();
   dest=find&&agl>.75*f.R?chooseSite():null;journey=0;
   $('ring-observer').open=false;syncHUD();indicators();
 }
 function syncField(){
   if(!host)return;
   if(f.gas||!+$('field-density').value||SurveyField.cloudDeck(host)){
     for(const m of [map,preload])if(m?.scatter){
       m.scatter.dispose();m.scatter=null;m.u.shadeSize.value=0;
     }
     FieldModels.release();
   }else FieldModels.prepare(f).catch(e=>console.error('Surface assets',e));
 }
 $('field-density').addEventListener('change',syncField);
 function bottom(){
   // Giants stop in their optical cloud deck. There is no invented ground.
   if(f.gas)return Math.min(.0017,.56*host.u.viewAir.value.x)*f.R;
   const h=SurveyField.sample(f,sl);
   return map?.last&&map.last.step<Math.max(.7,agl*.23)?
     Math.max(h,map.surface(sl)):h;
 }
 function navigate(target,heading,pitch,altitude){
   landing.hidden=true;
   deactivate();
   route={heading,pitch,altitude:Math.max(eye,altitude)};
   dest=target;mode=1;steer=false;journey=0;
 }
 function leave(instant=false){
   if(!landing.hidden)instant=true;
   const b=host;
   if(!instant&&b&&B.includes(b)){
     deactivate();ascentTime=0;
     mode=-1;dest=route=null;steer=false;velocity=0;journey=0;return;
   }
   release();$('ring-observer').open=false;vm='free';C.fov=50;C.up.set(0,1,0);
   if(b&&B.includes(b)){
     const r=rel.copy(C.position).sub(b.pos);
     cam.d=r.length();cam.dg=Math.max(b.vr*(bound(b)+.08),cam.d);
     cam.th=Math.atan2(r.z,r.x);cam.ph=Math.acos(pgClamp(r.y/(r.length()||1),-1,1));
     cam.t.copy(b.pos);cam.o.set(0,0,0);cam.f=fol=b;
   }
   syncHUD();
 }
 function adaptive(dt){
   if(document.hidden)return;
   if($('render-tier').value!=='auto'){quality=1;slow=0;avg=.02;return}
   avg+=(dt-avg)*.04;
   slow+=dt;
   if(slow<3.2)return;
   slow=0;
   quality=pgClamp(quality+(avg>.036?-.13:avg<.023?.06:0),.68,1);
   const ratio=Math.min(renderTier.dpr,devicePixelRatio,MOB?1.35:2.5)*quality;
   if(Math.abs(R.getPixelRatio()-ratio)>.035){R.setPixelRatio(ratio);rs()}
 }
 function step(b,dt){
   if(host!==b){begin(b,true,false);return}
   if(!$('mp').hidden||document.hidden)return;
   if(!exposureMode.value)adaptive(dt);clock+=dt;
   // Keep the contact mesh in sync when an edited ocean floods or drains.
   const changedSea=!f.gas&&b.atlas.grid&&(
     (f.water>.001)!==(b.u.chartInfo.value.z>.001)||
     Math.abs(f.datum-b.u.chartDatum.value.x)>.25);
   if(f.gas!==SurveyField.cloudDeck(b)||changedSea||f.epoch!==b.atlas.epoch||Math.abs(f.R-PGSC.radius(b)*1000)>.1||
     (f.air>.01)!==(b.atm>.01)||Math.abs(b.T-f.temp)>15){
     map?.dispose();preload?.dispose();map=preload=null;f=SurveyField.profile(b);
     syncField();
   }
   if(!+$('field-density').value&&(FieldModels.current||map?.scatter))syncField();
   if(!landing.hidden&&!prepareLanding())return;
   const fw=stick.y+(KY.w|0)-(KY.s|0),rt=stick.x+(KY.d|0)-(KY.a|0);
   const k=1-Math.exp(-dt*14),radius=f.R;
   b.grp.updateMatrixWorld(true);
   const matrix=b.mesh.matrixWorld;
   const oldDist=dist;
   const walking=!Pilot.touch&&!mode&&!f.gas&&agl<=eye+jumpHeight+.3;
   const jump=Pilot.jump();
   if(walking){
     const g=6.67430e-11*b.mE*5.9722e24/(dist*dist);
     if(jump&&!jumpHeight)jumpSpeed=Math.min(4.6,Math.sqrt(.7*g*radius));
     jumpHeight=Math.max(0,jumpHeight+jumpSpeed*dt-.5*g*dt*dt);
     jumpSpeed=jumpHeight?jumpSpeed-g*dt:0;
   }else jumpHeight=jumpSpeed=0;
   const old=warp.copy(sl);
   if(mode>0&&dest){
     // Travel along a great circle while still in orbit, retaining altitude.
     const angle=sl.angleTo(dest);
     if(route&&angle>1.e-7&&dist<radius*1.16){
       dist+=dt*Math.max(55,agl*2.9);
     }else if(angle>1.e-7){
       const axis=side.crossVectors(sl,dest);
       if(axis.lengthSq()<1.e-16)axis.crossVectors(sl,shd);
       axis.normalize();
       const da=Math.min(angle,dt*1.28);
       sl.applyAxisAngle(axis,da);shd.applyAxisAngle(axis,da);
     }else {sl.copy(dest);dest=null;}
   }
   shd.applyAxisAngle(sl,turn*k);turn*=1-k;tan2();
   pit=pgClamp(pit+tilt*k,-1.569,1.569);tilt*=1-k;
   const elapsed=clock-frameStart;
   const blend=sstep(0,.52,elapsed);
   if(mode){
     if(mode<0)ascentTime+=dt;
     const down=sstep(2,Math.max(130,Math.min(85000,.023*radius)),agl);
     const target=route&&!dest?route.pitch:mode<0?pit:-1.568*down;
     if(route&&!dest){
       const angle=Math.atan2(sl.dot(side.crossVectors(shd,route.heading)),shd.dot(route.heading));
       shd.applyAxisAngle(sl,angle*k);
     }
     if(!steer||mode<0)pit+=(target-pit)*(1-Math.exp(-dt*4.3));
     if(!dest){
       const difference=agl-(route?.altitude??eye);
       const sign=mode>0?-Math.sign(difference):1;
       const t=mode>0?Math.abs(difference):Math.max(9,agl);
       const goal=mode>0?Math.min(t/Math.max(.001,dt),1.76*t+1.15):Math.min(Math.max(0,(radius*(bound(b)+.05)-dist)/Math.max(.001,dt)),Math.max(65,t*3.1));
       journey+=dt;
       dist+=sign*goal*dt*sstep(0,.37,journey);
     }
   }else{
     // Thumb displacement scales the speed up to the slider limit.
     const mag=Math.hypot(fw,rt);
     drive=Math.min(1,mag)*(walking?(KY.sh?6:1.75):limit());
     if(drive){
       v.copy(shd).multiplyScalar(fw*(walking?1:Math.cos(pit)))
         .addScaledVector(side.crossVectors(shd,sl),rt)
         .addScaledVector(sl,walking?0:fw*Math.sin(pit)).normalize();
       const stepM=drive*dt;
       const elevation=v.dot(sl),axis=side.crossVectors(sl,v);
       if(axis.lengthSq()>1e-16){
         const angle=axis.length()*stepM/dist;
         axis.normalize();sl.applyAxisAngle(axis,angle);
         if(map?.scatter?.blocks(old,sl,agl))sl.copy(old);
         else shd.applyAxisAngle(axis,angle);
       }
       dist+=stepM*elevation;
     }
   }
   if(!f.gas&&dist<radius*1.43){
     if(!map)map=new SurveyMap(f,sl);
     // A second chart is built before changing local coordinate bases.
     if(preload&&preload.tier!==renderTier){preload.dispose();preload=null}
     if(!preload&&(map.up.dot(sl)<.988||map.tier!==renderTier))preload=new SurveyMap(f,sl);
     const budget=MOB?1.7:3.2;
     map.stream(sl,Math.max(eye,agl),dt,frameWork.slice('terrain',budget,.7));
     if(preload){
       preload.root.visible=false;preload.stream(sl,Math.max(eye,agl),dt,frameWork.slice('preload',budget*.62,.4));
       if(preload.last&&preload.last.step<=Math.max(preload.spacing,agl*.049,map.last?.step||Infinity)&&preload.last.morph===1){
         map.dispose();map=preload;preload=null;
       }
     }
   }else if(map){map.dispose();map=null;preload?.dispose();preload=null}
   const floor=radius+bottom();
   // If the CPU is catching up, hold above the largest unresolved feature.
   const guard=mode>0&&map?.last&&agl<.07*radius?Math.max(eye,.42*map.last.step):eye;
   dist=walking?floor+eye+jumpHeight:Math.max(dist,floor+guard);agl=dist-floor;
   if(mode>0&&!dest&&Math.abs(agl-(route?.altitude??eye))<.005){
     mode=0;drive=0;steer=false;route=null;activate();indicators();
   }
   velocity=mode?Math.hypot(dist-oldDist,sl.distanceTo(old)*dist)/Math.max(.000001,dt):drive;
   ringSurfaceAltitude=agl*.001;
   // Align the spectator with a metre-scale tangent, limiting roll on cliffs.
   const normal=up.copy(sl);
   normal.transformDirection(matrix);
   C.position.copy(sl).multiplyScalar(dist/radius).applyMatrix4(matrix);
   C.up.copy(normal);
   aim.copy(shd).transformDirection(matrix).projectOnPlane(normal).normalize().multiplyScalar(Math.cos(pit)).addScaledVector(normal,Math.sin(pit));
   C.lookAt(aim.add(C.position));
   if(blend<1)C.quaternion.copy(q.copy(initial).slerp(C.quaternion,blend));
   if(!mode&&dist>radius*(bound(b)+.025)&&elapsed>.58)leave();
   const ascent=mode<0?sstep(0,.9,ascentTime):0;
   if(ascent>0){
     orbitQ.setFromRotationMatrix(m.lookAt(C.position,b.pos,side.set(0,1,0)));
     C.quaternion.slerp(orbitQ,ascent);
   }
   C.fov=flightFov+(68+9*(1-sstep(300,60000,agl))-flightFov)*blend;
   C.fov+=(50-C.fov)*ascent;
   C.near=Math.max(3e-13,Math.min(.004*radius,.035*agl)*f.unit);
   cam.d=cam.dg=C.position.distanceTo(b.pos);
   cam.t.copy(b.pos);cam.f=fol=b;cam.o.set(0,0,0);
   if(map){C.updateProjectionMatrix();map.prepare(sl,dist,agl,dt,quality)}
   entryEffects(dt);
   if(mode<0&&ascent>=1&&dist>radius*(bound(b)+.035)){leave(true);return}
   if(lastHUD+.095<clock)indicators();
 }
 function frame(){
   if(!host)return;
   const t=1-sstep(0,.52,clock);
   C.zoom=1+(zoom0-1)*t;
   if(framing&&t>0){
     const a=framing;C.setViewOffset(a.fullWidth,a.fullHeight,a.offsetX*t,a.offsetY*t,a.width,a.height);
   }else if(C.view?.enabled)C.clearViewOffset();
 }
 function zoom(mult){
   if(vm==='surf')return;
   cam.dg=clampCameraDistance(cam.dg*mult);
 }
 function drag(dx,dy){
   steer=true;turn-=dx*.0046;tilt-=dy*.0046;
 }
 const site=$('geo-site');
 $('geo-open').onclick=()=>{
   const [a,l]=Geodesy.angles(sl);
   $('geo-lat').value=a.toFixed(6);$('geo-lon').value=l.toFixed(6);
   const detail={};
   if(!f.gas)SurveyField.sample(f,sl,detail);
   $('geo-report').textContent=[detail.zone?.name,map?.scatter?.speculative&&!map.scatter.life?'Гипотетическая биосфера':'',host.atlas.label||host.atlas.grid?.label||
     (f.gas?'Облачный слой':'Процедурный рельеф')].filter(Boolean).join(' · ');
   site.showModal();
 };
 $('geo-close').onclick=()=>site.close();
 $('geo-auto').onclick=()=>{
   const target=chooseSite();site.close();
   navigate(target,Geodesy.frame(...Geodesy.angles(target)).north,-.09,eye);
 };
 $('geo-form').onsubmit=e=>{
   e.preventDefault();const p=Geodesy.frame(+$('geo-lat').value,+$('geo-lon').value);
   site.close();navigate(p.up,p.north,-.09,+$('geo-alt').value);
 };
 return {step,begin,quickLand,leave,release,frame,zoom,drag,navigate,approach,
   get state(){return {host,map,dist,agl,mode,velocity,quality,clock,limit:limit(),stick:{...stick}}}};
})();

function setView(m){
 Pilot.refocus();
 if(vm==='surf')SurveyFlight.leave(true);
 const b=sel;ringFocus=null;vm=m;C.fov=50;C.up.set(0,1,0);
 if(!b)return;
 if(m==='orb'){cam.dg=Math.max(b.vr*4.5,.02);cam.ph=1.35}
 else cam.dg=Math.max(b.vr*10,.04);
 fol=b;cam.d=cam.dg;osBtn($('lk'),'ul','Открепить');
}
function exitSurf(){SurveyFlight.leave(true)}
function tan2(){sl.normalize();shd.addScaledVector(sl,-shd.dot(sl));if(shd.lengthSq()<1e-10){shd.set(Math.abs(sl.x)>.9?0:1,Math.abs(sl.x)>.9?1:0,0);shd.addScaledVector(sl,-shd.dot(sl))}shd.normalize()}
function surfCam(b,rd){SurveyFlight.step(b,rd)}
let _sg;const SG=()=>_sg||(_sg=new T.SphereGeometry(1,MOB?256:512,MOB?192:384));

