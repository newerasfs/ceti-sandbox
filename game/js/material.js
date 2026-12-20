// Fixed Lagrangian columns. Radius is measured in scene units. Store V/(4π/3)
// so adding/subtracting parcels only requires one cube root per transaction.
// BOUND coordinates are local to the rotating column. ACTIVE coordinates add
// radial displacement and velocity to the column's integrated 3D pos and vel.
const CELL={BOUND:0,ACTIVE:1,CLUMP:2,RING:3};
const MAT={ROCK:0,ICE:1,METAL:2,LIQUID:3,
  melt:[1520,273,1810,273],cp:[910,2070,790,4180],
  bounce:[.28,.46,.54,.035],friction:[.47,.14,.29,.71],strength:[1,.44,1.9,.13]};
const LAYERS=4,materialColour=new T.Color(),materialDir=V3(),materialArm=V3(),
  materialKick=V3(),materialSpin=V3(),materialPoint=V3(),materialAxis=V3(),materialTangent=V3();
let worldSerial=0;
function makeMaterial(b){
  const s=b.shell,n=s.t.n,N=LAYERS*n;
  const g=s.grid={mass:new Float64Array(N),volume:new Float64Array(N),temperature:new Float64Array(N),
    integrity:new Float64Array(N).fill(1),height:new Float64Array(N),speed:new Float64Array(N),
    state:new Uint8Array(N),type:new Uint8Array(N),melt:new Float64Array(N),strength:new Float64Array(N),
    rgb:new Float32Array(3*N),mix:new Float64Array(3*N),initial:new Float64Array(N),
    damage:new Float64Array(n),pool:new Float64Array(n),subsidence:new Float64Array(n),
    provenance:new Uint32Array(N),foreign:new Float64Array(N),massSum:0,volumeSum:0};
  s.id=++worldSerial;s.version=1;s.painted=-1;s.volume=b.vr**3;s.total=b.m;s.core=0;
  let sum=0;
  for(let i=0;i<n;i++)sum+=s.t.area[i];
  const giant=b.kind==='ice'||b.kind==='gas',base=SOLAR_MAPS[b.name]?.base;
  for(let i=0;i<n;i++){
    const c=s.cells[i],w=s.t.area[i]/sum,pg=b.pg,j=pg?pgSample(b,c.n):-1;
    c.id=i;c.cohesion=1;c.scar=0;c.lost=0;c.hot=0;
    const wet=giant?.54:b.kind==='ocean'?.11:pg&&!pg.ty[j]&&b.water>0?.018:0;
    const core=giant?.035:.18,mantle=1-core-(giant?.21:.07)-wet;
    const temp=Math.max(3,pg?pg.T[j]:b.T);
    for(let d=0;d<LAYERS;d++){
      const k=4*i+d,q=3*k;
      const frac=d===0?core:d===1?mantle:d===2?1-core-mantle-wet:wet;
      g.volume[k]=g.initial[k]=Math.max(0,frac)*w*s.volume;
      const type=g.type[k]=d===0?MAT.METAL:d===3?(temp>273?MAT.LIQUID:MAT.ICE):MAT.ROCK;
      g.temperature[k]=d<2?Math.max(temp,(d?1580:3880)*pgClamp(b.rE,.08,1.35)):temp;
      const density=d===0?8.7:d===1?4.3:d===2?2.85:1;
      g.massSum+=g.mass[k]=density*g.volume[k];
      g.provenance[k]=s.id;
      if(d===2&&pg){
        for(let l=0;l<3;l++)g.mix[q+l]=pg.cm[j*3+l];
      }else if(d===1){g.mix[q]=.87;g.mix[q+1]=.13}
      else g.mix[q+(d===0?1:d===3?2:0)]=1;
      if(d===0)materialColour.setRGB(.52,.46,.41);
      if(d===1)materialColour.setRGB(.28,.155,.087);
      if(d===2||giant){
        if(base)materialColour.set(base);
        else materialColour.copy(b.u.c1.value).lerp(b.u.c2.value,.5+.48*Math.sin(i*42.1+b.sd));
      }
      if(d===3&&!giant)materialColour.setHex(type===MAT.ICE?0xb7d4e4:0x225683);
      materialColour.toArray(g.rgb,q);
      phaseCell(g,k);
    }
  }
  const scale=b.m/g.massSum;
  for(let k=0;k<N;k++)g.mass[k]*=scale;
  updateColumns(b);
}
function phaseCell(g,k){
  const t=g.temperature[k],type=g.type[k];
  g.melt[k]=sstep(MAT.melt[type]-40,MAT.melt[type]+80,t);
  if(type===MAT.ICE||type===MAT.LIQUID)g.type[k]=t>273?MAT.LIQUID:MAT.ICE;
  g.strength[k]=MAT.strength[g.type[k]]*g.integrity[k]*(1-.77*g.melt[k]);
}
function topLayer(g,i){
  let k=i*4+3;
  while(k>i*4&&!g.mass[k])k--;
  return k;
}
function updateColumns(b){
  const s=b.shell,g=s.grid;s.dirty=false;
  let core=0,I=0,m=0,V=0;
  for(let i=0;i<s.cells.length;i++){
    const c=s.cells[i],k=topLayer(g,i);
    c.mass=k%4||b.pgxBreak?g.mass[k]:0;
    core+=g.mass[4*i];
    let radius3=0;
    for(let d=0;d<4;d++){
      const l=i*4+d;
      const inner=radius3;radius3+=g.volume[l]*4*Math.PI/s.t.area[i];
      const r=Math.cbrt(radius3),a=Math.cbrt(inner);
      I+=g.mass[l]*(r*r+a*a)*.3333333333333333;
      m+=g.mass[l];V+=g.volume[l];
    }
  }
  s.core=core;s.total=g.massSum=m;s.volume=g.volumeSum=V;
  s.inertia=Math.max(.15*b.m*b.vr*b.vr,I);s.version++;
}
function syncMaterial(b){
  const s=b.shell;if(!s)return;
  const V=b.vr**3;
  if(Math.abs(s.total-b.m)<b.m*1e-12&&Math.abs(s.volume-V)<V*1e-12)return;
  const g=s.grid,km=b.m/s.total,kv=V/s.volume;
  for(let i=0;i<g.mass.length;i++){
    g.mass[i]*=km;g.foreign[i]*=km;g.volume[i]*=kv;g.initial[i]*=kv;
  }
  updateColumns(b);
}
function mixParcel(g,k,m,volume,t,cm,rgb,j,origin){
  const f=m/(m+g.mass[k]);
  g.temperature[k]+=(t-g.temperature[k])*f;
  for(let d=0;d<3;d++){
    const a=3*k+d;
    g.mix[a]+=(cm[j+d]-g.mix[a])*f;
    if(rgb)g.rgb[a]+=(rgb[j+d]-g.rgb[a])*f;
  }
  if(origin!==g.provenance[k])g.foreign[k]+=m;
  g.mass[k]+=m;g.volume[k]+=volume;g.initial[k]+=volume;
  g.integrity[k]+=(.72-g.integrity[k])*f;phaseCell(g,k);
}
// Integrate a positive flux across the contact hemisphere. Normalising
// within each stratum preserves exactly the transferred mass. Saturated
// cells are drained first, then the remaining flux is renormalised.
function flowMaterial(e,part){
  const a=e.sm,b=e.big,src=a.shell.grid,dst=b.shell?.grid;
  let left=a.m*part,V=0;
  for(let d=3;d>=0&&left>0;d--){
    let available=0;
    for(let k=d;k<src.mass.length;k+=4)available+=src.mass[k];
    if(!available)continue;
    const axis=loc(a,materialDir.copy(b.pos).sub(a.pos).normalize(),materialDir);
    let needed=part===1?available:Math.min(left,available);
    for(const c of a.shell.cells){
      const k=c.id*4+d;
      c.flux=.17+Math.max(0,c.n.dot(axis))**2*(1+src.gradient[k]);
    }
    while(needed>available*1e-14){
      let norm=0,used=0;
      for(const c of a.shell.cells)norm+=c.flux*src.mass[4*c.id+d];
      if(!(norm>0))break;
      for(let k=d;k<src.mass.length;k+=4){
        const c=a.shell.cells[k>>2];
        const f=part===1?1:Math.min(1,c.flux*needed/norm),m=src.mass[k]*f;
        if(!m)continue;
        const v=src.volume[k]*f;
        if(dst){
          // Reproject into the rotating receiver at the actual contact.
          const dir=wld(a,c.n,materialArm).multiplyScalar(a.vr).add(a.pos).sub(b.pos).normalize();
          const index=pgNearest(b.shell.t,loc(b,dir,dir))*4+d;
          mixParcel(dst,index,m,v,src.temperature[k],src.mix,src.rgb,3*k,src.provenance[k]);
        }
        src.mass[k]-=m;src.foreign[k]*=1-f;src.volume[k]-=v;V+=v;used+=m;
      }
      if(!used)break;
      needed-=used;left-=used;
    }
  }
  return V;
}
function addFallback(b,f,i,p,speed){
  const s=b.shell,g=s.grid,dir=loc(b,materialDir.copy(p).sub(b.pos).normalize(),materialDir);
  const a=pgNearest(s.t,dir),k=4*a+(f.type[i]===MAT.ICE||f.type[i]===MAT.LIQUID?3:2);
  if(!s.active&&!s.cooling)s.tau=b.vr/pgx.escape(b);
  s.residual=s.cooling=true;
  const m=f.m[i],V=f.r[i]**3;
  mixParcel(g,k,m,V,f.T[i],f.cm,f.origin[i]?f.rgb:null,i*3,f.origin[i]);
  g.temperature[k]+=Math.min(8000,.5*m/g.mass[k]*(speed*PGSC.kmPerSec*1000)**2/MAT.cp[g.type[k]]);
  g.temperature[k]=Math.min(TMAX,g.temperature[k]);phaseCell(g,k);g.pool[a]+=V;
  s.cells[a].mass=g.mass[topLayer(g,a)];s.cells[a].hot=pgClamp((g.temperature[k]-620)/1630);
  s.total+=m;s.volume+=V;s.inertia+=m*b.vr*b.vr*2/3;s.version++;
  g.massSum=s.total;g.volumeSum=s.volume;
}
function thermalPulse(b,axis,joules,width){
  if(!(joules>0)||b.star)return;
  const s=b.shell,g=s.grid,seed=pgNearest(s.t,axis),inv=2/Math.max(.00001,width*width);
  let weight=0;
  for(let i=0;i<s.cells.length;i++){
    const c=s.cells[i],w=i===seed?1:Math.exp((c.n.dot(axis)-1)*inv);
    c.flux=w<1e-6?0:w;weight+=c.flux;
  }
  for(let i=0;i<s.cells.length;i++){
    const c=s.cells[i];if(!c.flux)continue;
    const k=topLayer(g,i);if(!g.mass[k])continue;
    const energy=joules*c.flux/weight,dT=energy/(pgx.kg(g.mass[k])*MAT.cp[g.type[k]]);
    // After surface vaporisation, advect the remaining heat into deeper layers.
    const delta=Math.min(Math.max(0,TMAX-g.temperature[k]),dT);
    g.temperature[k]+=delta;
    let excess=(dT-delta)*g.mass[k]*MAT.cp[g.type[k]];
    for(let lower=k-1;lower>=i*4&&excess>0;lower--){
      if(!g.mass[lower])continue;
      const capacity=g.mass[lower]*MAT.cp[g.type[lower]];
      const inc=Math.max(0,Math.min(TMAX-g.temperature[lower],excess/capacity));
      g.temperature[lower]+=inc;excess-=inc*capacity;phaseCell(g,lower);
    }
    s.vaporEnergy=(s.vaporEnergy||0)+pgx.kg(excess);
    g.integrity[k]*=Math.exp(-delta/(1700*MAT.strength[g.type[k]]));
    phaseCell(g,k);c.hot=Math.max(c.hot,pgClamp((g.temperature[k]-620)/1630));
    if(b.pg){
      const j=pgSample(b,c.n);
      pgHeat(b,j,delta);
    }
  }
  s.version++;
}
// Resolve support and viscous drainage on disturbed columns only. Advect
// actual molten volume, so levelling does not create silicate or water.
function relaxMaterial(b,dt){
  const s=b.shell,g=s.grid;
  let redistributed=false;
  for(let i=0;i<s.cells.length;i++){
    const c=s.cells[i],active=c.load+c.tide+c.peak+c.scar>.0001||c.hot>.001||c.free||s.focus===i;
    let support=0;
    const surface=topLayer(g,i);
    for(let k=i*4;k<=surface;k++){
      if(!g.mass[k])continue;
      const strength=g.integrity[k],d=k%4;
      if(!active&&g.state[k]===CELL.BOUND)continue;
      g.state[k]=active?CELL.ACTIVE:CELL.BOUND;
      const equilibrium=d<2?Math.max(b.T,(d?1580:3880)*pgClamp(b.rE,.08,1.35)):b.T;
      g.temperature[k]+=(equilibrium-g.temperature[k])*(1-Math.exp(-dt*(d<2?.003:.125)));
      g.integrity[k]=pgClamp(strength+dt*(.009*g.melt[k]-.12*c.load/(1+surface-k)));
      phaseCell(g,k);
      g.speed[k]+=dt*(32*(-support-g.height[k])-9*g.speed[k]-.32*c.load/(1+surface-k));
      g.height[k]+=dt*g.speed[k];
      if(d) support+=.045*(1-strength)*(.4+.6*g.melt[k]);
    }
    const hot=g.temperature[surface];
    c.hot=active?pgClamp((hot-620)/1630):0;
    g.subsidence[i]=pgClamp(g.height[surface]-.06*g.damage[i],-.16,.015);
    if(!active||!g.melt[surface]||surface%4<2||!g.mass[surface])continue;
    let low=i;
    for(let j=s.t.off[i];j<s.t.off[i+1];j++){
      const z=s.t.to[j];
      if(g.subsidence[z]<g.subsidence[low])low=z;
    }
    const f=Math.min(.01,dt*g.melt[surface]*(g.subsidence[i]-g.subsidence[low]));
    if(f<1e-7)continue;
    const k=low*4+surface%4,v=g.volume[surface]*f,m=g.mass[surface]*f;
    mixParcel(g,k,m,v,hot,g.mix,g.rgb,3*surface,g.provenance[surface]);
    g.volume[surface]-=v;g.mass[surface]-=m;g.foreign[surface]*=1-f;
    g.pool[low]+=v;g.damage[low]*=1-f*4;redistributed=true;
  }
  if(redistributed)updateColumns(b);
  s.version++;
}
function materialView(b){
  const s=b.shell;if(!s||s.active)return;
  const g=s.grid,i=b.pgPx>innerHeight*.45?pgNearest(s.t,loc(b,materialDir.copy(C.position).sub(b.pos).normalize(),materialDir)):-1;
  if(i>=0&&simClock.dt>0){
    // Integrate the visible surface patch in the column's radial frame.
    // The critically damped solution stays bounded for arbitrarily long frames.
    const k=topLayer(g,i),cell=b.pg?pgSample(b,s.cells[i].n):-1;
    const goal=cell>=0?b.pg.dh[cell]/Math.max(1e-12,PGSC.radius(b)):0;
    const x=g.height[k]-goal,v=g.speed[k],u=Math.min(60,simClock.dt*pgx.escape(b)/b.vr),f=Math.exp(-u);
    g.height[k]=goal+(x+(v+x)*u)*f;g.speed[k]=(v-(v+x)*u)*f;
    if(cell>=0&&!s.cooling)g.temperature[k]=b.pg.T[cell];
    phaseCell(g,k);
  }
  if(i===s.focus)return;
  if(s.focus>=0)g.state.fill(CELL.BOUND,s.focus*4,s.focus*4+4);
  s.focus=i;
  if(i>=0){
    const k=topLayer(g,i);
    if(b.pg&&!s.cooling)g.temperature[k]=b.pg.T[pgSample(b,s.cells[i].n)];
    g.state[k]=CELL.ACTIVE;phaseCell(g,k);
  }
}
// Promote part or all of one parcel. Debit both recoil and lever-arm spin.
// Pool saturation coarsens the parcel representation, never deletes mass.
function emitMaterial(b,c,k,m,p,v,fine=false){
  const s=b.shell,g=s.grid,portion=m/g.mass[k],volume=g.volume[k]*portion;
  sampleMaterial(b,c,k);
  const spin=materialSpin.copy(pgx.spin(b)).multiplyScalar((m/b.m)**(5/3));
  const q=3*k;
  for(let d=0;d<3;d++)shellComp[d]=g.mix[q+d];
  const packet=pgxPacket(b,p,v,m,g.temperature[k],shellComp,!fine,null,0,spin,
    Math.cbrt(volume),g,k);
  pgx.transfer(b,-m,p,v,spin);
  g.mass[k]-=m;g.volume[k]-=volume;g.foreign[k]*=1-portion;
  if(portion===1)g.state[k]=CELL.BOUND;
  g.damage[c.id]=pgClamp(g.damage[c.id]+portion);
  c.scar=Math.max(c.scar,Math.min(1,.15+portion));c.lost+=m;
  pgx.resize(b,Math.cbrt(Math.max(0,s.volume-volume))/PGSC.auPerEarth);
  // One full reduction after the substep. Keep transaction totals current
  // between samples, including the inherited moment of inertia.
  s.volume=g.volumeSum=s.volume-volume;s.total=g.massSum=b.m;
  s.inertia=Math.max(.15*b.m*b.vr*b.vr,s.inertia-m*b.vr*b.vr*2/3);
  c.mass=g.mass[topLayer(g,c.id)];s.dirty=true;
  return packet;
}
// Read a CPU atlas texel on promotion. The procedural atlas stores climate
// weights, so it selects the body's own palette instead of raw mask RGB.
function sampleMaterial(b,c,k){
  const g=b.shell.grid,a=b.atlas?.grid;
  if(!a||k%4<2||g.foreign[k]>0)return;
  const n=c.n,w=a.w,x=Math.floor((.5+Math.atan2(-n.z,n.x)/pgTau)*w)%w,
    y=pgClamp(Math.floor((.5-Math.asin(pgClamp(n.y,-1,1))/Math.PI)*w*.5),0,w/2-1),index=4*(y*w+x);
  if(a.real){
    for(let i=0;i<3;i++)g.rgb[3*k+i]=a.paint[index+i]/255;
  }else if(k%4===2){
    materialColour.copy(b.u.c1.value).lerp(b.u.c2.value,a.paint[index]/255)
      .lerp(b.u.c3.value,a.paint[index+1]/255).toArray(g.rgb,3*k);
  }
}
function coolScars(b,h){
  const s=b.shell,g=s.grid;
  if(!s.residual||s.active||!s.cooling)return;
  let warm=false;
  const f=1-Math.exp(-h/(8*s.tau));
  for(let i=0;i<s.cells.length;i++){
    const c=s.cells[i],k=topLayer(g,i);
    g.temperature[k]+=(b.T-g.temperature[k])*f;
    phaseCell(g,k);
    c.hot=pgClamp((g.temperature[k]-620)/1630);
    if(Math.abs(b.T-g.temperature[k])>1)warm=true;
  }
  s.cooling=warm;s.version++;
}
