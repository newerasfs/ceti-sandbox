// Материал, цвет, плотность (кг/м³), температура (К), тип из material.js.
const EL=[['Вода',0x479cfc,998,293,3],['CO₂',0xb7b9cd,1.84,293,3],['O₂',0xc8eeff,1.33,293,3],
 ['CH₄',0xe8c887,.67,293,3],['Fe',0xb29b8c,7874,290,2],['Si',0xd3c0ae,2330,300,0],
 ['C',0x48464a,2260,298,0],['S',0xffda49,2070,298,0],['U',0x909688,19050,295,2],
 ['Лёд',0xc9f0ff,917,190,1],['H₂',0xffc7ea,.084,293,3],['Камень',0xab8b78,2900,285,0],
 ['Лава',0xff5920,2700,1450,3],['Ластик',0xffffff,0,0,0]];
const MatterBrush=(()=>{
 const cap=Pilot.touch?320:768,unit=EARTH_SCENE/6371000,year=31557600,ms=unit*year;
 const tangent=V3(),bitangent=V3(),probe=V3(),direction=V3(),entry=V3(),relative=V3(),lightDir=V3();
 const nodes=[],free=[],undo=[],redo=[],normal=V3(),d=V3(),s=V3(),shift=V3(),dv=V3(),acc=V3(),tmp=V3();
 const colors=EL.map(e=>new T.Color(e[1]));
 const matrix=new T.Matrix4(),mesh=new T.InstancedMesh(new T.IcosahedronGeometry(1,1),
   spaceMaterial({
     uniforms:{sun:{value:lightDir}},
     vertexShader:`varying vec3 tint,N;
       void main(){
         N=normal;tint=instanceColor;
         gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
       }`,
     fragmentShader:`varying vec3 tint,N;uniform vec3 sun;
       void main(){
         float hot=smoothstep(.72,.93,tint.r-tint.b);
         float lit=.24+.84*max(0.,dot(normalize(N),sun));
         gl_FragColor=vec4(tint*mix(lit,1.5,hot),1.);
       }`
   }),cap);
 mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(3*cap),3);
 mesh.instanceColor.setUsage(T.DynamicDrawUsage);
 mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.frustumCulled=false;mesh.count=0;S.add(mesh);
 const ghost=new T.Mesh(new T.RingGeometry(.947,1,64),new T.MeshBasicMaterial({
   color:0xffffff,side:T.DoubleSide,transparent:true,opacity:.85,depthWrite:false,depthTest:false}));
 ghost.visible=false;ghost.renderOrder=90;S.add(ghost);
 const z=V3(0,0,1),pointer={clientX:0,clientY:0};
 let active=null,hover=false,start=null,last=null,dirty=false,serial=0;
 const size=$('brush-size'),flow=$('brush-flow'),speedMode=$('brush-speed');
 for(let i=0;i<cap;i++)free.push({pos:V3(),vel:V3(),local:V3(),old:V3()});
 EL.forEach(([label,color,rho,temp],i)=>{
   const el=document.createElement('button');el.className='b';el.textContent=label;
   el.style.setProperty('--el','#'+colors[i].getHexString());
   el.title=rho?label+' · '+rho.toLocaleString('ru-RU')+' кг/м³ · '+temp+' К':'Удалить вещество кисти';
   el.onclick=()=>{end();brush=brush===i?-1:i;thr=false;buttons();syncHUD()};
   $('pal').append(el);
 });
 function buttons(){
   $('brush-undo').disabled=!undo.length;$('brush-redo').disabled=!redo.length;
   $('brush-count').textContent=nodes.length+' / '+cap;
   Array.from($('pal').children).forEach((el,i)=>el.classList.toggle('on',i===brush));
 }
 function remove(i){const p=nodes[i];nodes[i]=nodes[nodes.length-1];nodes.pop();p.body=p.frame=null;free.push(p)}
 function snapshot(){
   return nodes.map(p=>({...p,pos:p.pos.clone().sub(p.frame?.pos||ZERO),vel:p.vel.clone().sub(p.frame?.vel||ZERO),local:p.local.clone(),old:null}));
 }
 function restore(list){
   while(nodes.length)remove(nodes.length-1);
   for(const a of list){
     if(a.frame&&!B.includes(a.frame))continue;
     const p=free.pop(),{pos,vel,local,old,...data}=a;
     Object.assign(p,data);p.pos.copy(pos).add(p.frame?.pos||ZERO);p.vel.copy(vel).add(p.frame?.vel||ZERO);
     p.local.copy(local);nodes.push(p);
   }
   buttons();
 }
 function history(from,to){
   end();if(!from.length)return;
   to.push(snapshot());restore(from.pop());
 }
 $('brush-undo').onclick=()=>history(undo,redo);$('brush-redo').onclick=()=>history(redo,undo);
 function end(e){
   if(active===null||e&&e.pointerId!==active)return;
   if(dirty){undo.push(start);if(undo.length>12)undo.shift();redo.length=0}
   active=start=last=null;dirty=false;buttons();
 }
 function clear(remember=false){
   frames.clear();
   end();
   if(remember&&nodes.length){undo.push(snapshot());if(undo.length>12)undo.shift()}
   if(!remember)undo.length=0;
   redo.length=0;while(nodes.length)remove(nodes.length-1);buttons();mesh.count=0;
 }
 function ground(b,n){
   if(b.star||b.belts)return b.vr;
   const local=loc(b,n,tmp);
   let r=pgGroundR(b,local);
   if(b.u.ridge.value){
     const atlas=b.u.ridge.value>1;
     r*=1/Math.hypot(local.x/(atlas?1.12:1.09),local.y/(atlas?.65:.75),local.z/.99)+
       (atlas?.24:.19)*Math.exp(-Math.abs(local.y)*(atlas?11:15));
   }
   return r;
 }
 // Differentiate the radial field over a fraction of the brush footprint.
 function slope(b,n,arc){
   if(b.star||b.belts)return n;
   const dr=pgClamp(arc,.0002,.015);
   tangent.crossVectors(n,Math.abs(n.y)>.9?XA:pgxUp).normalize();
   bitangent.crossVectors(n,tangent);
   const rise=v=>ground(b,probe.copy(n).addScaledVector(v,dr).normalize())-
                  ground(b,probe.copy(n).addScaledVector(v,-dr).normalize());
   const dx=rise(tangent),dy=rise(bitangent);
   return n.addScaledVector(tangent,-dx/(2*dr*b.vr)).addScaledVector(bitangent,-dy/(2*dr*b.vr)).normalize();
 }
 function hit(e){
   const r=ray(e),dir=r.direction;
   let t=Infinity,body=null;
   // Distance to the ray by cross product avoids subtracting two squared orbital distances.
   for(const b of B){
     d.subVectors(b.pos,r.origin);const along=d.dot(dir);
     if(along<=0)continue;
     const off=s.crossVectors(d,dir).lengthSq(),outer=b.vr*(b.u?.ridge?.value?1.39:1.06);
     if(off>outer*outer)continue;
     let radius=b.vr,h=along;
     for(let i=0;i<5;i++){
       h=along-Math.sqrt(Math.max(0,radius*radius-off));
       normal.copy(dir).multiplyScalar(h).sub(d).normalize();radius=ground(b,normal);
     }
     if(h>0&&off<=radius*radius&&h<t){t=h;body=b}
   }
   const n=V3(),point=V3();
   if(body){point.subVectors(r.origin,body.pos).addScaledVector(dir,t);n.copy(point).normalize()}
   else{
     C.getWorldDirection(n).negate();t=cam.d/Math.max(.05,-n.dot(dir));
     point.copy(r.origin).addScaledVector(dir,t);
   }
   const scale=2*t*Math.tan(C.fov*Math.PI/360)/(C.zoom*innerHeight);
   const width=Math.min(body?body.vr*.32:Infinity,scale*size.valueAsNumber);
   if(body)slope(body,n,width*.22/body.vr);
   return {body,point,n,width};
 }
 function lay(e){
   const {body,point,n,width}=hit(e);
   if(brush===EL.length-1){
     s.copy(point).add(body?.pos||ZERO);
     for(let i=nodes.length-1;i>=0;i--){
       const p=nodes[i];
       const dist=d.subVectors(p.pos,C.position).dot(RC.ray.direction);
       if(dist<0||body&&dist>C.position.distanceTo(s)+width+p.r)continue;
       const radius=2*dist*Math.tan(C.fov*Math.PI/360)*size.valueAsNumber/(C.zoom*innerHeight);
       if(d.addScaledVector(RC.ray.direction,-dist).lengthSq()<(radius+p.r)**2){remove(i);dirty=true}
     }
     return;
   }
   const x=V3().crossVectors(n,Math.abs(n.y)>.9?XA:pgxUp).normalize(),y=V3().crossVectors(n,x);
   const count=flow.valueAsNumber,r=Math.max(unit*.02,Math.min(width*.21,unit*180000));
   const frame=body||fol;
   if(frame&&!frames.has(frame))frames.set(frame,{pos:frame.pos.clone(),vel:frame.vel.clone()});
   for(let j=0;j<count&&free.length;j++){
     const a=2.399963*j+serial,offset=width*.8*Math.sqrt(j/count);
     s.copy(point).addScaledVector(x,offset*Math.cos(a)).addScaledVector(y,offset*Math.sin(a));
     if(body){
       normal.copy(s).normalize();s.copy(normal).multiplyScalar(ground(body,normal)+r*1.03).add(body.pos);
     }else normal.copy(n);
     if(nodes.some(p=>s.distanceToSquared(p.pos)<(p.r+r)**2)||B.some(b=>b!==body&&s.distanceToSquared(b.pos)<(b.vr+r)**2))continue;
     const p=free.pop(),spec=EL[brush];
     p.pos.copy(s);p.r=r;p.type=brush;p.temp=spec[3];p.age=0;p.split=false;
     p.kg=4*Math.PI/3*(r/unit)**3*spec[2];p.frame=frame;p.body=null;p.localRadius=0;
     p.vel.copy(frame?.vel||ZERO);
     if(frame&&!frame.star&&speedMode.value!=='zero'){
       const w=frame.tl&&frame.par?pgTau/Math.max(1e-10,pgTau*Math.sqrt(frame.pos.distanceTo(frame.par.pos)**3/(G*(frame.m+frame.par.m)))):
         pgTau*365.25/rotP(frame)*(frame.rot==null?1:frame.rot/.35);
       d.set(0,1,0).applyQuaternion(bq(frame)).cross(shift.subVectors(s,frame.pos));
       p.vel.addScaledVector(d,w);
     }
     if(speedMode.value==='jet')p.vel.addScaledVector(body?slope(body,normal,r/body.vr):normal,ms*$('brush-jet').valueAsNumber);
     p.old.copy(s);nodes.push(p);dirty=true;
   }
 }
 function paint(e,first=false){
   if(brush<0||vm==='surf')return;
   if(first){
     if(active!==null)return;
     active=e.pointerId;start=snapshot();serial++;last=null;
   }
   if(e.pointerId!==active)return;
   const x=e.clientX,y=e.clientY;
   const steps=last?Math.ceil(Math.hypot(x-last.x,y-last.y)/Math.max(1,size.valueAsNumber*.43)):1;
   for(let j=1;j<=steps;j++){
     if(!free.length&&brush!==EL.length-1)break;
     lay(last?{clientX:last.x+(x-last.x)*j/steps,clientY:last.y+(y-last.y)*j/steps}:e);
   }
   last={x,y};buttons();
 }
 const track=e=>{pointer.clientX=e.clientX;pointer.clientY=e.clientY;hover=true};
 cv.addEventListener('pointermove',track);cv.addEventListener('pointerdown',track);
 cv.addEventListener('pointerleave',()=>hover=false);
 for(const type of ['pointerup','pointercancel','lostpointercapture'])cv.addEventListener(type,e=>{end(e);if(e.pointerType==='touch')hover=false});
 function settle(p,b,n){
   p.body=p.frame=b;loc(b,n,p.local);
   p.localRadius=ground(b,n)+p.r*.63;p.pos.copy(n).multiplyScalar(p.localRadius).add(b.pos);
   p.vel.copy(b.vel);
 }
 function split(p,n,specific){
   if(!free.length||p.split||p.r<unit*.2)return;
   const f=free.pop();f.old.copy(p.pos);
   p.r*=Math.cbrt(.5);p.kg*=.5;p.split=true;
   for(const k of ['type','temp','r','kg','frame','body','age','split'])f[k]=p[k];
   f.local.copy(p.local);f.pos.copy(p.pos);f.vel.copy(p.vel);
   // Symmetric fragments, at most eight percent of the dissipated energy.
   const kick=Math.sqrt(.16*specific);
   p.pos.addScaledVector(n,p.r*1.01);f.pos.addScaledVector(n,-p.r*1.01);
   p.vel.addScaledVector(n,kick);f.vel.addScaledVector(n,-kick);
   nodes.push(f);
 }
 function integrate(p,h){
   if(p.body)return;
   p.age+=h;acc.setScalar(0);
   for(const b of B){
     d.subVectors(b.pos,p.pos);
     const rr=Math.max(b.vr*b.vr,d.lengthSq());
     acc.addScaledVector(d,G*b.m/(rr*Math.sqrt(rr)));
     if(p.frame&&b!==p.frame){
       const rel=s.subVectors(b.pos,p.frame.pos),r2=Math.max(b.vr*b.vr,rel.lengthSq());
       acc.addScaledVector(rel,-G*b.m/(r2*Math.sqrt(r2)));
     }
     if(!p.split&&p.r>FRACTURE.minShardRadius&&rr>(b.vr+p.r)**2&&rr<(6*b.vr)**2){
       const r=rocheD({vr:p.r,m:p.kg/PGSC.solarKg},b);
       if(rr<r*r&&p.age>Math.sqrt(p.r**3/(G*p.kg/PGSC.solarKg)))split(p,d.normalize(),0);
     }
   }
   const parent=p.frame;
   const v0=relative.copy(p.vel).sub(parent?.vel||ZERO).lengthSq();
   const r0=parent?Math.max(parent.vr,p.pos.distanceTo(parent.pos)):1;
   p.vel.addScaledVector(acc,h);shift.copy(p.vel).sub(parent?.vel||ZERO).multiplyScalar(h);
   if(parent&&h*h*G*parent.m>.008*r0**3){
     // Use the existing elliptic solver for large jumps above a safe periapsis.
     entry.subVectors(p.pos,parent.pos);
     const mu=G*parent.m,l2=direction.crossVectors(entry,relative).lengthSq();
     const peri=l2/(mu*(1+Math.sqrt(Math.max(0,1+(v0-2*mu/r0)*l2/(mu*mu)))));
     if(peri>parent.vr*1.07+p.r&&keplerDrift(entry,relative,mu,h)){
       shift.copy(entry).add(parent.pos).sub(p.pos);p.vel.copy(parent.vel).add(relative);
     }
   }
   let first=2,target=null;
   for(const b of B){
     d.subVectors(p.pos,b.pos);dv.copy(shift);
     const l=dv.lengthSq(),t=pgClamp(-d.dot(dv)/(l||1)),near=s.copy(d).addScaledVector(dv,t).lengthSq();
     if(near>(1.4*b.vr+p.r)**2)continue;
     // Sample relief at the entry point, not at the closest approach.
     const r0=b.vr+p.r;
     const test=pgClamp(t-Math.sqrt(Math.max(0,(r0*r0-near)/(l||1))));
     s.copy(d).addScaledVector(dv,test).normalize();
     const r=ground(b,s)+p.r;
     if(near>r*r)continue;
     const a=pgClamp(t-Math.sqrt(Math.max(0,(r*r-near)/(l||1))));
     if(a<first){first=a;target=b;normal.copy(d).addScaledVector(dv,a).normalize()}
   }
   if(!target){
     p.pos.add(shift);
     if(parent){
       const end=Math.max(parent.vr,p.pos.distanceTo(parent.pos));
       const bound=Math.max(0,v0+2*G*parent.m*(1/end-1/r0));
       if(h*h*G*parent.m>.008*r0**3)
         p.vel.sub(parent.vel).clampLength(0,Math.sqrt(bound)).add(parent.vel);
     }
     return;
   }
   // Bound impact energy by the drop in potential, even at very large time steps.
   const speed=target===parent?Math.sqrt(Math.max(0,v0+2*G*parent.m*(1/(ground(parent,normal)+p.r)-1/r0))):
     p.vel.distanceTo(target.vel);
   const limit=FR*MAT.strength[EL[p.type][4]]*((FRACTURE.abrasionSpeed*ms)**2+G*target.m/target.vr);
   if(speed*speed>2*limit&&!p.split&&free.length){
     const axis=d.crossVectors(normal,Math.abs(normal.y)>.9?XA:pgxUp).normalize();
     p.vel.copy(target.vel).addScaledVector(normal,.08*speed);
     p.pos.copy(normal).multiplyScalar(ground(target,normal)+p.r*1.2).add(target.pos);
     split(p,axis,.45*speed*speed);
   }else settle(p,target,normal);
 }
 function merge(a,b){
   const amount=b.kg/(a.kg+b.kg);
   a.vel.lerp(b.vel,amount);a.pos.lerp(b.pos,amount);
   a.temp+=(b.temp-a.temp)*amount;a.r=Math.cbrt(a.r**3+b.r**3);a.kg+=b.kg;
   if(a.body){
     a.local.lerp(b.local,amount).normalize();
     a.localRadius=ground(a.body,normal.copy(a.local).applyQuaternion(bq(a.body)))+a.r*.63;
   }
 }
 // A swept X interval includes the extended far-merge radius. Record
 // candidates by original index so merge and split order remains unchanged.
 const order=[],stride=Math.ceil(cap/32),pairs=new Uint32Array(cap*stride);
 function sweep(){
   if(nodes.length<96)return false;
   order.length=nodes.length;
   for(let i=0;i<nodes.length;i++)order[i]=i;
   order.sort((i,j)=>nodes[i].lo-nodes[j].lo||i-j);
   pairs.fill(0,0,nodes.length*stride);
   let count=0;
   for(let z=0;z<order.length;z++){
     const i=order[z],a=nodes[i];
     for(let k=z+1;k<order.length;k++){
       const j=order[k],b=nodes[j];if(b.lo>a.hi)break;
       // Dense strokes are cheaper to scan directly.
       if(++count>nodes.length*12)return false;
       if(a.body!==b.body)continue;
       const low=Math.min(i,j),high=Math.max(i,j);
       pairs[low*stride+(high>>5)]|=1<<(high&31);
     }
   }
   return true;
 }
 function contacts(){
   // Swept bounds on the X axis reject disjoint pairs before the sphere test.
   for(const p of nodes){
     const x=p.pos.x,y=p.body?x:p.old.x;
     p.lo=Math.min(x,y)-4*p.r;p.hi=Math.max(x,y)+4*p.r;
   }
   let indexed=sweep();
   for(let i=0;i<nodes.length;i++){
     const a=nodes[i];
     for(let j=nodes.length-1;j>i;j--){
       if(indexed){
         const bits=pairs[i*stride+(j>>5)]&(-1>>>(31-(j&31)));
         if(!bits){j&=~31;continue}
         j=(j&~31)+31-Math.clz32(bits);
         if(j<=i)break;
       }
       const b=nodes[j];if(a.body!==b.body||a.hi<b.lo||b.hi<a.lo)continue;
       const reach=a.r+b.r,dist=a.pos.distanceToSquared(b.pos);
       const far=a.type===b.type&&a.frame===b.frame&&a.pos.distanceToSquared(C.position)>(reach*innerHeight)**2;
       if(far&&dist<(reach*4)**2){indexed=false;merge(a,b);remove(j);continue}
       if(a.body){
         if(a.type===b.type&&dist<(reach*1.29)**2){indexed=false;merge(a,b);remove(j)}
         continue;
       }
       if(dist>reach*reach){
         if(a.frame!==b.frame)continue;
         d.subVectors(a.old,b.old);
         dv.subVectors(a.pos,b.pos).sub(d);
         const t=pgClamp(-d.dot(dv)/(dv.lengthSq()||1));
         if(d.addScaledVector(dv,t).lengthSq()>reach*reach)continue;
       }
       const v2=a.vel.distanceToSquared(b.vel);
       const strength=FR*FRACTURE.rockStrength*MAT.strength[EL[a.type][4]];
       const limit=strength*((FRACTURE.abrasionSpeed*ms)**2+G*(a.kg+b.kg)/(reach*PGSC.solarKg));
       indexed=false;merge(a,b);remove(j);
       if(v2>limit)split(a,d.subVectors(a.pos,b.pos).normalize(),.5*v2*a.kg**-2*b.kg*(a.kg-b.kg));
     }
   }
 }
 const frames=new Map();
 function step(dt){
   if(!nodes.length)return;
   // Advance in a translating frame. Subtract the common orbital acceleration
   // so even a long accepted Kepler interval cannot detach a resting deposit.
   for(let index=nodes.length-1;index>=0;index--){
     const p=nodes[index];
     if(p.frame&&!B.includes(p.frame))p.frame=p.body=null;
     if(p.body){
       normal.copy(p.local).applyQuaternion(bq(p.body));
       p.pos.copy(normal).multiplyScalar(p.localRadius||p.body.vr+p.r*.63).add(p.body.pos);continue;
     }
     const f=p.frame,prev=frames.get(f);
     if(f&&prev){
       p.pos.add(d.subVectors(f.pos,prev.pos));p.vel.add(d.subVectors(f.vel,prev.vel));
     }
     if(dt>0){
       p.old.copy(p.pos);
       const length=f?Math.max(f.vr,p.pos.distanceTo(f.pos)):Infinity;
       const n=f?pgClamp(Math.ceil(dt*Math.sqrt(G*f.m/length**3)*12),1,12):1;
       for(let k=0;k<n&&!p.body;k++)integrate(p,dt/n);
     }
   }
   if(dt>0&&(fc%12===0||nodes.some(p=>!p.body))){contacts();$('brush-count').textContent=nodes.length+' / '+cap}
 }
 function draw(){
   if(!nodes.length&&brush<0){mesh.visible=ghost.visible=false;frames.clear();return}
   for(const [b] of frames)if(!B.includes(b))frames.delete(b);
   for(const b of B){
     if(!frames.has(b))frames.set(b,{pos:V3(),vel:V3()});
     const state=frames.get(b);state.pos.copy(b.pos);state.vel.copy(b.vel);
   }
   ghost.visible=hover&&brush>=0&&vm!=='surf'&&!exposureMode.value;
   if(ghost.visible){
     const hitPoint=hit(pointer);
     ghost.position.copy(hitPoint.point).add(hitPoint.body?.pos||ZERO);
     ghost.quaternion.setFromUnitVectors(z,hitPoint.n);ghost.scale.setScalar(hitPoint.width);
     ghost.material.color.copy(colors[brush]);
   }
   const star=mainStar();
   if(star)lightDir.subVectors(star.pos,fol?.pos||C.position).normalize();else lightDir.set(.3,.9,.2);
   mesh.position.copy(C.position);let count=0;
   const pixel=2*Math.tan(C.fov*Math.PI/360)/(C.zoom*innerHeight);
   for(const p of nodes){
     d.subVectors(p.pos,C.position);
     if(p.r<.24*pixel*d.length()&&p.body)continue;
     const r=Math.max(p.r,.65*pixel*d.length());
     matrix.makeScale(r,r,r).setPosition(d);mesh.setMatrixAt(count,matrix);mesh.setColorAt(count++,colors[p.type]);
   }
   mesh.count=count;mesh.visible=!!count;
   if(count)for(const attr of [mesh.instanceMatrix,mesh.instanceColor]){
     attr.updateRange.offset=0;attr.updateRange.count=count*attr.itemSize;attr.needsUpdate=true;
   }
 }
 function summary(b){
   const labels=new Set();let mass=0;
   for(const p of nodes)if(p.frame===b){mass+=p.kg;labels.add(EL[p.type][0])}
   return mass?[...labels].join(', ')+' · '+mass.toExponential(2)+' кг':'';
 }
 buttons();return {paint,end,clear,step,draw,summary,nodes,cap,hit};
})();
