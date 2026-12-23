/*P:6F*/ // Phase-space bins are rebuilt from tagged, orbiting samples.
const RNG={nr:MOB?48:96,na:MOB?24:48,inner:1,outer:5,list:[],stride:16,
  worker:null,pending:null,ready:null,cursor:0,carry:0,enabled:true};
const pgxRingV=V3(),pgxRingP=V3(),pgxRingJ=V3(),pgxUp=V3(0,1,0);
// The N-body pools retain mass and momentum. This grid represents the unresolved
// size spectrum, with one cohesion state per annular/azimuthal cell.
const RING={
  ...ringOptics,radial:28,sectors:64,texW:256,texH:64,inner:1,span:5,
  breakRate:2.1,stickRate:.24,damping:.38,
  dotCap:MOB?2200:7200,ratios:[.5,2/3,3/5,3/4,4/5],
  specimenReachKm:12,specimenCount:MOB?28:56
};
const ringPresets={
  auto:{},ice:{inner:1.13,outer:2.31,tau:1.39,kind:5,tilt:0,e:.003,mix:[.16,.025,.815]},
  rock:{inner:1.26,outer:2.34,tau:1.08,kind:0,tilt:.08,e:.021,mix:[.81,.12,.07]},
  narrow:{inner:1.81,outer:1.856,tau:1.23,kind:2,tilt:.035,e:.008,mix:[.42,.09,.49]},
  tilted:{inner:1.49,outer:2.24,tau:.93,kind:4,tilt:.47,e:.10,mix:[.64,.18,.18]}
};
const solarLanes={
  Saturn:{inner:1.11,outer:2.33,kind:5,tau:1.45,e:0,mix:[.13,.027,.843]},
  Jupiter:{inner:1.29,outer:1.88,kind:3,tau:.006,e:.003,mix:[.33,.64,.03]},
  Uranus:{inner:1.60,outer:2.02,kind:1,tau:1.27,e:.008,mix:[.22,.71,.07]},
  Neptune:{inner:1.69,outer:2.48,kind:6,tau:.65,e:.002,mix:[.35,.58,.07]}
};
const ringOriginName={tool:'Протопланетный остаток',primordial:'Протопланетный остаток',
  impact:'Ударные выбросы',tide:'Приливное разрушение',capture:'Захваченное вещество',
  vent:'Водяной шлейф спутника'};
const ringShapeName=['Широкий диск','Система тонких колец','Узкое кольцо','Пылевое гало',
  'Эксцентрическое кольцо','Система с широким делением','Дуги и тонкие кольца','Двойные и тройные кольца','Разорванная дуга','Искривлённый пояс','Плотное внутреннее кольцо','Молодое кольцо обломков'];
const ringScratch={p:V3(),v:V3(),h:V3(),n:V3(),col:new T.Color()};
const ringAZ=new Float64Array(RING.sectors),ringAX=new Float64Array(RING.sectors),ringAY=new Float64Array(RING.sectors);
for(let j=0;j<RING.sectors;j++){
  const a=ringAZ[j]=((j+.5)/RING.sectors-.5)*pgTau;
  ringAX[j]=Math.cos(a);ringAY[j]=Math.sin(a);
}
function ringRandom(seed,i){
  let x=seed^Math.imul(i+1,0x9e3779b9);
  x=Math.imul(x^(x>>>16),0x21f0aaad);x=Math.imul(x^(x>>>15),0x735a2d97);
  return ((x^(x>>>15))>>>0)/4294967296;
}
function pgxRingBasis(r,axis){
  r.axis.copy(axis).normalize();
  if(r.axis.lengthSq()<.5)r.axis.copy(pgxUp);
  r.x.set(Math.abs(r.axis.x)<.8?1:0,Math.abs(r.axis.x)<.8?0:1,0).cross(r.axis).normalize();
  r.y.crossVectors(r.axis,r.x);
}
function ringPalette(r){
  const stone=r.mix[0],carbon=r.mix[1],ice=r.mix[2],metal=Math.min(stone,r.metal),rock=stone-metal,
    red=r.tholin;
  r.tint.setRGB(.968*ice+.712*rock+.214*carbon+.59*metal+.08*red,
                .924*ice+.661*rock+.199*carbon+.585*metal-.26*red,
                .838*ice+.623*rock+.198*carbon+.595*metal-.45*red);
  // Carry the host hue into the disk and resolved particles without
  // losing the brightness differences between carbon and bright ice.
  if(r.b.belts&&!r.b.fx){
    const hue=r.b.belts.ringTint;
    const sum=r.tint.r+r.tint.g+r.tint.b;
    r.tint.lerp(hue,.64);
    r.tint.multiplyScalar(sum/(r.tint.r+r.tint.g+r.tint.b));
  }
}
// The descriptor is plain data on the body. The sandbox only persists UI
// settings, so reconstructed bodies can also reproduce it from initial data.
const familyWeights=[12,10,7,7,7,22,7,9,5,6,5,3]; // kinds 0..11
function chooseFamily(b,seed,origin){
 if(origin==='tide'||origin==='impact')return 11;
 if(origin==='vent')return 3;
 if(b.ringFamily!=null)return b.ringFamily;
 let roll=ringRandom(seed,1)*100;
 for(let i=0;i<familyWeights.length;i++)if((roll-=familyWeights[i])<0)return b.ringFamily=i;
 return b.ringFamily=5;
}
function ringEnvelope(b){
 const s=b.grp?.scale;
 return Math.max(1,s?.x||1,s?.y||1,s?.z||1,1+(b.oblateness||0));
}
function hillBoundary(b){
 let limit=Infinity;
 const parent=b.par;
 for(let j=0;j<B.length;j++){
  const p=B[j];if(p===b||!(p.m>0)||(!p.star&&p!==parent))continue;
  const x=ringScratch.p.copy(b.pos).sub(p.pos),d=x.length();
  if(d<1e-10)return 0;
  let peri=d;
  if(p===parent){
    const v=ringScratch.v.copy(b.vel).sub(p.vel),mu=G*(b.m+p.m);
    const h2=ringScratch.h.crossVectors(x,v).lengthSq(),inv=2/d-v.lengthSq()/mu;
    if(inv>0&&h2>1.e-18)peri=Math.min(d,h2/(mu*(1+Math.sqrt(Math.max(0,1-inv*h2/mu)))));
  }
  limit=Math.min(limit,.43*peri*Math.cbrt(b.m/(3*p.m))/b.vr);
 }
 return limit;
}
function ringLimits(r){
 const b=r.b,m=b.m,Rp=b.rE,scale=ringEnvelope(b);
 const oldI=r.inner,oldO=r.outer;
 const changed=r.lastR!==Rp||r.lastM!==m||r.lastAir!==b.ahv||r.lastScale!==scale;
 r.lastR=Rp;r.lastM=m;r.lastAir=b.ahv;r.lastScale=scale;
 const rho=5.514*m/(3e-6*Rp**3),grain=.56*r.mix[2]+1.45*r.mix[0]+1.32*r.mix[1]+.3*r.metal;
 r.roche=2.44*Math.cbrt(rho/grain);
 const atmosphere=b.atm>0?(b.ahv??1.05):1;
 const clearance=Math.max(1.10,scale*atmosphere+.018);
 if(changed)r.hill=hillBoundary(b);
 const minA=(r.measured?Math.max(1.02,scale*atmosphere):clearance)/(1-r.e),
   maxA=r.measured?Math.min(5,r.hill):Math.min(2.5,r.roche)/(1+r.e);
 r.stable=maxA>minA+.012;
 const hi=Math.max(minA+.012,maxA);
 const fixed=!!r.preset||(!r.natural&&r.origin!=='vent');
 const desired=fixed?r.wantOuter:r.outer,lo=fixed?r.wantInner:r.inner;
 const width=Math.min(hi-minA,desired-lo);
 r.outer=pgClamp(desired,minA+.012,hi);
 r.inner=pgClamp(Math.min(lo,r.outer-Math.max(.012,width*.68)),minA,r.outer-.012);
 if(r.bounds&&r.bounds.y>0&&Math.abs(oldI-r.inner)+Math.abs(oldO-r.outer)>.0005&&r.previous.z<.02&&!paused){
   r.previous.set(oldI,1/Math.max(.012,oldO-oldI),1,0);
 }
 r.inspectRadius=r.inner+(r.outer-r.inner)*r.inspectFraction;
 if(r.focusA&&(r.focusA<r.inner||r.focusA>r.outer))r.focusA=r.inspectRadius;
 if(changed){
  if(!r.measured||!r.floor)r.floor=pgClamp(r.hMeters/(6371000*Rp),.00000018,.0005);
  r.height=r.floor;
 }
}
function ringParameters(r,key){
 const b=r.b,seed=r.seed,rand=i=>ringRandom(seed,i);
 const named=!r.measured&&key==='auto'&&solarLanes[b.name],base=named||ringPresets[key]||ringPresets.auto;
 r.fixed=!!named;
 const kind=r.kind=r.measured?11:base.kind??chooseFamily(b,seed,r.origin);
 const cool=b.kind==='ice'||b.kind==='gas'||b.kind==='cryo';
 const ice=pgClamp((cool?.53:.17)+.29*rand(7)+.27*b.water,0,.92)*(1-.64*sstep(220,490,b.T||180));
 const dark=kind===1||kind===6||kind===3;
 const icy=kind===5?.68+.22*rand(7):dark?.04+.17*rand(7):ice;
 const carbon=dark?.5+.24*rand(8):(1-icy)*(.05+.27*rand(8));
 const mix=r.mix=new Float64Array(base.mix||[1-icy-carbon,carbon,icy]);
 r.metal=mix[0]*(named?.10:.03+.88*rand(9)**3);
 r.tholin=mix[2]*(named?.045:key==='ice'?.039:.23*rand(23));
 r.tint=r.tint||new T.Color();ringPalette(r);
 r.targetTau=base.tau??(kind===3?.045+.042*rand(10):1.02+.56*rand(10));
 r.e=base.e??(kind===4?.045+.061*rand(11):.007*rand(12));
 r.apsis=pgTau*rand(13);r.tilt=base.tilt??(named?0:kind===9?.08+.21*rand(19):.021*(rand(19)-.5));
 const compact=kind===10,thin=kind===2||kind===4;
 r.wantInner=base.inner??(kind===1||thin||kind===8||kind===7?1.39+.32*rand(3):1.116+.143*rand(3));
 r.wantOuter=base.outer??(thin?r.wantInner+.033+.095*rand(5):compact?1.52+.22*rand(6):2.11+.36*rand(4));
 r.inner=r.wantInner;r.outer=r.wantOuter;
 if(r.measured){
   r.inner=1.02;r.outer=5;r.e=r.tilt=0;
   r.hist=new Float64Array(RNG.nr);r.angles=new Float64Array(RNG.na);
   r.dustMass=0;
 }
 r.inspectFraction=[.54,.965,.5,.801,.56,.52,.983,.84,.59,.56,.5,.55][kind];
 r.hMeters=named&&b.name==='Jupiter'?40:kind===3?360+620*rand(14):17+69*rand(14);
 r.lastR=0;ringLimits(r);
 r.rebuild=true;
 r.j2=b.name==='Saturn'?SAT_J2:b.kind==='gas'||b.kind==='ice'?.014:.002;
 r.guidingWidth=1;r.inclination=r.initialI=r.floor/r.inspectRadius;
 r.randomE=r.initialE=.0002+.001*rand(15);
 r.slope=2.65+.65*mix[2]+.35*mix[1];r.stick=.32+.76*mix[2]+.22*r.metal;
 r.forward=.25+.42*mix[2]+.20*mix[1];
}
let ringGeneration=0;
function pgxRing(b,axis,origin='tool',preset=null){
  if(b.pgxRing){
    if(origin!=='tool'&&origin!=='primordial')b.pgxRing.natural=true;
    return b.pgxRing;
  }
  const n=RING.radial*RING.sectors;
  const r=b.pgxRing={b,generation:++ringGeneration,axis:V3(),x:V3(),y:V3(),pole:axis.clone(),count:0,mass:0,origin,measured:!preset&&origin==='capture',
    seed:solarLanes[b.name]?hs('catalogue/'+b.name):(b.ringSeed??=hs(b.name+'|'+b.kind+'|'+b.rE.toFixed(5)+'|'+b.mE.toPrecision(6))),
    epoch:0,sleeping:0,awake:false,boundMass:0,wakes:0,sweepTime:0,formation:new T.Vector2(),breach:null,strip:0,loss:0,lastRelease:0,contrast:1,previous:new T.Vector4(),motion:new T.Vector4(),flow:new T.Vector4(),drivers:Array.from({length:6},()=>new T.Vector4()),
    gaps:Array.from({length:6},()=>({body:null,a:0,w:0,strength:0,phase:0})),natural:origin==='impact'||origin==='tide'||origin==='capture',
    density:new Float32Array(RNG.nr*RNG.na),field:new Float32Array(n*3),next:new Float32Array(n*3),
    radialPhase:new Float64Array(RING.radial),nodePhase:new Float64Array(RING.radial),
    clear:new Float32Array(RING.texW),raw:new Float32Array(RING.texW),base:new Float32Array(RING.texW),
    wave:new Float32Array(RING.texW),massMix:new Float64Array(3),
    pert:new Float64Array(12*7),res:new Float64Array(72*6),shock:new Float64Array(4*8),
    phase:0,time:0,due:0,height:.45,warpX:0,warpY:0,warpAt:3,extent:.7,
    maturity:0,cohesion:0,optical:0,events:0,nPert:0,nRes:0,stamp:-1,sourceStrength:0
  };
  pgxRingBasis(r,axis);ringParameters(r,preset||'auto');
  RNG.list.push(r);b.sr=1;pgxRingShadow(r,preset!==null);return r;
}
function pgxSeedRing(b,n,key=b.ringPreset||'auto',origin='primordial'){
  const old=b.pgxRing;
  if(old&&(!old.preset||old.preset===key))return old;
  const axis=V3(-Math.sin(b.tilt),Math.cos(b.tilt),0);
  const r=pgxRing(b,axis,origin,key);
  r.preset=key;b.ringPreset=key;
  if(old){
    clearBreach(r);r.formation.x=0;ringParameters(r,key);
    r.previous.set(0,0,0,0);
  }
  r.pole.copy(axis).applyAxisAngle(r.x,r.tilt);
  pgxRingBasis(r,r.pole);
  // Seed the existing solver with orbital representatives using its reserved debris pool.
  // Their fractional mass is separate from the optical estimate of unresolved grains.
  if(old)for(let i=nd-1;i>=0;i--)if(pgxDust.owner[i]===b&&pgxDust.seeded[i]){wakeRingMember(pgxDust,i);delD(i)}
  const requested=n||(MOB?2500:5000);
  r.estimatedGrains=Math.round(requested*(430+370*ringRandom(r.seed,17)));
  n=Math.min(Math.max(0,MAXD-nd-(MOB?950:1800)),MOB?220:520,Math.ceil(requested*.11));
  r.maturity=0;r.cohesion=0;r.field.fill(0);r.clear.fill(0);r.stamp=-1;
  if(!r.fixed)r.targetTau*=.96+.08*ringRandom(r.seed,17);
  r.optical=r.targetTau;r.height=r.floor;
  ringPerturbers(r);ringProfile(r,0);
  for(let i=0;i<n;i++){
    const seed=r.seed+ringHashIndex(i);
    // Draw the solver representatives from the same radial mass distribution.
    let left=0,right=RING.width-1;
    const pick=ringRandom(seed,0)*r.cdf[right];
    while(left<right){
      const middle=(left+right)>>>1;
      if(r.cdf[middle]<pick)left=middle+1;else right=middle;
    }
    const a=b.vr*(r.inner+(r.outer-r.inner)*(left+.5)/RING.width);
    const e=r.e+r.initialE*ringRandom(seed,1),angle=pgTau*ringRandom(seed,2),node=r.apsis;
    const inc=r.initialI*(2*ringRandom(seed,4)-1),cs=Math.cos(angle),sn=Math.sin(angle);
    const radius=a*(1-e*e)/(1+e*Math.cos(angle-node)),v=Math.sqrt(G*b.m/(a*(1-e*e)));
    const vr=v*e*Math.sin(angle-node),vt=v*(1+e*Math.cos(angle-node));
    pgxRingP.copy(b.pos).addScaledVector(r.x,radius*cs).addScaledVector(r.y,radius*sn)
      .addScaledVector(r.axis,radius*inc*Math.sin(angle-node));
    pgxRingV.copy(b.vel).addScaledVector(r.x,vr*cs-vt*sn).addScaledVector(r.y,vr*sn+vt*cs)
      .addScaledVector(r.axis,vt*inc*Math.cos(angle-node));
    const k=nd;
    addD(pgxRingP,pgxRingV,105+97*ringRandom(seed,5),1e-13*(.6+.9*ringRandom(seed,6)));
    pgxDust.source[k]=pgxDust.owner[k]=b;pgxDust.seeded[k]=1;pgxDust.cm.set(r.mix,3*k);
    pgxDust.type[k]=r.mix[2]>.5?MAT.ICE:MAT.ROCK;pgxDust.origin[k]=b.shell?.id||0;
    r.tint.toArray(pgxDust.rgb,k*3);sleepRingMember(pgxDust,k,b);
  }
  pgxBins();return r;
}
function ringHashIndex(i){return Math.imul(i+1,0x85ebca6b)}
function ringPerturbers(r){
  const b=r.b,tmp=ringScratch,mu=G*b.m,R0=b.vr;
  let n=0,m=0,warp=0,feed=0;
  r.warpTX=r.warpTY=0;
  for(let i=0;i<B.length;i++){
    const o=B[i];if(o===b||!(o.m>0))continue;
    const p=tmp.p.copy(o.pos).sub(b.pos),d=p.length()/R0,q=o.m/b.m;
    if(d<.01)continue;
    // Differential tidal gradient, rather than acceleration at the host.
    if(n<12&&q*(r.outer/Math.max(.5,d-r.outer))**3>2e-6){
      const k=n++*7;
      r.pert[k]=p.dot(r.x)/R0;r.pert[k+1]=p.dot(r.y)/R0;r.pert[k+2]=p.dot(r.axis)/R0;
      r.pert[k+3]=q;r.pert[k+4]=Math.max(.055,o.vr/R0);
      r.pert[k+5]=tmp.v.copy(o.vel).sub(b.vel).length()/Math.sqrt(mu/R0);
      r.pert[k+6]=d;
    }
    if(o.star||m>=60||o.par!==b&&(d>1.17*r.outer||par(o)!==b))continue;
    const u=tmp.v.copy(o.vel).sub(b.vel),energy=u.lengthSq()/2-G*(b.m+o.m)/(d*R0);
    if(!(energy<0))continue;
    const a=o.rail?.a||-G*(b.m+o.m)/(2*energy*R0),h=tmp.h.crossVectors(p,u);
    if(h.lengthSq()===0)continue;
    h.normalize();if(h.dot(r.axis)<0)h.negate();
    const inc=Math.sqrt(Math.max(0,1-h.dot(r.axis)**2)),hill=a*Math.cbrt(q/3);
    const az=Math.atan2(p.dot(r.y),p.dot(r.x)),strength=q/(a*a*a);
    if(strength*inc>warp){
      warp=strength*inc;
      r.warpAt=pgClamp((2*r.j2/Math.max(1e-12,strength))**.2,1.3,18);
      const z=Math.max(.35,h.dot(r.axis));
      r.warpTX=pgClamp(-h.dot(r.x)/z,-.3,.3);r.warpTY=pgClamp(-h.dot(r.y)/z,-.3,.3);
    }
    if(r.origin==='vent'&&a<6.2&&o.rE>.08&&o.water>.12&&o.T<350){
      const f=pgClamp(o.water*(o.m/Math.max(1e-12,b.m))**.22*2);
      if(f>feed){feed=f;r.feedA=a;r.feedAngle=az}
    }
    // A one-off crossing lacks a stable resonance. The local impulse and
    // tidal field already account for it, without erasing a full annulus.
    if(!o.rail&&d<=r.outer*1.2&&(inc>.11||Math.abs(d-a)>.075*a||o.pgxAim===b))continue;
    // Direct gaps are evaluated at full resolution from the live orbit.
    for(let j=0;j<RING.ratios.length*2&&m<72;j++){
      const ratio=RING.ratios[j>>1]**((j%2?-1:1)*2/3),at=a*ratio;
      if(at<r.inner-.28||at>r.outer+.28)continue;
      const k=(m++)*6;
      r.res[k]=at;r.res[k+1]=pgClamp(.017+.26*hill/(1+(j>>1)*.52),.019,.15);
      const torque=2.2e4*q**(2/3)/(1+(j>>1)*1.3);
      r.res[k+2]=Math.min(.98,1-Math.exp(-torque))*(1-.55*inc);
      r.res[k+3]=az;r.res[k+4]=Math.min(3+(j>>1),7)*(j%2?-1:1);
      r.res[k+5]=inc;
    }
  }
  r.nPert=n;r.nRes=m;r.feed=feed;
}
// A narrow annulus carries its own material coordinates. Keeping the deficit
// in that frame prevents numerical diffusion from filling a gap each step.
// Only rings which have actually been struck allocate this grid.
const breachW=128,breachH=MOB?256:512,breachStep=2/breachW;
function breachField(r){
 const n=breachW*breachH,bytes=new Uint8Array(4*n);
 const tex=new T.DataTexture(bytes,breachH,breachW,T.RGBAFormat);
 tex.magFilter=tex.minFilter=T.LinearFilter;tex.wrapS=T.RepeatWrapping;
 const d=r.breach={tex,bytes,rows:new Map(),last:new Map(),hits:[],time:r.time};
 r.formation.y=1;
 r.b.u.pgxBreach.value=r.visual.pgxBreach.value=tex;
 return d;
}
function clearBreach(r){
 if(r.breach)r.breach.tex.dispose();
 r.breach=null;r.formation.y=0;
 r.b.u.pgxBreach.value=r.visual.pgxBreach.value=null;
}
const strikeP=V3(),strikeV=V3(),strikeJ=V3();
function sweepRing(r,key,x,y,z,vx,vy,vz,radius,mass,h){
 const b=r.b,R=b.vr;
 x-=b.pos.x;y-=b.pos.y;z-=b.pos.z;
 vx-=b.vel.x;vy-=b.vel.y;vz-=b.vel.z;
 const bound=r.outer*(1+r.e)*R+radius;
 if(Math.abs(x)>bound+h*Math.abs(vx)||Math.abs(y)>bound+h*Math.abs(vy)||Math.abs(z)>bound+h*Math.abs(vz))return;
 const p=strikeP.set(x/R,y/R,z/R),v=strikeV.set(vx/R,vy/R,vz/R);
 const z0=p.dot(r.axis),dz=h*v.dot(r.axis),size=radius/R;
 const slab=size+r.extent;
 if(Math.min(z0,z0+dz)>slab||Math.max(z0,z0+dz)<-slab)return;
 // Clip the entire swept sphere to the slab before sampling the chord.
 let lo=0,hi=1;
 if(Math.abs(dz)>1e-14){
   lo=Math.max(0,(-Math.sign(dz)*slab-z0)/dz);
   hi=Math.min(1,( Math.sign(dz)*slab-z0)/dz);
 }
 const px=p.dot(r.x),py=p.dot(r.y),ux=v.dot(r.x),uy=v.dot(r.y),uz=v.dot(r.axis);
 const omega=Math.sqrt(G*b.m/R**3),q=Math.cbrt(mass/b.m);
 const count=Math.min(192,Math.max(1,Math.ceil(h*(hi-lo)*Math.hypot(ux,uy)/Math.max(.018,.45*size))));
 for(let i=0;i<count;i++){
   const t=lo+(hi-lo)*(i+.5)/count,X=px+ux*h*t,Y=py+uy*h*t,Z=z0+t*dz;
   const dist=Math.hypot(X,Y),a=(dist+X*r.geom.x+Y*r.geom.y)/(1-r.e*r.e);
   if(a<r.inner-slab||a>r.outer+slab||dist<.02)continue;
   const orbit=omega/Math.pow(a,1.5);
   const speed=Math.hypot(ux+Y*orbit,uy-X*orbit,uz)/(a*orbit);
   if(speed<.035&&size<.02)continue;
   const depth=Math.sqrt(Math.max(0,1-(Z/slab)**2));
   const width=pgClamp((1.42*size+.94*q+.018)*(.93+.19*Math.min(3,speed)),.048,.86);
   const power=pgClamp(.38+4*size+.24*Math.log1p(speed)+2*q,.25,1)*depth;
   if(power<.045)continue;
   const d=r.breach||breachField(r),az=Math.atan2(Y,X);
   const at=r.time+(r.sweepTime+h*t)*omega,prev=d.last.get(key);
   // A resting contact must not gain energy from a smaller time step.
   if(prev&&at-prev.at<.42&&Math.hypot(X-prev.x,Y-prev.y)<.38*width&&power<prev.power+.17)continue;
   d.last.set(key,{at,x:X,y:Y,power});
   d.hits.push({x:X,y:Y,a,az,width,power,at,sign:Math.sign(uz)});
 }
}
function sweepBodies(h){
 for(let j=0;j<RNG.list.length;j++){
   const r=RNG.list[j];
   if(!r.stable||r.optical<.0001)continue;
   for(let i=0;i<B.length;i++){
     const o=B[i];
     if(o===r.b||o.star||o.rail||o.vr<.004*r.b.vr)continue;
     sweepRing(r,o,o.pos.x,o.pos.y,o.pos.z,o.vel.x,o.vel.y,o.vel.z,o.vr,o.m,h);
   }
 }
}
function cutRing(r,hit){
 const d=r.breach,{a,az,width,power,at}=hit;
 const first=Math.max(0,Math.floor((Math.max(r.inner,a-width)-1)/breachStep));
 const last=Math.min(breachW-1,Math.floor((Math.min(r.outer,a+width)-1)/breachStep));
 for(let j=first;j<=last;j++){
   const rad=1+(j+.5)*breachStep,dr=(rad-a)/width;
   if(Math.abs(dr)>=1)continue;
   let row=d.rows.get(j);
   if(!row){
     row={om:rad**-1.5,depth:new Float32Array(breachH),peak:0};
     d.rows.set(j,row);
   }
   const centre=((az-at*row.om)%pgTau/pgTau+.5)*breachH-.5;
   const span=width*breachH/(pgTau*rad);
   for(let i=Math.floor(centre-span);i<=centre+span+1;i++){
     const dist=Math.sqrt(dr*dr+((i-centre)/span)**2);
     if(dist>=1)continue;
     const k=i&(breachH-1),impulse=power*(1-sstep(.42,1,dist));
     row.depth[k]+=impulse*(1-row.depth[k]);
     row.peak=Math.max(row.peak,row.depth[k]);
   }
 }
 // Transfer the impulse to nearby representatives. Keep their masses and
 // compensate the host's momentum and spin as in the collision worker.
 const b=r.b,reach=width*b.vr;
 const centre=strikeP.copy(b.pos).addScaledVector(r.x,hit.x*b.vr).addScaledVector(r.y,hit.y*b.vr);
 for(const f of [pgxDust,FRG])for(let i=0;i<f.count;i++){
   if(f.owner[i]!==b)continue;
   resolveMember(f,i);
   const k=3*i,p=strikeV.fromArray(f.p,k).sub(centre),dist=p.length()/reach;
   if(dist>1)continue;
   const seed=ringRandom(r.seed,f.id[i]),kick=power*(1-sstep(.12,1,dist));
   const J=strikeJ.copy(p).normalize().addScaledVector(r.axis,.83*(seed-.5)+.47*hit.sign)
     .multiplyScalar(kick*Math.sqrt(G*b.m/(a*b.vr))*(.2+.65*seed));
   if(f.state[i]===CELL.RING||kick>.22)wakeRingMember(f,i);
   f.v[k]+=J.x;f.v[k+1]+=J.y;f.v[k+2]+=J.z;
   b.vel.addScaledVector(J,-f.m[i]/movingMass(b));
   pgx.spin(b).addScaledVector(pgxCross.crossVectors(p.fromArray(f.p,k).sub(b.pos),J),-f.m[i]);

 }
}
function updateBreaches(r){
 const d=r.breach;if(!d)return;
 const elapsed=r.time-d.time;d.time=r.time;
 for(const [key,c] of d.last)if(r.time-c.at>1)d.last.delete(key);
 for(const row of d.rows.values()){
   const decay=Math.exp(-elapsed*row.om*(.038+.026*r.stick));
   row.peak*=decay;
   for(let i=0;i<breachH;i++)row.depth[i]*=decay;
 }
 if(d.hits.length){
   for(const hit of d.hits)cutRing(r,hit);
   d.hits.length=0;r.b.previewRevision=(r.b.previewRevision||0)+1;
   r.impactDirty=true;
 }
 // Bilinear sampling uses the same wrapped polar coordinates for particles,
 // both passes of the volume renderer and shadows on the planet and moons.
 for(const [j,row] of d.rows){
   const offset=j*breachH*4;
   if(row.peak<.004){
     d.rows.delete(j);d.bytes.fill(0,offset,offset+4*breachH);continue;
   }
   const shift=(r.time*row.om%pgTau)*breachH/pgTau,s=Math.floor(shift),w=shift-s;
   for(let i=0;i<breachH;i++){
     const k=(i-s)&(breachH-1);
     const gap=row.depth[k]*(1-w)+row.depth[(k-1)&(breachH-1)]*w;
     d.bytes[offset+4*i]=Math.round(255*gap);
   }
 }
 if(!d.rows.size){clearBreach(r);return}
 d.tex.needsUpdate=true;
}
function breachAt(r,a,phi){
 if(!r.breach||a<1||a>3)return 0;
 const x=(phi/pgTau+.5)*breachH-.5,y=(a-1)/breachStep-.5;
 const i=Math.floor(x),j=Math.floor(y),fx=x-i,fy=y-j;
 const l=i&(breachH-1),h=(i+1)&(breachH-1),d=r.breach.bytes;
 const k=pgClamp(j,0,breachW-1)*breachH,m=pgClamp(j+1,0,breachW-1)*breachH;
 return ((d[4*(k+l)]*(1-fx)+d[4*(k+h)]*fx)*(1-fy)+(d[4*(m+l)]*(1-fx)+d[4*(m+h)]*fx)*fy)/255;
}
function pgxRingShock(b,dir,energy){
  const r=b.pgxRing;
  if(!r||!(energy>0))return;
  const k=(r.events++%4)*8;
  r.shock[k]=dir.dot(r.x);r.shock[k+1]=dir.dot(r.y);r.shock[k+2]=dir.dot(r.axis);
  r.shock[k+3]=pgClamp(.15+Math.sqrt(energy)*1.3,.15,3.8);
  r.shock[k+4]=.35+Math.min(3,energy);
  r.shock[k+5]=0;r.shock[k+6]=1;r.shock[k+7]=0;
}
// Fast kinematics run on every accepted physics step, even when the
// slower collisional grid is waiting for its frame budget.
function syncDrivers(r,dt,initial=false){
 const b=r.b,drivers=r.drivers,gaps=r.gaps;
 const w=initial?1:1-Math.exp(-dt*2.7);
 for(let i=0;i<6;i++)gaps[i].seen=false;
 for(let j=0;j<B.length;j++){
  const m=B[j];
  if(m===b||m.star||m.m>=b.m||m.par!==b&&m.pos.distanceToSquared(b.pos)>9*b.vr*b.vr)continue;
  const p=ringScratch.p.copy(m.pos).sub(b.pos),v=ringScratch.v.copy(m.vel).sub(b.vel);
  const d=p.length()/b.vr,mu=G*(b.m+m.m);
  if(d<1.01||d>4.5)continue;
  const inv=2/d-v.lengthSq()*b.vr/mu;
  const a=m.rail?.a||(inv>0?1/inv:0);
  const hill=a*Math.cbrt(m.m/(3*b.m)),az=wrapOrbit(Math.atan2(p.dot(r.y),p.dot(r.x)));
  const ecc=Math.sqrt(Math.max(0,1-ringScratch.h.crossVectors(p,v).lengthSq()*inv/(b.vr*mu)));
  const height=Math.abs(p.dot(r.axis)/b.vr);
  const tilt=Math.abs(ringScratch.h.dot(r.axis))/Math.max(1.e-25,ringScratch.h.length());
  const crossing=!m.rail&&(ecc>.075||tilt<.994||m.pgxAim===b);
  if(crossing&&height>.27)continue;
  const centre=crossing?d:a;
  if(centre<r.inner-.04||centre>r.outer+.035)continue;
  let slot=-1,empty=-1;
  for(let i=0;i<6;i++){
   if(gaps[i].body===m){slot=i;break}
   if(!gaps[i].body&&empty<0)empty=i;
  }
  if(slot<0)slot=empty;
  if(slot<0)continue;
  const g=gaps[slot],width=pgClamp(hill*(m.name==='Пан'?8.52:m.name==='Дафнис'?4.32:2.9),.00024,.063);
  const mature=initial||!r.seededDrivers;
  if(!g.body){g.body=m;g.a=centre;g.w=width;g.strength=mature?1:0}
  g.seen=true;g.local=crossing;
  const strength=crossing?.46*Math.exp(-height/.07):1;
  g.strength+=(strength-g.strength)*(mature?1:w);
  const move=sstep(width,4*width,Math.abs(centre-g.a));
  g.a+=(centre-g.a)*(crossing?1:1-move+move*w);g.w+=(width-g.w)*w;
  g.phase=az;
 }
 for(let i=0;i<6;i++){
  const g=gaps[i];
  if(!g.seen){
   g.strength*=1-w;
   if(g.strength<.001){g.body=null;g.strength=0}
  }
  drivers[i].set(g.a,g.local?-g.w:g.w,g.phase,g.strength);
 }
 r.seededDrivers=true;
}
function updateKinematics(r,h){
 const b=r.b,delta=h*Math.sqrt(G*b.m/b.vr**3);
 const step=delta/r.inspectRadius**1.5;
 r.time+=delta;
 r.phase=wrapOrbit(r.phase+step);
 r.apsis=wrapOrbit(r.apsis+step*1.5*r.j2/(r.inspectRadius*r.inspectRadius));
 r.geom.x=Math.cos(r.apsis)*r.e;r.geom.y=Math.sin(r.apsis)*r.e;
 const mean=1-sstep(.058,.49,Math.abs(step));
 const k=1-Math.exp(-Math.abs(step)*3.2);
 r.contrast+=(mean-r.contrast)*k;
 r.motion.set(wrapOrbit(r.time),wrapOrbit(r.time+Math.PI),.5-.5*Math.cos(wrapOrbit(r.time)),r.contrast);
 r.hill=hillBoundary(b);
 if(r.hill<r.outer*(1+r.e)||r.strip>0){
   const stress=pgClamp(1-r.hill/(r.outer*(1+r.e)));
   r.strip=Math.min(1,r.strip+step*(.018+.046*stress));
   r.loss=sstep(0,1,r.strip);
   // Release tagged representatives on outward escape paths in small batches.
   const edge=r.outer-(r.outer-r.inner)*r.loss;
   if(r.loss>0&&r.loss-r.lastRelease>.008){
     r.lastRelease=r.loss;
     let released=0;
     for(let i=0;i<nd&&released<7;i++){
       if(pgxDust.owner[i]!==b||!pgxDust.seeded[i])continue;
       resolveMember(pgxDust,i);
       const p=ringScratch.p.fromArray(DP,i*3).sub(b.pos);
       if(p.length()<edge*b.vr)continue;
       const v=ringScratch.v.fromArray(DV,i*3).sub(b.vel);
       wakeRingMember(pgxDust,i);
       const kick=1.14*v.length();
       v.addScaledVector(p.normalize(),kick).add(b.vel).toArray(DV,3*i);
       b.vel.addScaledVector(p,-kick*DM[i]/b.m);released++;
     }
   }
 }
 r.flow.set(r.measured?-1:r.kind,1-r.loss,wrapOrbit(r.phase),ringRandom(r.seed,3)*pgTau);
 r.bounds.z=r.optical*(1-r.loss);
 r.bounds.w=r.kind===6?1+r.phase/pgTau:0;
 r.previous.z=Math.max(0,r.previous.z-step*.95);
 syncDrivers(r,step);
}
function ringModulation(r,a,phi){
 const t=(a-r.inner)/(r.outer-r.inner),f=r.flow,m=r.motion;
 let scale=(1-r.loss)*(1-sstep(f.y-.026,f.y+.018,t)*sstep(0,.035,r.loss));
 const dr=phi-f.z,turn=dr/pgTau,u=turn-Math.round(turn);
 const start=.31*pgClamp(t);
 if(r.measured)return scale*sstep(0,1,r.formation.x);
 scale*=sstep(start,start+.69,r.formation.x);
 if(r.breach){
   const gap=breachAt(r,a,phi),rim=4*gap*(1-gap);
   scale*=(1-sstep(0,.91,gap))*(1+rim*(.23+.18*Math.sin(39*phi+87*a-m.x)));
 }
 if(r.kind===6&&t>.92){
  const arc=3-sstep(.007,.028,Math.abs(u))-sstep(.003,.011,Math.abs(u-.046))-sstep(.005,.015,Math.abs(u+.062));
  scale*=.258+m.w*(.085+2.6*arc-.258);
 }
 if(r.kind===8)scale*=.30+m.w*(1-sstep(.07,.20,Math.abs(u))-.3);
 const om=1/a**1.5;
 const x=phi+f.w-m.x*om,y=phi+f.w-m.y*om;
 const wake=ringPattern(x,t)*m.z+ringPattern(y,t)*(1-m.z);
 scale*=1+m.w*wake*(r.kind===11?.66:r.kind===8?.35:.115);
 for(let j=0;j<6;j++){
  const g=r.gaps[j];
  if(g.strength<.001)continue;
  const offset=a-g.a;
  if(Math.abs(offset)>g.w*6)continue;
  const phase=phi-g.phase,bend=.19*m.w*Math.sin(13*phase+offset*55);
  const q=Math.abs(offset/g.w-bend);
  const amp=g.strength*(g.local?m.w*sstep(.97,.999,Math.cos(phase)):1);
  scale*=1-amp*(1-sstep(.8,1.08,q));
  scale*=1+.22*amp*m.w*Math.exp(-.59*q)*Math.sin(7*phase+q*q);
 }
 return scale;
}
function ringPattern(x,t){
 return .55*Math.sin(4*x+t*7)+.27*Math.cos(11*x-t*14)+.18*Math.sin(21*x+t*27);
}
function ringAdvance(r,dt){
  if(!(dt>0)||!(r.b.m>0))return;
  const b=r.b,h=dt*Math.sqrt(G*b.m/b.vr**3),mid=r.inspectRadius,w=h/mid**1.5;

  r.hill=hillBoundary(b);
  // The host's J2 defines the inner pole. A companion torques the outer annuli.
  ringPerturbers(r);
  const precess=1-Math.exp(-w*.035);
  r.warpX+=(r.warpTX-r.warpX)*precess;r.warpY+=(r.warpTY-r.warpY)*precess;
  const pole=ringScratch.n.copy(pgx.spin(b)).normalize();
  if(!r.measured&&!r.fixed&&(r.origin==='tide'||r.origin==='impact'||r.origin==='capture')){
    if(pole.dot(r.pole)<0)pole.negate();
    r.pole.lerp(pole,precess*.08).normalize();
  }
  pgxRingBasis(r,r.pole);
  let orbitalTau=0;
  if(r.preset)orbitalTau=r.targetTau;
  else if(r.origin==='vent'){
    r.sourceStrength+=(r.feed-r.sourceStrength)*(1-Math.exp(-w*.045));
    orbitalTau=r.targetTau*r.sourceStrength;
    if(r.feedA){
      const a=pgClamp(r.feedA,1.6,4.9);
      r.inner=Math.max(1.12,a-.75);r.outer=Math.min(5.8,a+1.08);r.inspectRadius=a;
    }
  }else if(r.mass>0){
    const area=Math.PI*((r.outer*b.rE*6371000)**2-(r.inner*b.rE*6371000)**2);
    // A resolved silicate stream has less cross section per kg than fine
    // dust. Geometry and optical depth are computed from the same census.
    const sigma=r.measured?9000/(1+60*r.dustMass/r.mass):140;
    orbitalTau=pgClamp(r.mass*PGSC.solarKg/(sigma*area),0,RING.tauMax);
    const a=pgClamp(r.axisSum/r.mass,1.32,4.8),width=pgClamp(Math.sqrt(Math.max(0,r.axis2/r.mass-(r.axisSum/r.mass)**2))*1.6,.19,1.65);
    const spread=1-Math.exp(-w*(.04+Math.min(1,orbitalTau)*.15));
    r.inner+=(Math.max(1.12,a-width)-r.inner)*spread;r.outer+=(Math.min(5.55,a+width)-r.outer)*spread;
    r.inspectRadius=a;
    const fresh=pgClamp((r.mass-(r.lastMass||0))/r.mass);
    if(fresh>.005){
      r.randomE+=(Math.max(.035,r.eSum/r.mass)-r.randomE)*fresh;
      r.inclination+=(Math.max(.045,r.iSum/r.mass)-r.inclination)*fresh;
    }
    if(!r.composed||fresh>.04){
      r.composed=true;
      for(let j=0;j<3;j++)r.mix[j]=r.massMix[j]/r.mass;
      const c=r.mix;r.stick=.32+.76*c[2];r.forward=.25+.42*c[2]+.20*c[1];
      r.slope=2.65+.65*c[2]+.35*c[1];
      ringPalette(r);
    }
    r.estimatedGrains=Math.round(Math.max(1,r.mass*PGSC.solarKg/110));
  }
  r.lastMass=r.mass;
  if(r.origin==='vent')r.optical=orbitalTau;
  else r.optical+=(orbitalTau-r.optical)*(1-Math.exp(-w*.38));
  if(r.measured){
    // No target eccentricity or artificial forcing for debris. The rms
    // opening angle and radial support follow the current particle census.
    r.inclination=r.mass?r.iSum/r.mass:0;r.randomE=r.mass?r.eSum/r.mass:0;
    r.maturity=pgClamp(1-2*r.inclination-r.randomE);
    let lo=-1,hi=0,occupied=0;
    for(let i=0;i<RNG.nr;i++)if(r.hist[i]>0){if(lo<0)lo=i;hi=i}
    for(const m of r.angles)if(m>0)occupied++;
    if(lo>=0){
      r.inner=1+4*Math.max(0,lo-1)/RNG.nr;r.outer=1+4*Math.min(RNG.nr,hi+2)/RNG.nr;
    }
    const progress=sstep(.14,.83,occupied/RNG.na)*r.maturity;
    r.formation.x+=(progress-r.formation.x)*(1-Math.exp(-w*.26));
    r.floor=Math.max(.000008,Math.min(.18,r.inclination*mid));
    r.height=r.floor;
    r.rebuild=true;
  }
  const thicknessRatio=r.inclination*mid/(.12+mid*.045);
  // A vertically dilute cloud collides less often; collisions and phase mixing
  // damp the free eccentricity and inclination, leaving a forced eccentric mode.
  const collision=RING.damping*r.optical/(1+thicknessRatio);
  if(!r.measured){
  r.inclination*=Math.exp(-w*collision*r.stick);
  r.randomE*=Math.exp(-w*collision*.78);
  const diffusivity=.041*r.optical*(.12+.88*r.cohesion);
  const spreadLimit=r.kind===2 ? .93 : 1;
  r.guidingWidth+=(spreadLimit-r.guidingWidth)*(1-Math.exp(-w*diffusivity));
  r.height=r.floor*(1+Math.min(.6,r.inclination*4));
  r.maturity=pgClamp(1-(.72*r.inclination/r.initialI+.28*r.randomE/r.initialE));
  }
  for(let j=0;j<4;j++){
    const k=j*8;if(!r.shock[k+6])continue;
    r.shock[k+7]=r.shock[k+5];r.shock[k+5]+=h*r.shock[k+4];
    if(r.shock[k+7]>7)r.shock[k+6]=0;
  }
  ringCohesion(r,h);ringStress(r);
}
function ringCohesion(r,h){
  const old=r.field,out=r.next,p=r.pert,n=RING.sectors,rad=RING.radial;
  let bonded=0,total=0,maxKick=0;
  for(let j=0;j<rad;j++){
    const a=RING.inner+(j+.5)*RING.span/rad,om=1/a**1.5,step=h*om;
    const shift=(step*n/pgTau)%n,whole=Math.floor(shift),f=shift-whole;
    r.radialPhase[j]=(r.radialPhase[j]+step)%pgTau;
    r.nodePhase[j]=(r.nodePhase[j]-step*1.5*r.j2/(a*a))%pgTau;
    const lane=r.raw[Math.floor((j+.5)*RING.texW/rad)];
    const build=1-Math.exp(-step*RING.stickRate*r.stick*Math.min(2,lane)*(.11+.89*r.maturity));
    const release=Math.exp(-step*.30),cool=Math.exp(-step*.115);
    const lo=j?j-1:j,hi=j<rad-1?j+1:j,diff=.14*(1-Math.exp(-step*.45));
    for(let i=0;i<n;i++){
      const k=(j*n+i)*3,l=(i-whole+n)%n,m=(l+n-1)%n,l0=(j*n+l)*3,m0=(j*n+m)*3;
      let bond=old[l0]*(1-f)+old[m0]*f;
      let kick=old[l0+1]*(1-f)+old[m0+1]*f,heat=(old[l0+2]*(1-f)+old[m0+2]*f)*cool;
      kick=(kick+diff*(old[(lo*n+l)*3+1]+old[(hi*n+l)*3+1]-2*kick))*release;
      if(r.breach&&a>r.inner-.1&&a<r.outer+.1){
        // The cohesion grid is coarser than the impact texture. Cover the
        // cell footprint so thin lanes and oblique cuts still lose bonds.
        let damage=0;
        for(let v=-1;v<=1;v++)for(let u=-1;u<=1;u++)
          damage=Math.max(damage,breachAt(r,pgClamp(a+v*.061,r.inner,r.outer),ringAZ[i]+u*.034));
        bond*=1-damage; kick=Math.max(kick,damage);heat=Math.max(heat,.36*damage*damage);
      }
      if(lane>.001||kick>.002){
        const x=a*ringAX[i],y=a*ringAY[i];
        let stress=0,impulse=0;
        for(let t=0;t<r.nPert;t++){
          const k=t*7;
          if(Math.abs(p[k+6]-a)>7&&p[k+3]<.08)continue;
          const dx=x-p[k],dy=y-p[k+1],d2=dx*dx+dy*dy+p[k+2]**2+p[k+4]**2;
          const gradient=p[k+3]*a*a*a/(d2*Math.sqrt(d2));
          stress+=gradient/(1+.38*p[k+5]);
        }
        for(let t=0;t<4;t++){
          const k=t*8;if(!r.shock[k+6])continue;
          const dx=x-r.shock[k],dy=y-r.shock[k+1],d=Math.sqrt(dx*dx+dy*dy+r.shock[k+2]**2);
          const edge=Math.max(r.shock[k+7]-d,d-r.shock[k+5],0);
          if(edge<.72)impulse+=r.shock[k+3]*Math.exp(-edge*edge/.10)/(1+.18*d*d)
            *smoothImpulse(x*r.shock[k]+y*r.shock[k+1],a);
        }
        const drive=sstep(.009*r.stick,.12*r.stick,stress)+Math.min(1,impulse)*.82;
        bond*=Math.exp(-RING.breakRate*(step*drive+impulse*.27));
        kick=Math.min(1,kick+(1-kick)*(1-Math.exp(-step*drive*1.35-impulse*.22)));
        heat=Math.min(1,heat+impulse*.17+step*Math.max(0,stress-.25)*.21);
        bond+=(1-bond)*build*(1-kick)*(1-Math.min(1,drive));
      }
      out[k]=bond;out[k+1]=kick;out[k+2]=heat;
      bonded+=lane*bond;total+=lane;maxKick=Math.max(maxKick,kick);
    }
  }
  r.field=out;r.next=old;r.cohesion=total?bonded/total:0;r.maxKick=maxKick;
}
function smoothImpulse(dot,a){return .15+.85*sstep(-.28,.72,dot/a)}
// Each row is a prefiltered 1D profile. Explicit levels also work on WebGL 1
// without textureLod or renderable floating point framebuffers.
function initLanes(r){
  const half=R.capabilities.isWebGL2||R.extensions.has('OES_texture_half_float')&&R.extensions.has('OES_texture_half_float_linear');
  const W=RING.width;
  r.bounds=new T.Vector4();
  r.line=new Float32Array(W*4);r.cdf=new Float32Array(W);
  const a=half?new Uint16Array(W*16*4):new Uint8Array(W*16*4);
  r.lanes=new T.DataTexture(a,W,16,T.RGBAFormat,half?T.HalfFloatType:T.UnsignedByteType);
  r.lanes.minFilter=r.lanes.magFilter=T.LinearFilter;
  r.lanes.generateMipmaps=false;
}
function laneAt(r,a,ch){
  const x=((a-r.inner)/(r.outer-r.inner))*RING.width-.5;
  if(x<0||x>=RING.width-1)return 0;
  const i=Math.floor(x),k=4*i+ch;
  return r.line[k]+(r.line[k+4]-r.line[k])*(x-i);
}
function buildLanes(r){
  const W=RING.width,seed=r.seed,rand=i=>ringRandom(seed,i),data=r.line;
  const noise=(x,k)=>{
    const i=Math.floor(x),t=sstep(0,1,x-i);
    return (rand(i+k)*(1-t)+rand(i+k+1)*t)-.5;
  };
  const arc=r.kind===6,classic=r.kind===5,solar=r.fixed&&r.b.name==='Saturn';
  const narrow=r.kind===1||arc||r.kind===7,centres=arc?[.035,.365,.674,.983]:
    [.042,.175+rand(81)*.08,.41,.574,.823+rand(83)*.06,.965];
  const count=arc?4:r.kind===7?2+Math.floor(rand(74)*2):r.b.rE<.55&&!r.fixed?3+Math.floor(rand(77)*2):6;
  const gap=solar?.663:.61+.095*rand(79),end=gap+(solar?.061:.043+.077*rand(80));
  const band=(x,a,b,h)=>sstep(a-h,a+h,x)*(1-sstep(b-h,b+h,x));
  for(let i=0;i<W;i++){
    const t=(i+.5)/W,k=4*i;
    let tau=0,dust=.18,tone=1;
    if(classic){
      // D, C, B, Cassini, A, F. Positions are fractions of the allowed span.
      tau=.033*band(t,.008,.102,.008)+.195*band(t,.102,.337,.002)+
        1.97*band(t,.338,gap,.0011)+.009*band(t,gap,end,.001)+
        .85*band(t,end,solar?.9503:.947,.00048)+.48*band(t,solar?.9959:.989,solar?.9982:.993,.00044);
      tau+=.35*band(t,.163,.17,.0009)+.52*band(t,.225,.227,.0006)+.28*band(t,.26,.28,.001);
      if(t<.338){dust=.74;tone=.68;}
      else if(t<gap){tone=1.04;dust=.075;}
      else if(t<end||t>.947){tone=.89;dust=.98;}
      else {tone=.94;dust=.27;}
      if(!solar)tau*=1-.955*band(t,.877,.887,.0005)-.86*band(t,.923,.925,.00045);
      tau+=.33*band(t,.694,.696,.00042);
    }else if(narrow){
      for(let j=0;j<count;j++){
        const w=r.kind===7?.012+.016*rand(90+j):arc?[.005,.014,.006,.008][j]:.0035+.009*rand(90+j);
        const c=r.kind===7?(j===0?.14:j===count-1?.84:.485):j===count-1&&!arc?.965:centres[j];
        tau+=band(t,c-w,c+w,w*.17)*(arc&&j!==3?.30:.66+.67*rand(100+j));
      }
      dust=arc?.67:.19;
    }else if(r.kind===3){
      tau=.18*band(t,.035,.965,.032)*Math.exp(-2.2*Math.abs(t-.76))+
        .98*band(t,.712,.861,.005);
      dust=1;tone=.93;
    }else if(r.kind===8){
      tau=.88*band(t,.42,.71,.003)+.31*band(t,.13,.164,.002)+1.4*band(t,.811,.87,.001);dust=.56;
    }else if(r.kind===2||r.kind===4){
      tau=band(t,.10,.9,.03)*(.55+.65*band(t,.42,.71,.005));
    }else{
      tau=band(t,.009,.972,.008)*(.105+1.96*band(t,.218,.73,.003)+.84*band(t,.73,.95,.003));
      tau+=.65*band(t,.063,.078,.001)+.52*band(t,.14,.164,.0007)+.33*band(t,.989,.996,.0006);
      if(r.kind===10)tau*=1.43;
      if(r.kind===11)tau*=.82+rand(145)*.16;
      tau*=1.-.81*band(t,.366,.377,.0008)-.93*band(t,.899,.906,.0007);
      tau*=1-.995*band(t,.758,.795,.001);
      tone=.84+.26*sstep(.17,.33,t)-.15*sstep(.65,.72,t);dust=.11+.64*(1-sstep(.13,.31,t));
    }
    const coarse=noise(t*21,900)*.47+noise(t*74,1600)*.32;
    const fine=noise(t*301,2700)*.47+noise(t*1193,5000)*.46+noise(t*3487,7500)*.42;
    const texture=coarse+fine;
    data[k]=tau*Math.max(.09,1+texture);
    data[k+1]=tone*(1+.46*texture);data[k+2]=dust;
  }
  // Random plateaux, opaque threads and empty grooves. Never seed the gaps.
  for(let j=0;j<620;j++){
    const id=14000+j*4,centre=rand(id)*W,w=.53+W*(.00032+.005*rand(id+1)**5);
    const strength=rand(id+2)<.35?.44+rand(id+3)*1.61:-.99*rand(id+3);
    for(let i=Math.max(0,Math.floor(centre-w));i<Math.min(W,centre+w);i++){
      const k=i*4,amount=strength*(1-sstep(.4,1,Math.abs(i-centre)/w));
      data[k]*=1+amount;data[k+1]*=1+.21*amount;
    }
  }
  for(let k=0;k<data.length;k+=4){
    data[k]=pgClamp(data[k]/RING.tauMax);
    const coverage=data[k]>.0001?1:0;
    data[k+1]=coverage*pgClamp(data[k+1]/1.6);data[k+2]*=coverage;data[k+3]=coverage;
  }
  uploadLanes(r);
}
// Conditional density at the sampled radius. Smooth across adjacent cells
// in both dimensions, wrapping in azimuth only. Empty radii remain empty.
function measuredSector(r,a,phi){
  const u=(a-1)*RNG.nr/4-.5,x=Math.floor(u);
  const v=(phi/pgTau+.5)*RNG.na-.5,y=Math.floor(v);
  let local=0,base=0;
  for(let i=Math.max(0,x-1);i<=Math.min(x+2,RNG.nr-1);i++){
    const radial=Math.max(0,1-Math.abs(i-u)/1.6);
    if(!r.hist[i]||!radial)continue;
    for(let j=y-2;j<=y+3;j++){
      const weight=radial*Math.max(0,1-Math.abs(j-v)/2.7)**2;
      base+=weight*r.hist[i];
      local+=weight*r.density[((j+RNG.na)%RNG.na)*RNG.nr+i];
    }
  }
  return base>0?Math.sqrt(local*RNG.na/base):0;
}
function measuredLanes(r){
  const W=RING.width,data=r.line,dust=r.dustMass/Math.max(1e-40,r.mass);
  const bin=4/RNG.nr,span=r.outer-r.inner;
  for(let i=0;i<W;i++){
    const a=r.inner+span*(i+.5)/W,x=(a-1)/bin-.5;
    let m=0;
    for(let j=Math.max(0,Math.floor(x)-1);j<=Math.min(RNG.nr-1,Math.ceil(x)+1);j++)
      m+=r.hist[j]*Math.max(0,1-Math.abs(x-j)/1.35);
    const k=4*i;
    data[k]=pgClamp(m*span/(1.4*bin*Math.max(1e-40,r.mass)*RING.tauMax));
    data[k+1]=.61;data[k+2]=dust;data[k+3]=m>0?1:0;
  }
  uploadLanes(r);
}
function uploadLanes(r){
  const W=RING.width,data=r.line;
  let mass=0;
  for(let i=0;i<W;i++){
    mass+=data[4*i]*(r.inner+(r.outer-r.inner)*(i+.5)/W);
    r.cdf[i]=mass;
  }
  // Average coverage separately to conserve empty space around subpixel strands.
  const row=r.mips||(r.mips=new Float32Array(data.length)),a=r.lanes.image.data,half=a instanceof Uint16Array;
  for(let n=W,j=0;n>=1;n>>=1,j++){
    const src=j?row:data;
    for(let i=0;i<4*n;i++)a[j*4*W+i]=half?T.DataUtils.toHalfFloat(src[i]):Math.round(src[i]*255);
    if(n>1)for(let i=0;i<2*n;i+=4)for(let k=0;k<4;k++)row[i+k]=.5*(src[2*i+k]+src[2*i+k+4]);
  }
  r.lanes.needsUpdate=true;r.rebuild=false;
}
function ringProfile(r,elapsed){
  ringLimits(r);
  if(r.rebuild){if(r.measured)measuredLanes(r);else buildLanes(r)}
  if(r.stamp<0){syncDrivers(r,0,true);updateKinematics(r,0)}
  const W=RING.texW,H=RING.texH,d=r.profile,p=r.res,grid=r.field;
  const damp=1-Math.exp(-elapsed*.20);
  const ec=Math.cos(r.apsis)*r.e,es=Math.sin(r.apsis)*r.e;
  r.geom.set(ec,es,r.extent,r.geom.w);
  for(let i=0;i<W;i++){
    const a=RING.inner+(i+.5)*RING.span/W;
    let gap=0,wave=0;
    for(let j=0;j<r.nRes;j++){
      const k=j*6,u=(a-p[k])/p[k+1];
      if(Math.abs(u)<4.2){
        gap=Math.max(gap,p[k+2]*Math.exp(-u*u*1.25));
        wave=Math.max(wave,p[k+2]*Math.abs(u)*Math.exp(-.6*Math.abs(u)));
      }
    }
    r.clear[i]+=(gap-r.clear[i])*(r.stamp<0?1:damp);r.wave[i]=wave;
    r.base[i]=laneAt(r,a,0)*RING.tauMax;
    // Stripping is applied once, continuously, outside this slower field.
    r.raw[i]=r.optical*r.base[i]*(1-r.clear[i]);
    r.base[i]=1-r.clear[i];
  }
  let maxHeight=r.height,maxWarp=0;
  // Limit the evolving wake field to the occupied interval plus a guard
  // on each side for filtering and the first warped intersection.
  const x0=Math.max(0,Math.floor((r.inner-RING.inner)*W/RING.span)-2);
  const x1=Math.min(W,Math.ceil((r.outer-RING.inner)*W/RING.span)+2);
  if(r.fieldLo!==x0||r.fieldHi!==x1){
    const wasLo=r.fieldLo??0,wasHi=r.fieldHi??W;
    for(let y=0;y<H;y++)for(let x=wasLo;x<wasHi;x++){
      if(x>=x0&&x<x1)continue;
      const i=4*(y*W+x);
      d[i]=d[i+1]=d[i+2]=128;d[i+3]=0;
    }
    r.fieldLo=x0;r.fieldHi=x1;
  }
  for(let y=0;y<H;y++){
    const phi=((y+.5)/H-.5)*pgTau,cs=Math.cos(phi),sn=Math.sin(phi),azCell=Math.floor(y*RING.sectors/H);
    for(let x=x0;x<x1;x++){
      const a=RING.inner+(x+.5)*RING.span/W,j=pgClamp((a-RING.inner)*RING.radial/RING.span,0,RING.radial-1)|0;
      const k=(j*RING.sectors+azCell)*3,l=(y*W+x)*4;
      const bond=grid[k],kick=grid[k+1],heat=grid[k+2];
      const wake=r.contrast*Math.sin((phi-r.radialPhase[j])*9+a*11);
      const stream=1+r.contrast*(1-r.maturity)*(.27*Math.cos(phi-r.radialPhase[j]+r.nodePhase[j])+
        .095*Math.sin(2*phi-r.radialPhase[j]*2));
      let resonance=0,bend=0;
      if(r.wave[x]>.013)for(let g=0;g<r.nRes;g++){
        const s=g*6,u=(a-p[s])/p[s+1];
        if(Math.abs(u)>4.2)continue;
        const ph=(phi-p[s+3])*p[s+4]-u*Math.abs(u)*.72;
        const amp=p[s+2]*Math.abs(u)*Math.exp(-Math.abs(u)*.86);
        resonance+=r.contrast*amp*Math.cos(ph);bend+=r.contrast*amp*p[s+5]*Math.sin(ph);
      }
      const local=r.origin==='vent'&&r.feed ? .32*Math.cos(phi-r.feedAngle)*Math.exp(-2*(a-r.feedA)**2) : 0;
      // The evolving N-body field modulates the static, high-resolution lanes.
      const measured=r.measured?measuredSector(r,a,phi):0;
      const density=r.measured?measured:r.base[x]*(.74+.26*stream)*Math.max(.06,1+.11*bond*wake-.61*kick+.18*kick*Math.sin(6*phi+12*a)+.46*resonance+local);
      const height=r.height*(.94+.08*a/r.inspectRadius+.16*kick);
      const laplace=1/(1+(r.warpAt/a)**5);
      const z=RING.warpRange*Math.tanh((r.kind===9?.68*(a-r.inner)*Math.sin(phi-r.phase):0)+5*a*laplace*(r.warpX*cs+r.warpY*sn)+.5*bend+.18*kick*Math.sin(3*phi+12*a));
      d[l]=Math.round(128*pgClamp(density,0,1.99));
      d[l+1]=Math.min(255,Math.round(128*height/r.floor));
      d[l+2]=128+Math.round(127*z/RING.warpRange);
      d[l+3]=Math.round(255*heat);
      if(d[l]>1){maxHeight=Math.max(maxHeight,height);maxWarp=Math.max(maxWarp,Math.min(RING.warpRange,Math.abs(z)))}
    }
  }
  r.extent=2*maxHeight+maxWarp;
  r.geom.z=r.extent;
  r.bounds.set(r.inner,1/(r.outer-r.inner),r.optical*(1-r.loss),r.kind===6?1+r.phase/pgTau:0);
  r.tex.needsUpdate=true;
}
function pgxUnring(b,drop){
  const r=b.pgxRing;
  if(r){
    const j=RNG.list.indexOf(r);if(j>=0)RNG.list.splice(j,1);
    for(const f of [pgxDust,FRG])for(let i=f.count-1;i>=0;i--)if(f.owner[i]===b){
      if(f.state[i]===CELL.RING)wakeRingMember(f,i);
      if(drop)pgxDelete(f,i);else f.owner[i]=null;
    }
    clearBreach(r);S.remove(r.rear);r.rear.material.dispose();S.remove(r.mesh);r.mesh.material.dispose();r.tex.dispose();r.lanes.dispose();b.u.pgxLanes.value=0;b.u.pgxRing.value.w=0;b.u.pgxDensity.value=0;b.pgxRing=null;
    if(ringFocus===r)ringFocus=null;
  }
  if(b.rmesh){b.mesh.remove(b.rmesh);b.rmesh.geometry.dispose();b.rmesh.material.dispose();b.rmesh=null}
  b.sr=0;
}
function pgxBins(){
  for(let i=0;i<RNG.list.length;i++){
    const r=RNG.list[i];r.awake=false;r.count=0;r.spread=0;r.radiusSum=0;r.density.fill(0);
    if(r.measured){r.hist.fill(0);r.angles.fill(0);r.dustMass=0}
    r.mass=r.axisSum=r.axis2=r.eSum=r.iSum=0;r.massMix.fill(0);
  }
  if(!RNG.list.length)return;
  pgxBinPool(pgxDust);pgxBinPool(FRG);
}
function pgxBinPool(f){
  for(let i=0;i<f.count;i++){
    const b=f.owner[i];
    if(!b||f.state[i]===CELL.CLUMP)continue;
    if(f.state[i]===CELL.RING){
      if(f.seeded[i]){b.pgxRing.count++;continue}
      resolveMember(f,i);
    }
    const r=b.pgxRing,p=pgxRingP.fromArray(f.p,i*3).sub(b.pos),u=pgxRingV.fromArray(f.v,i*3).sub(b.vel),
      a=p.length()/b.vr;
    if(r?.suspended)continue;
    if(!r||a>7||a>2&&u.lengthSq()*a*b.vr>2.25*G*b.m){wakeRingMember(f,i);continue}
    if(!f.seeded[i]&&a>=1.05){
      const mu=G*b.m,energy=u.lengthSq()/2-mu/(a*b.vr);
      if(energy<0){
        const h=ringScratch.h.crossVectors(p,u),ar=-mu/(2*energy*b.vr),mass=f.m[i];
        if(ar<6.2&&ar>(r.measured?1.02:1.08)){
          const e=Math.sqrt(Math.max(0,1-h.lengthSq()/(mu*ar*b.vr)));
          const inc=Math.sqrt(Math.max(0,1-(h.dot(r.axis)/Math.max(1e-20,h.length()))**2));
          if((!r.measured||r.formation.x>.68&&f.arc[i]>FRACTURE.orbitArc)&&f.state[i]===CELL.ACTIVE&&e<.09&&inc<.05&&ar*(1-e)>1.04&&
            f.age[i]*Math.sqrt(mu/((ar*b.vr)**3))>SLEEP.settle/(1+.3*simClock.pressure))sleepRingMember(f,i,b);
          r.mass+=mass;r.axisSum+=mass*ar;r.axis2+=mass*ar*ar;
          r.eSum+=mass*e;r.iSum+=mass*inc;
          for(let j=0;j<3;j++)r.massMix[j]+=mass*f.cm[3*i+j];
        }
      }
    }
    if(f.state[i]===CELL.ACTIVE)r.awake=true;
    const angle=Math.atan2(p.dot(r.y),p.dot(r.x))/pgTau+.5,
      row=Math.min(RNG.na-1,Math.floor(angle*RNG.na)),
      col=Math.floor((a-1)*RNG.nr/4);
    if(col<0||col>=RNG.nr){f.bin[i]=-1;continue}
    const k=f.bin[i]=row*RNG.nr+col;
    if(r.measured){
      r.hist[col]+=f.m[i];r.angles[row]+=f.m[i];if(f.dust)r.dustMass+=f.m[i];
    }
    const weight=r.measured?f.m[i]:Math.sqrt(f.size[i]);
    r.count++;r.spread+=Math.abs(p.dot(r.axis))/b.vr;r.radiusSum+=a;r.density[k]+=weight;
  }
}
// Pure impulse kernel also runs on a pair of transferred Float64 snapshots.
// Coordinates are in the ring plane. Positions stay authoritative on the main thread.
function pgxRingKernel(a,n,h){
  for(let j=0;j<n;j+=16){
    const x=a[j],y=a[j+1],z=a[j+2],vx=a[j+3],vy=a[j+4],vz=a[j+5],
      r=Math.sqrt(x*x+y*y)||1e-12,v=Math.sqrt(a[j+6]/r),om=v/r,tau=a[j+7],
      s=a[j+8],grad=a[j+9],f=1-Math.exp(-h*om*tau*1.6/Math.sqrt(s)),
      noise=Math.sin(a[j+10]*54.71+a[j+11]*om*3),
      diff=.012*grad+.005*noise/Math.sqrt(s)+.002*(1-s),
      radial=(vx*x+vy*y)/r,tangent=(vy*x-vx*y)/r,
      dr=f*(v*diff-radial),du=f*.55*(v*(1+diff*.42)-tangent);
    a[j+12]=(x*dr-y*du)/r;a[j+13]=(y*dr+x*du)/r;
    a[j+14]=-f*(vz+om*z*.45);
  }
}
function pgxRingBuffer(){
  return {a:new Float64Array((MAXD+FRG.n)*16),owner:new Float64Array(MAXD+FRG.n),n:0,h:0};
}
RNG.buffers=[pgxRingBuffer(),pgxRingBuffer()];
function pgxFill(f,q){
  const a=q.a;
  for(let i=0;i<f.count;i++){
    const b=f.owner[i],k=f.bin[i];if(!b||k<0||!b.pgxRing||f.state[i]!==CELL.ACTIVE)continue;
    const r=b.pgxRing;
    if(r.measured||r.suspended)continue;
    const p=pgxRingP.fromArray(f.p,i*3).sub(b.pos),v=pgxRingV.fromArray(f.v,i*3).sub(b.vel),
      j=q.n,d=r.density,row=k%RNG.nr;
    a[j]=p.dot(r.x);a[j+1]=p.dot(r.y);a[j+2]=p.dot(r.axis);
    a[j+3]=v.dot(r.x);a[j+4]=v.dot(r.y);a[j+5]=v.dot(r.axis);
    const cellR=pgClamp(Math.floor((p.length()/b.vr-1)*RING.radial/RING.span),0,RING.radial-1);
    const cellA=Math.floor(((Math.atan2(a[j+1],a[j])/pgTau+.5)*RING.sectors))%RING.sectors;
    const kick=r.field[(cellR*RING.sectors+cellA)*3+1];
    a[j+6]=G*b.m;
    const gap=r.breach?breachAt(r,p.length()/b.vr,Math.atan2(a[j+1],a[j])):0;
    a[j+7]=pgClamp(.07+.15*d[k]+.33*r.optical,.055,1)*(1-.68*kick)*(1-.95*gap);
    a[j+8]=f.size[i];
    a[j+9]=Math.tanh(((row?d[k-1]:0)-(row<RNG.nr-1?d[k+1]:0))*.4);
    q.owner[j>>4]=r.generation;
    a[j+10]=f.id[i];a[j+11]=f.age[i];a[j+15]=f.dust?i:i+MAXD;q.n+=16;
  }
}
function pgxApplyRing(q){
  const a=q.a;
  for(let j=0;j<q.n;j+=16){
    const f=a[j+15]<MAXD?pgxDust:FRG,i=a[j+15]%MAXD,b=f.owner[i];
    if(!b||f.state[i]!==CELL.ACTIVE||i>=f.count||a[j+10]!==f.id[i]||!b.pgxRing||b.pgxRing.suspended||q.owner[j>>4]!==b.pgxRing.generation)continue;
    const r=b.pgxRing,k=i*3,imp=pgxRingJ.copy(r.x).multiplyScalar(a[j+12])
      .addScaledVector(r.y,a[j+13]).addScaledVector(r.axis,a[j+14]);
    f.v[k]+=imp.x;f.v[k+1]+=imp.y;f.v[k+2]+=imp.z;
    b.vel.addScaledVector(imp,-f.m[i]/movingMass(b));
    pgx.spin(b).addScaledVector(pgxCross.crossVectors(pgxRingP.fromArray(f.p,k).sub(b.pos),imp),-f.m[i]);
  }
}
function pgxStopWorker(){
  if(RNG.worker)RNG.worker.terminate();
  RNG.worker=null;RNG.pending=null;RNG.ready=null;RNG.carry=0;RNG.skip=0;
  for(let i=0;i<2;i++)if(!RNG.buffers[i].a.length)RNG.buffers[i]=pgxRingBuffer();
}
function pgxStartWorker(){
  if(!pgx.worker||!PGK.worker||typeof Worker==='undefined'||!URL.createObjectURL)return;
  try{
    const code=pgxRingKernel.toString()+'\nonmessage=e=>{const q=e.data,t=performance.now();pgxRingKernel(q.a,q.n,q.h);q.ms=performance.now()-t;postMessage(q,[q.a.buffer,q.owner.buffer])}';
    const url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));
    try{RNG.worker=new Worker(url)}finally{URL.revokeObjectURL(url)}
    const worker=RNG.worker;
    RNG.worker.onmessage=e=>{
      if(worker!==RNG.worker||RNG.pending===null)return;
      pgx.stats.worker=e.data.ms;pgx.stats.workerFrames++;
      RNG.ready=RNG.buffers[RNG.pending]=e.data;RNG.pending=null;
    };
    RNG.worker.onerror=RNG.worker.onmessageerror=()=>{
      if(worker!==RNG.worker)return;
      const owed=RNG.carry+(RNG.pending===null?0:RNG.buffers[RNG.pending].h);
      pgxStopWorker();RNG.carry=owed;pgx.worker=false;
    };
  }catch(e){pgx.worker=false}
}
function pgxRings(h,async){
  if(!RNG.list.length||!(h>0))return;
  for(let i=RNG.list.length-1;i>=0;i--){
    const r=RNG.list[i];
    r.due+=h;updateKinematics(r,h);r.sweepTime=0;updateBreaches(r);
    if(r.strip>=1||r.measured&&r.stamp>=0&&!r.count&&!r.awake){
      // All remaining representatives keep their mass when the disk dissolves.
      pgxUnring(r.b,false);
    }
  }
  if(!RNG.list.length)return;
  // Skip expensive rebuilds when the previous ring update consumed its budget.
  if(async&&RNG.skip>0){RNG.skip--;RNG.carry+=h;return}
  const start=performance.now();
  if(RNG.ready){pgxApplyRing(RNG.ready);RNG.ready=null}
  let moving=false;
  for(let j=0;j<RNG.list.length;j++){
    const r=RNG.list[j];
    if(r.awake||r.count!==r.sleeping||r.natural&&!r.preset){moving=true;break}
  }
  if(moving){pgxBins();RNG.carry+=h}
  // Spread field rebuilds across frames. The elapsed simulation time is carried
  // through the scheduler, including frames skipped by the impulse worker.
  const length=RNG.list.length;
  const budget=async?Math.min(length,MOB||performance.now()>=frameWork.end?1:2):length;
  for(let i=0;i<budget;i++){
    const r=RNG.list[(RNG.fieldCursor||0)%length];
    RNG.fieldCursor=((RNG.fieldCursor||0)+1)%length;
    const visible=r.mesh.visible||sel===r.b;
    const interval=visible?(MOB?4:3):(MOB?23:16);
    if(async&&!r.impactDirty&&r.stamp>=0&&fc-r.stamp<interval&&r.events===r.lastEvent)continue;
    r.impactDirty=false;
    const elapsed=r.due;
    r.due=0;r.stamp=fc;r.lastEvent=r.events;
    ringAdvance(r,elapsed);
    ringProfile(r,elapsed*Math.sqrt(G*r.b.m/r.b.vr**3)/r.inspectRadius**1.5);
  }
  if(!moving||RNG.pending!==null)return;

  const slot=RNG.cursor^=1,q=RNG.buffers[slot];
  q.n=0;q.h=RNG.carry;RNG.carry=0;pgxFill(pgxDust,q);pgxFill(FRG,q);
  if(async&&q.n>16*320&&!RNG.worker)pgxStartWorker();
  if(async&&RNG.worker&&q.n>16*320){
    try{RNG.pending=slot;RNG.worker.postMessage(q,[q.a.buffer,q.owner.buffer])}
    catch(e){pgxStopWorker();pgx.worker=false;if(q.a.length){pgxRingKernel(q.a,q.n,q.h);pgxApplyRing(q)}}
  }else{pgxRingKernel(q.a,q.n,q.h);pgxApplyRing(q)}
  for(let j=0;j<RNG.list.length;j++){
    const b=RNG.list[j].b;if(b.pgxAxis)pgx.rotate(b);
  }
  pgx.stats.rings+=performance.now()-start;
  if(async)RNG.skip=pgx.stats.rings>4?2:pgx.stats.rings>2?1:0;
}
function pgxCool(f,dt){
  if(!(dt>0))return;
  for(let i=0;i<f.count;i++){
    if(f.state[i]===CELL.RING&&f.seeded[i])continue;
    const k=i*3;let flux=0;
    for(let j=0;j<SR.length;j++){
      const s=SR[j],x=s.pos.x-f.p[k],y=s.pos.y-f.p[k+1],z=s.pos.z-f.p[k+2];
      flux+=stellarFlux(s,x*x+y*y+z*z);
    }
    const eq=Math.max(3,255*Math.sqrt(Math.sqrt(flux))),t=f.T[i],
      rate=Math.min(50,8*(t+eq)*(t*t+eq*eq)/(eq**3)),
      // Optical-depth / thermal reservoir approximation for massive stream packets.
      inertia=f.origin[i]&&!f.seeded[i]?(f.dust?.018:.09)*Math.max(.15,f.size[i]):f.owner[i]&&f.owner[i].pgxRing?.origin!=='tool'?3e7*Math.sqrt(f.size[i]):f.dust?1:15;
    f.T[i]=eq+(t-eq)*Math.exp(-dt*rate/inertia);
  }
}
