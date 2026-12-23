/*P:6G*/ // Reuse origin-relative scene coordinates and the existing HDR composer.
const pgxColor=new T.Color();
const packetCache={version:-1,eye:V3(),height:0};
function uploadPackets(attr,n){
  if(n<=0)return;
  attr.updateRange.offset=0;attr.updateRange.count=n*attr.itemSize;attr.needsUpdate=true;
}
function packetColour(f,i){
  const k=3*i,t=f.T[i];
  if(!f.origin[i])return pgxBlack(t,f.cm[k+2]);
  const hot=sstep(670,1220,t),y=sstep(1130,2700,t),white=sstep(2200,4800,t);
  return pgxColor.fromArray(f.rgb,k).multiplyScalar(1-hot).setRGB(
    pgxColor.r+hot*(1+1.1*y),pgxColor.g+hot*(.074+.82*y),pgxColor.b+hot*(.012+.13*y+.81*white));
}
function pgxBlack(T,ice){
  const hot=sstep(670,1220,T),y=sstep(1130,2700,T),white=sstep(2200,4800,T);
  return pgxColor.setRGB(.39+ice*.49,.36+ice*.54,.33+ice*.63)
    .multiplyScalar(1-hot).addScalar(.04).setRGB(
      pgxColor.r+hot*(1+1.1*y),pgxColor.g+hot*(.074+.82*y),pgxColor.b+hot*(.012+.13*y+.81*white));
}
// A conservative box only launches rays. Fragment depth comes from the
// physical intersection, including when the camera is inside the box.
const ringVolumeVS=`
uniform vec3 eye;
uniform mat3 ringToView;
uniform vec4 ringGeom,slab;
uniform float planetRadius;
varying vec3 boundary;
void main(){
  float pad=(length(eye)+slab.w)*slab.z*2.2;
  boundary=position*vec3(slab.ww+.002,ringGeom.z+pad);
  gl_Position=projectionMatrix*vec4(ringToView*(boundary-eye)*planetRadius,1.);
}`;
const ringVolumeFS=`
${spaceDepthGL}
${eclipseGL}
uniform mat3 ringBasis;
${airPathGL}
uniform float rearPass,jovian;
uniform vec3 airHue;
uniform vec2 airState;
uniform vec3 eye,solar,tint;
uniform vec4 ringGeom,slab,sky;
uniform sampler2D profile;
uniform float planetRadius,limb,starWidth,forwardG,quality,seed,lit;
uniform mat4 projectionMatrix;
uniform mat3 ringToView;
varying vec3 boundary;
${ringFieldGL}
float hashLane(float x){
 vec3 h=fract(vec3(x)*vec3(.1031,.11369,.13787));
 h+=dot(h,h.yzx+19.19);
 return fract((h.x+h.y)*h.z);
}
float groove(float x,float w){
 float f=fract(x);
 return (mix(hashLane(floor(x)),hashLane(floor(x)+1.),f*f*(3.-2.*f))-.5)*(1.-smoothstep(.31,1.14,w));
}
float inShadow(vec3 p,float px){
 float along=-dot(p,solar);
 float pen=length(vec2(starWidth*max(0.,along),1.42*px))+.014+.022*max(0.,along);
 float miss=length(p+solar*along);
 float umbra=smoothstep(limb-pen,limb+pen,miss);
 float sun=mix(1.,mix(umbra,smoothstep(limb-pen*2.7,limb+pen*2.7,miss),.22),smoothstep(0.,.04,along));
 return sun;
}
vec3 limitRing(vec3 c){
 float peak=max(.0001,max(c.r,max(c.g,c.b)));
 float knee=.54;
 return c*(min(peak,knee)+.195*(1.-exp(-max(0.,peak-knee)/.195)))/peak;
}
void main(){
 vec3 ray=normalize(boundary-eye);
 float dz=ray.z,az=abs(dz),pixel=max(1.e-7,length(fwidth(ray))*.65);
 float safe=(dz<0.?-1.:1.)*max(1.e-8,az);
 float plane=-eye.z/safe;
 float lo=max(sky.w,slab.y*.114);
 float k=max(1.e-7,dot(ray.xy,ray.xy));
 float mid=-dot(eye.xy,ray.xy)/k;
 vec2 closest=eye.xy+mid*ray.xy;
 float disc=slab.w*slab.w-dot(closest,closest);
 float chord=sqrt(max(0.,disc)/k);
 float t=clamp(plane,lo,max(lo,length(boundary-eye)));
 vec4 field=sampleRing(profile,eye.xy+t*ray.xy,ringGeom.xy);
 t=(ringZ(field)-eye.z)/safe;
 if(ringGeom.z>slab.x*3.&&az<.16&&t>lo&&t<mid+chord){
   field=sampleRing(profile,eye.xy+t*ray.xy,ringGeom.xy);
   t=(ringZ(field)-eye.z)/safe;
 }
 // At a plane crossing the centre ray can miss a metre-scale slab.
 // Integrate its projected core against a pixel cone, inside the annulus.
 float grazing=1.-smoothstep(.34*pixel,1.7*pixel,az);
 float localH=slab.x*field.g*(255./128.);
 float nearEdge=1.-smoothstep(localH,localH*3.+pixel*slab.y,abs(eye.z-ringZ(field)));
 float edge=max(grazing,nearEdge*(1.-smoothstep(.48*pixel,1.65*pixel,az)));
 float edgeWeight=0.;
 if(edge>.001){
   float guide=pgxBounds.x+.56/pgxBounds.y;
   float side=sqrt(max(0.,guide*guide-dot(closest,closest))/k);
   float path=mid-side;
   if(path<lo)path=mid+side;
   if(path<lo)path=min(mid+chord,slab.y*2.);
   float width=max(.0000001,pixel*abs(path));
   edgeWeight=edge*(1.-smoothstep(localH*.45,1.54*width+localH,abs(eye.z+dz*path)));
   if(t<lo||t>mid+chord||edge>.5)t=path;
 }
 vec3 p=eye+t*ray;
 float a=ringA(p.xy,ringGeom.xy);
 float fw=fwidth(a);
 float px=t*pixel;
 if(t<=lo||disc<0.||t>mid+chord+.001||t<mid-chord-.001)discard;
 field=sampleRing(profile,p.xy,ringGeom.xy);
 localH=slab.x*field.g*(255./128.);
 float residual=abs(p.z-ringZ(field));
 float cover=1.-smoothstep(localH,2.*localH+px*.75,residual);
 if(edge>.5)cover=edgeWeight;
 if(cover<.001)discard;
 // Analytic ray/sphere clipping supplements normal depth testing on terrain.
 float along=-dot(eye,ray);
 // A ray from outside the annulus meets the host shells either entirely
 // before or entirely after the ring. Route it to exactly one pass.
 bool behind=t>=along;
 if(behind!=(rearPass>.5))discard;
 vec3 foot=eye+along*ray;
 float hit=limb*limb-dot(foot,foot);
 if(along>0.&&hit>0.&&t>along-sqrt(hit))discard;
 float beam=min(.45,px/max(.004,az));
 float w=min(fw,beam+px);
 vec4 lane=radial(p.xy,a,w,field);
 if(edgeWeight>.001){
   // A narrow chord may cross several isolated lanes even if its midpoint is empty.
   vec4 avg=radial(p.xy,pgxBounds.x+.5/pgxBounds.y,2./pgxBounds.y,field);
   lane=mix(lane,avg,edgeWeight);
 }
 if(lane.a*lane.r<.00015)discard;
 float detail=0.;
 if(pgxFlow.x>=0.&&w<.00013){
   detail=.36*groove(a*8701.+seed,w*8701.)+.27*groove(a*26419.+seed,w*26419.);
   ${MOB?'':'if(quality>.55)detail+=.24*groove(a*93719.+seed,w*93719.);'}
 }
 float grain=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
 float tau=min(RING_TAU,lane.r*(1.+detail));
 float m=clamp(dot(ray,solar),-1.,1.),s=abs(solar.z);
 float transmission=exp(-min(14.,tau/max(.042,az)));
 float alpha=(1.-transmission)*lane.a;
 alpha=mix(alpha,1.-exp(-min(2.,tau*lane.a*4.)),edgeWeight);
 // Geometric slab path is limited by the distance to the outer cylinder.
 float halfPath=localH/max(.000001,az);
 float clipped=max(0.,min(halfPath,mid+chord-t)-max(-halfPath,max(lo,mid-chord)-t));
 float fraction=mix(min(1.,clipped/max(2.*halfPath,1.e-9)),1.,edgeWeight);
 float resolved=max(.62*slab.y,min(1.32*slab.y,slab.y*.0014/pixel));
 float fade=smoothstep(.22,1.,t/resolved);
 alpha*=fraction*cover*mix(fade,1.,edgeWeight);
 if(alpha<.001)discard;
 float eclipseTransmission=uncovered(ringBasis*p);
 float light=inShadow(p,max(px,min(.012,w*.42)))*lit;
 float dust=lane.b;
 float forward=exp(-21.*(1.-m))*.51+exp(-165.*(1.-m))*.49;
 float opposition=exp(-48.*(1.+m));
 float unlit=1.-smoothstep(-.006,.006,-dz*solar.z);
 float grazingSun=1.-smoothstep(.02,.42,s);
 float diffuse=(.73+.24*sqrt(s))*(1.-.19*grazingSun*(1.-exp(-tau)));
 float bounce=.195+.97*exp(-tau/(.36+s));
 float phase=diffuse*mix(1.,bounce,unlit)+.23*opposition;
 phase+=forward*(.35+forwardG+1.54*dust)*exp(-tau*1.18);
 float zone=clamp((a-pgxBounds.x)*pgxBounds.y,0.,1.);
 float warm=.10*groove(zone*29.+seed,w*pgxBounds.y*29.)+.054*groove(zone*104.,w*pgxBounds.y*104.);
 vec3 mineral=mix(vec3(.88,.9,.95),vec3(1.02,1.,.98),smoothstep(.13,.41,zone));
 mineral*=mix(vec3(1.),vec3(1.04,1.,.90),smoothstep(.63,.78,zone));
 mineral+=vec3(.56,-.11,-.94)*warm;
 if(pgxFlow.x<0.)mineral=vec3(1.);
 vec3 base=tint*mineral*lane.g*mix(vec3(1.),vec3(.92,.916,.96),dust*.58);
 float arcLight=(pgxFlow.x==6.&&zone>.92)?.14*light:0.;
 vec3 rgb=base*(.043+arcLight+light*phase+.048*dust*forward)*(1.+detail*.29+grain*.049);
 rgb+=field.a*vec3(.48,.102,.018);
 if(behind&&airState.x>.001){
   float day=smoothstep(-.19,.33,dot(normalize(eye),solar));
   vec3 tr=airTransmission(eye,ray,airState.y,airState.x,airHue,day);
   // AF2 applies the grey term via alpha, leaving only spectral extinction here.
   rgb*=tr/max(.00001,max(tr.r,max(tr.g,tr.b)));
   float local=1.-smoothstep(1.,airState.y,length(eye));
   rgb=mix(rgb,vec3(.69,.78,.88)*(.38+.55*lane.g)*(.22+.78*light),.69*day*local);
   // Earthshine and multiply scattered light make the dark side visible
   // from below, with the eclipse term still suppressing unilluminated lanes.
   rgb*=1.+.23*(1.-day)*local;
   rgb+=base*light*(1.-day)*local*.105;
 }
 #if __VERSION__ >= 300 || defined(GL_EXT_frag_depth)
   vec4 clip=projectionMatrix*vec4(ringToView*(ray*t)*planetRadius,1.);
   gl_FragDepthEXT=spaceDepth(clip.w);
 #endif
 if(jovian>.5){
   float visibility=max(1.-smoothstep(.015,.23,az),sqrt(forward));
   alpha*=mix(.025,.55,visibility)*(1.-smoothstep(8.,45.,length(eye)));
   rgb*=.42;
 }
 gl_FragColor=vec4(limitRing(rgb*eclipseTransmission),alpha);
}`;
let ringProxy;
function kineticUniforms(){
 return {pgxFormation:{value:new T.Vector2()},pgxBreach:{value:null},pgxMotion:{value:new T.Vector4()},pgxFlow:{value:new T.Vector4()},pgxPrevious:{value:new T.Vector4()},
   pgxDrivers:{value:Array.from({length:6},()=>new T.Vector4())}};
}
function bindKinematics(u,r){
 u.pgxFormation.value=r.formation;u.pgxBreach.value=r.breach?.tex||null;
 u.pgxMotion.value=r.motion;u.pgxFlow.value=r.flow;u.pgxDrivers.value=r.drivers;u.pgxPrevious.value=r.previous;
}
function pgxRingShadow(r,deferProfile){
  const b=r.b;
  initLanes(r);
  b.u.pgxLanes.value=r.lanes;
  r.profile=new Uint8Array(RING.texW*RING.texH*4);
  const tex=r.tex=new T.DataTexture(r.profile,RING.texW,RING.texH,T.RGBAFormat);
  tex.magFilter=tex.minFilter=T.LinearFilter;
  tex.wrapT=T.RepeatWrapping;
  r.geom=new T.Vector4(0,0,r.extent,0);
  b.u.pgxRing.value.set(r.axis.x,r.axis.y,r.axis.z,0);
  b.u.pgxDensity.value=tex;b.u.pgxRingGeom.value.copy(r.geom);
  const u=r.visual={...kineticUniforms(),jovian:{value:+(b.name==='Jupiter'&&r.fixed)},rearPass:{value:0},airState:{value:new T.Vector2()},airHue:b.u.ac,pgxLanes:{value:r.lanes},pgxBounds:{value:r.bounds},
    slab:{value:new T.Vector4()},sky:{value:new T.Vector4()},profile:{value:tex},ringGeom:{value:r.geom},eye:{value:V3()},solar:{value:V3()},
    ringToView:{value:new T.Matrix3()},tint:{value:r.tint},ringBasis:{value:new T.Matrix3()},
    shadowCount:b.u.shadowCount,shadowSun:b.u.shadowSun,shadowBody:b.u.shadowBody,shadowShare:b.u.shadowShare,
    planetRadius:{value:b.vr},limb:{value:1},starWidth:{value:.017},forwardG:{value:r.forward},
    quality:{value:1},seed:{value:pgTau*ringRandom(r.seed,22)},lit:{value:1}};
  bindKinematics(u,r);bindKinematics(b.u,r);
  if(!ringProxy)ringProxy=new T.BoxGeometry(2,2,2);
  const material=spaceMaterial({uniforms:u,transparent:true,side:T.BackSide,depthWrite:false,
    extensions:{fragDepth:true,derivatives:true},vertexShader:ringVolumeVS,fragmentShader:ringVolumeFS});
  r.mesh=new T.Mesh(ringProxy,material);
  r.mesh.frustumCulled=false;r.mesh.visible=false;
  r.mesh.renderOrder=4;S.add(r.mesh);
  const rear=spaceMaterial({uniforms:{...u,rearPass:{value:1}},transparent:true,side:T.BackSide,
    depthTest:true,depthWrite:false,extensions:{fragDepth:true,derivatives:true},vertexShader:ringVolumeVS,fragmentShader:ringVolumeFS});
  r.rear=new T.Mesh(ringProxy,rear);
  r.rear.frustumCulled=false;r.rear.visible=false;r.rear.renderOrder=.55;S.add(r.rear);
  if(!deferProfile)ringProfile(r,0);
}
function ringLocal(r,p,out){return out.set(p.dot(r.x),p.dot(r.y),p.dot(r.axis))}
function pgxUpdateRingShadow(r,preview=null){
  const b=r.b,u=r.visual,q=preview||ringDraw;
  if(r.lastM!==b.m||r.lastR!==b.rE||r.lastAir!==b.ahv||Math.abs(r.lastScale-ringEnvelope(b))>1.e-5||r.lastAtm!==!!b.atm){
    r.lastAtm=!!b.atm;
    ringProfile(r,0);
  }
  if(r.kind===6)r.bounds.w=1+r.phase/pgTau;
  b.u.pgxBounds.value.copy(r.bounds);
  const active=r.stable&&!r.suspended&&r.optical>.0001&&r.strip<1;
  b.u.pgxRing.value.set(r.axis.x,r.axis.y,r.axis.z,+active);
  const star=ringDraw.star;
  r.geom.w=star?pgClamp(star.vr/Math.max(star.vr,b.pos.distanceTo(star.pos)),.00001,.48):.013;
  b.u.pgxRingGeom.value.copy(r.geom);
  r.spinRate=Math.sqrt(G*b.m/b.vr**3);
  const distance=preview?q.fromHost.length():q.fromHost.copy(C.position).sub(b.pos).length();
  const outer=r.outer*(1+r.e)+.015;
  const radius=b.vr*Math.hypot(outer,r.extent);
  q.p.copy(b.pos).sub(C.position).applyMatrix3(q.view);
  const inView=active&&(preview!==null||(radius*q.focal/Math.max(radius,distance)>.45&&ringInView(q.p,radius)));
  r.mesh.visible=r.rear.visible=inView;
  if(!inView)return false;
  // Within the hole every possible intersection is beyond closest approach.
  // Leave the active flag on the mesh for picking and particle bookkeeping.
  r.mesh.material.visible=distance>=b.vr*(r.inner*(1-r.e)-.004);
  r.mesh.position.copy(b.pos);r.rear.position.copy(b.pos);
  ringLocal(r,q.fromHost,u.eye.value).multiplyScalar(1/b.vr);
  const x=q.bx.copy(r.x).applyMatrix3(q.view),y=q.by.copy(r.y).applyMatrix3(q.view),z=q.bz.copy(r.axis).applyMatrix3(q.view);
  u.ringToView.value.set(x.x,y.x,z.x,x.y,y.y,z.y,x.z,y.z,z.z);
  ringLocal(r,b.u.uL.value,u.solar.value);
  u.starWidth.value=r.geom.w;
  const near=ringReach(r);
  u.slab.value.set(r.floor,near,1/(q.focal*q.dpr),r.outer*(1+r.e));
  const inside=!preview&&vm==='surf'&&sel===b;
  const day=inside?sstep(-.18,.35,C.up.dot(b.u.uL.value)):0;
  const haze=inside?Math.min(1,Math.pow(Math.max(0,b.atm),.3))*Math.exp(-ringSurfaceAltitude/(.03*b.rE*PGSC.earthKm)):0;
  u.sky.value.set(day*haze,haze,+inside,(preview?preview.camera:C).near/b.vr);

  u.lit.value=SR.length?1:.22;
  u.ringBasis.value.set(r.x.x,r.y.x,r.axis.x,r.x.y,r.y.y,r.axis.y,r.x.z,r.y.z,r.axis.z);
  u.planetRadius.value=b.vr;u.limb.value=b.pg?.974:.998;u.forwardG.value=r.forward;
  u.quality.value=q.quality;u.tint.value=r.tint;
  return true;
}
function ringInView(p,size){
  const depth=-p.z,m=ringDraw.projection;
  return depth+size>=C.near&&depth-size<=C.far&&
    Math.abs(m[0]*p.x+m[8]*p.z)<=depth*1.025+size*(m[0]+1.25)&&
    Math.abs(m[5]*p.y+m[9]*p.z)<=depth*1.025+size*(m[5]+1.25);
}
const ringDraw={dotCount:0,view:new T.Matrix3(),fromHost:V3(),light:V3(),
  p:V3(),eyeRay:V3(),bx:V3(),by:V3(),bz:V3(),beam:V3(),cell:V3(),local:V3(),direction:V3(),
  color:new T.Color(),projection:null,quality:1,avg:17,ownAvg:1};
function pgxRingBatch(){
  const geo=new T.BufferGeometry(),attributes=[];
  for(const [name,size] of [['position',3],['tint',3],['shape',4],['beam',3]]){
    const a=new T.BufferAttribute(new Float32Array(RING.dotCap*size),size);
    geo.setAttribute(name,a.setUsage(T.DynamicDrawUsage));attributes.push(a);
  }
  const mat=spaceMaterial({transparent:true,depthWrite:false,
    vertexShader:`
      attribute vec3 tint,beam;
      attribute vec4 shape;
      varying vec3 color,light;
      varying float spin,opacity;
      void main(){
        color=tint;light=beam;spin=shape.y;opacity=shape.w;
        gl_Position=projectionMatrix*vec4(position,1.);gl_PointSize=shape.x;
      }`,
    fragmentShader:`
      ${thermalGL}
      varying vec3 color,light;
      varying float spin,opacity;
      void main(){
        vec2 uv=2.*gl_PointCoord-1.;
        float s=sin(spin),c=cos(spin);
        uv=mat2(c,s,-s,c)*uv;uv.y*=1.17;
        float d=dot(uv,uv);
        if(d>.98)discard;
        vec3 norm=vec3(uv.x,-uv.y,sqrt(max(0.,1.-d)));
        vec3 grain=microSurface(color,norm,vec3(0.,0.,1.),light,.71,.05);
        gl_FragColor=vec4(grain+.21*color,opacity*(1.-smoothstep(.19,.98,d)));
      }`
  });
  const object=new T.Points(geo,mat);
  object.frustumCulled=false;object.visible=false;object.renderOrder=.1;S.add(object);
  return {object,geo,attributes,count:0,center:attributes[0].array,
    color:attributes[1].array,shape:attributes[2].array,light:attributes[3].array};
}
function pgxPrepareRingDraw(){
  const q=ringDraw;
  if(!q.batches){q.dots=pgxRingBatch();q.batches=[q.dots]}
  C.updateMatrixWorld();
  q.view.setFromMatrix4(C.matrixWorldInverse);
  q.projection=C.projectionMatrix.elements;
  q.focal=q.projection[5]*innerHeight*.5;
  q.dpr=R.getPixelRatio();q.dotCount=0;q.star=mainStar();
  q.avg+=.035*(Math.min(65,pgStats.frame||17)-q.avg);
  const goal=Math.min(1,1.4-q.avg/66,1.23-q.ownAvg/14);
  if(!paused)q.quality+=.045*(Math.max(MOB?.40:.51,goal)-q.quality);
  q.dotBudget=Math.floor(RING.dotCap*q.quality);
  for(const batch of q.batches)batch.count=0;
}
function ringBlob(out,p,size,color,light,az,tilt,opacity){
  const i=out.count++,k=3*i,j=4*i;
  p.toArray(out.center,k);color.toArray(out.color,k);light.toArray(out.light,k);
  out.shape[j]=size;out.shape[j+1]=wrapOrbit(az);out.shape[j+2]=wrapOrbit(tilt);out.shape[j+3]=opacity;
}
function ringEmit(p,size,color,light,az,tilt,opacity,pointSize){
  const q=ringDraw,depth=-p.z;if(!ringInView(p,size)||depth<=0)return;
  const diameter=size*2*q.focal/Math.max(C.near,depth);
  if(q.dotCount<q.dotBudget&&opacity>.021){
    const px=Math.min(4.3,Math.max(diameter,pointSize)*q.dpr);
    ringBlob(q.dots,p,px,color,light,az,tilt,opacity);q.dotCount++;
  }
}
function pgxDrawRingParticle(f,i,b){
  if(f.seeded[i]&&b.pgxRing.preset)return; // resolved by the local LOD
  const r=b.pgxRing,q=ringDraw,k=3*i,id=f.id[i],seed=ringRandom(r.seed,id),seed2=ringRandom(r.seed,id+912);
  const p=q.p.fromArray(f.p,k).sub(C.position).applyMatrix3(q.view),distance=p.length()/b.vr;
  const opacity=sstep(0,1,r.formation.x)*(1-sstep(28,220,distance)*.88);
  if(opacity<.023)return;
  const size=f.dust?b.vr*(.00014+.0038*seed**4):Math.min(f.r[i],b.vr*.08);
  const rel=q.fromHost.fromArray(f.p,k).sub(b.pos),solar=b.u.uL.value;
  const along=Math.max(0,-rel.dot(solar));
  const beam=.095+.905*sstep(.96,1.065,rel.addScaledVector(solar,along).length()/b.vr);
  const direct=b.u.shadowCount.value&&ringDraw.star?visibleStar(ringDraw.star,grainPoint.fromArray(f.p,k),b):1;
  const c=packetColour(f,i).multiplyScalar(beam*direct*(.78+.45*seed2));
  q.light.copy(solar).applyMatrix3(q.view);
  ringEmit(p,size,c,q.light,seed*pgTau+f.age[i]*r.spinRate*(.3+.5*seed2),
    seed2*pgTau+f.age[i]*r.spinRate*.23,opacity,1.55);
}
function ringSample(r,a,phi,out){
  const W=RING.texW,H=RING.texH,d=r.profile;
  const x=(a-RING.inner)*W/RING.span-.5,y=(phi/pgTau+.5)*H-.5;
  const ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy;
  const k=(((iy%H+H)%H)*W+pgClamp(ix,0,W-1))*4;
  const l=((((iy+1)%H+H)%H)*W+pgClamp(ix,0,W-1))*4;
  const dx=ix===pgClamp(ix,0,W-2)?4:0;
  for(let i=0;i<4;i++)out[i]=(d[k+i]*(1-fx)+d[k+dx+i]*fx)*(1-fy)+(d[l+i]*(1-fx)+d[l+dx+i]*fx)*fy;
  let tau=laneAt(r,a,0)*RING.tauMax*r.optical*out[0]/128;
  tau*=ringModulation(r,a,phi);
  out[0]=255*pgClamp(tau/RING.tauMax);
}
const ringGrainSample=new Float64Array(4);
const ringSpecimenSample=new Float64Array(4),ringSpecimenPos=V3();
function ringSpecimen(r,out){
  const a=r.focusA;
  const orbit=(r.time-r.focusEpoch)/a**1.5,phi=(orbit+r.focusPhi)%pgTau;
  const az=Math.atan2(Math.sin(phi),Math.cos(phi));
  ringSample(r,a,az,ringSpecimenSample);
  const f=ringSpecimenSample,radius=a*(1-r.e**2)/(1+r.e*Math.cos(phi-r.apsis));
  return out.set(radius*Math.cos(phi),radius*Math.sin(phi),(f[2]-128)/127*RING.warpRange+
    f[1]/128*r.floor*.37*Math.sin(phi+r.apsis));
}
function ringDrawSpecimens(r){
  if(!r.focusA||ringFocus!==r)return;
  const q=ringDraw,b=r.b,u=r.visual,eye=u.eye.value,bkm=b.rE*PGSC.earthKm,reach=RING.specimenReachKm/bkm;
  const center=ringSpecimen(r,ringSpecimenPos),distance=q.p.copy(center).sub(eye).length();
  if(distance>reach)return;
  const phi=Math.atan2(center.y,center.x),c=Math.cos(phi),s=Math.sin(phi),a=r.focusA;
  const phase=(r.time-r.focusEpoch)/a**1.5;
  const radial=pgClamp(Math.floor((a-1)*RING.radial/RING.span),0,RING.radial-1);
  const sector=Math.floor((phi/pgTau+.5)*RING.sectors)%RING.sectors;
  const state=(radial*RING.sectors+sector)*3,bond=r.field[state],kick=r.field[state+1];
  const abundance=sstep(0,.27,ringSpecimenSample[0]/255);
  const solar=u.solar.value,m=u.ringToView.value;
  q.light.copy(solar).applyMatrix3(m);
  const falloff=1-sstep(reach*.56,reach,distance);
  for(let i=0;i<RING.specimenCount;i++){
    const seed=r.seed^ringHashIndex(i+100000),rank=ringRandom(seed,0);
    if(i&&rank>abundance+.21)continue;
    const orbit=phase+pgTau*ringRandom(seed,1);
    const stretch=(1-.64*bond)*(1+1.5*kick);
    const dr=i?(ringRandom(seed,2)-.5)*.51*reach*stretch:0;
    const de=i?(ringRandom(seed,3)-.5)*.023*reach*(1+2*kick):0;
    const dy=i?(ringRandom(seed,4)-.5)*.95*reach*stretch-
      pgClamp(phase*dr*1.5,-reach,reach)*(1-bond):0;
    const zKick=i?(ringRandom(seed,5)-.5)*r.floor*(1+kick):0;
    const p=q.local.copy(center);
    p.x+=c*(dr+de*Math.cos(orbit))-s*(dy-2*de*Math.sin(orbit));
    p.y+=s*(dr+de*Math.cos(orbit))+c*(dy-2*de*Math.sin(orbit));
    p.z+=zKick*Math.sin(orbit-r.nodePhase[radial]);
    const rel=q.p.copy(p).sub(eye).applyMatrix3(m).multiplyScalar(b.vr);
    const radialA=(Math.hypot(p.x,p.y)+p.x*r.geom.x+p.y*r.geom.y)/(1-r.e*r.e);
    ringSample(r,radialA,Math.atan2(p.y,p.x),ringGrainSample);
    const tau=ringGrainSample[0]*RING.tauMax/255;
    if(tau<.006)continue;
    const lit=ringChunkLight(r,p,tau)*1.6*laneAt(r,radialA,1);
    const meters=i?1.2/Math.pow(1-.992*ringRandom(seed,6),1/(r.slope-1)):23;
    const size=b.vr*meters/(bkm*1000);
    const color=q.color.copy(r.tint).multiplyScalar(lit*(.61+.56*ringRandom(seed,7)));
    ringEmit(rel,size,color,q.light,orbit,orbit*.43,falloff*(i?.84:1)*sstep(.006,.16,tau),1.15);
  }
}
function ringReach(r){
  // LOD handover in physical km, also bounded for small hosts.
  return pgClamp(3.2/(r.b.rE*PGSC.earthKm),.00003,.004);
}
const grainPoint=V3();
function ringLightAt(r,p){
 if(!r.b.u.shadowCount.value||!ringDraw.star)return 1;
 grainPoint.copy(p).applyMatrix3(r.visual.ringBasis.value).multiplyScalar(r.b.vr).add(r.b.pos);
 return visibleStar(ringDraw.star,grainPoint,r.b);
}
function ringChunkLight(r,p,tau){
  const u=r.visual,s=u.solar.value,v=ringDraw.direction;
  const t=Math.max(0,-p.dot(s)),w=.014+.022*t+t*u.starWidth.value;
  let sun=sstep(u.limb.value-w,u.limb.value+w,v.copy(p).addScaledVector(s,t).length());
  const direct=ringLightAt(r,p);
  return direct*(.088+u.lit.value*sun*(.68+.32*Math.exp(-.32*tau/(.14+Math.abs(s.z)))));

}
function pgxDrawGrains(r){
  const q=ringDraw,b=r.b,u=r.visual,eye=u.eye.value,m=u.ringToView.value;
  const reach=ringReach(r),er=Math.hypot(eye.x,eye.y);
  if(er<r.inner*(1-r.e)-2*reach||er>r.outer*(1+r.e)+2*reach||Math.abs(eye.z)>r.extent+2*reach)return;
  ringDrawSpecimens(r);
  const a0=(er+eye.x*r.geom.x+eye.y*r.geom.y)/(1-r.e*r.e);
  const epoch=r.time,phi=Math.atan2(eye.y,eye.x),f=ringGrainSample;
  ringSample(r,a0,phi,f);
  const above=Math.abs(eye.z-(f[2]-128)/127*RING.warpRange);
  if(above>1.45*reach+2*r.floor)return;
  q.light.copy(u.solar.value).applyMatrix3(m);
  // A periodic patch in guiding-centre coordinates. Wrap outside the fade
  // sphere, preserving the phase of each orbit as the camera slides past.
  const span=3.4*reach,n=MOB?2450:7400;
  const budget=n*q.quality;
  for(let i=0;i<budget;i++){
    const seed=r.seed^ringHashIndex(i+7000);
    const offset=ringRandom(seed,0)*span;
    const a=offset+Math.round((a0-offset)/span)*span;
    if(a<=r.inner||a>=r.outer)continue;
    const tau0=laneAt(r,a,0)*RING.tauMax*r.optical;
    if(tau0<.006)continue;
    const nAz=Math.max(1,Math.round(pgTau*a/span)),orbit=epoch/a**1.5;
    const phase=ringRandom(seed,1)+(orbit%pgTau-phi)*nAz/pgTau;
    const az=phi+(phase-Math.round(phase))*pgTau/nAz;
    const radius=a*(1-r.e*r.e)/(1+r.e*Math.cos(az-r.apsis));
    const p=q.local.set(Math.cos(az)*radius,Math.sin(az)*radius,0);
    ringSample(r,a,az,f);
    const tau=f[0]*RING.tauMax/255;
    const survival=(1-Math.exp(-tau))*.89-ringRandom(seed,2);
    if(survival<=0)continue;
    p.z=(f[2]-128)/127*RING.warpRange+r.floor*f[1]/128*(.23+ringRandom(seed,3))*Math.sin(orbit+pgTau*ringRandom(seed,4));
    const rel=q.p.copy(p).sub(eye),dist=rel.length()/reach;
    if(dist>1.52)continue;
    rel.applyMatrix3(m).multiplyScalar(b.vr);
    if(rel.z>=0)continue;
    const scale=ringRandom(seed,5);
    const meters=Math.min(19,(.57+1.25*r.mix[2])*(1-.998*scale)**(-1/(r.slope-1)));
    const size=b.vr*Math.min(reach*.009,meters/(6371000*b.rE));
    const fade=(1-sstep(.78,1.52,dist))*sstep(0,.085,survival)*sstep(2*size,9*size,dist*reach*b.vr)*sstep(0,55,budget-i);
    const shade=ringChunkLight(r,p,tau)*1.6*laneAt(r,a,1)*(.73+.52*ringRandom(seed,6));
    const color=q.color.copy(r.tint).multiplyScalar(shade);
    ringEmit(rel,size,color,q.light,orbit*1.35+seed*.000001,orbit*.9,fade,1.16);
  }
}
function pgxFinishRingDraw(){
  const q=ringDraw;
  for(const batch of q.batches){
    const count=batch.count;
    batch.object.visible=count>0;
    batch.geo.setDrawRange(0,count);
    if(!count)continue;
    for(const a of batch.attributes){
      a.updateRange.offset=0;a.updateRange.count=count*a.itemSize;a.needsUpdate=true;
    }
  }
}
const pgxClouds=[];
function pgxPlume(b,l,a,wet){
  const limit=MOB?22:48;
  for(let i=0;i<limit;i++){
    let q=pgxClouds[i];
    if(!q){
      const sprite=new T.Sprite(new T.SpriteMaterial({map:GT,transparent:true,depthWrite:false}));
      q={sprite,local:V3(),drift:V3()};S.add(sprite);pgxClouds.push(q);
    }
    q.b=b;q.local.copy(l);rball(q.drift).multiplyScalar(Math.min(.55,a*.8));
    q.time=-Math.random()*.65;q.duration=b.t0*rnd(2,7);q.size=rnd(.16,.54)*Math.sqrt(a/.7);
    q.sprite.material.color.set(wet?0xebeefa:i%3?0xb89376:0xff7c28);
  }
}
function pgxDropCloud(b){
  for(const q of pgxClouds)if(q.b===b){q.b=null;q.sprite.visible=false}
}
// Resolve the closest large sheet for orbit guides, which have no depth
// writes of their own. Avoid another scene render or a depth texture.
const guideRing={...kineticUniforms(),pgxLanes:{value:0},pgxBounds:{value:new T.Vector4()},fieldMap:{value:0},
  observer:{value:V3()},viewToRing:{value:new T.Matrix3()},system:{value:new T.Vector4()}};
function ringOrbitMaterial(){
 return spaceMaterial({
  transparent:true,depthTest:true,depthWrite:false,extensions:{derivatives:true},
  uniforms:guideRing,
  vertexShader:`varying vec3 endpoint;
   void main(){
     vec4 mv=modelViewMatrix*vec4(position,1.);
     endpoint=mv.xyz;
     gl_Position=projectionMatrix*mv;
   }`,
  fragmentShader:`${ringFieldGL}
   uniform vec3 observer;
   uniform mat3 viewToRing;
   uniform vec4 system;
   uniform sampler2D fieldMap;
   varying vec3 endpoint;
   void main(){
     float trans=1.;
     if(system.z>0.){
       vec3 d=viewToRing*endpoint/system.z;
       float t=-observer.z/(abs(d.z)<.000001?.000001:d.z);
       vec2 p=observer.xy+t*d.xy;
       float a=ringA(p,system.xy);
       if(t>0.&&t<1.&&a>=pgxBounds.x&&a<=pgxBounds.x+1./pgxBounds.y){
         vec4 lane=radial(p,a,system.w,sampleRing(fieldMap,p,system.xy));
         trans=mix(1.,exp(-lane.r/max(.042,abs(normalize(d).z))),lane.a);
       }
     }
     gl_FragColor=vec4(.4353,.6588,1.,.4*trans);
   }`
 });
}
function ringGuideDepth(){
 let target=null,size=0;
 for(let j=0;j<RNG.list.length;j++){
  const r=RNG.list[j];
  if(!r.mesh.visible)continue;
  const px=r.outer*ringDraw.focal/Math.max(1,r.visual.eye.value.length());
  if(px>size){target=r;size=px}
 }
 const u=guideRing;
 u.system.value.z=0;
 if(!target){u.pgxLanes.value=u.fieldMap.value=0;return}
 bindKinematics(u,target);u.pgxLanes.value=target.lanes;u.fieldMap.value=target.tex;
 u.pgxBounds.value.copy(target.bounds);
 u.observer.value.copy(target.visual.eye.value);
 u.viewToRing.value.copy(target.visual.ringToView.value).transpose();
 u.system.value.set(target.geom.x,target.geom.y,target.b.vr,target.outer/(size*ringDraw.dpr));
}
function pgxDraw(dt,mapOnly=false){
  const start=performance.now();
  drawFlashes(dt);
  for(let i=0;i<pgxClouds.length;i++){
    const q=pgxClouds[i],b=q.b;if(!b)continue;
    const t=q.time+=dt/q.duration,s=q.sprite;
    s.visible=t>0&&t<1;if(t>=1)q.b=null;if(!s.visible)continue;
    wld(b,q.local,pgxN);
    s.position.copy(b.pos).addScaledVector(pgxN,b.vr*(1.015+t*q.size)).addScaledVector(q.drift,t*b.vr*2);
    s.scale.setScalar(b.vr*q.size*(.35+1.6*t));
    s.material.opacity=Math.sin(t*Math.PI)*.34;
  }
  if(mapOnly)return;
  pgxPrepareRingDraw();
  for(const ring of RNG.list)pgxUpdateRingShadow(ring);
  ringGuideDepth();
  const cache=packetCache,dirty=cache.version!==particleVersion||!cache.eye.equals(C.position)||cache.height!==innerHeight;
  const recolour=cache.version!==particleVersion;
  if(dirty){cache.eye.copy(C.position);cache.version=particleVersion;cache.height=innerHeight}
  let dust=0,colourChanged=false,sizeChanged=false;
  for(let i=0;i<nd;i++){
    const b=pgxDust.owner[i],k=3*i;
    // Physical ejecta retain the same batch, radius and colour through
    // capture and release. Catalogue seeds are drawn by the ring LOD.
    if(dirty&&pgxDust.state[i]!==CELL.ACTIVE&&!pgxDust.seeded[i])resolveMember(pgxDust,i);
    if(b?.pgxRing&&(pgxDust.seeded[i]||!pgxDust.origin[i]||b.pgxRing.suspended)){
      if(!b.pgxRing.suspended)pgxDrawRingParticle(pgxDust,i,b);
      continue;
    }
    if(pgxDust.origin[i]&&!pgxDust.seeded[i])continue;
    if(!dirty)continue;
    if(recolour&&dustSize[dust]!==pgxDust.size[i]){
      dustSize[dust]=pgxDust.size[i];sizeChanged=true;
    }
    const j=dust++*3;
    DR[j]=DP[k]-C.position.x;DR[j+1]=DP[k+1]-C.position.y;DR[j+2]=DP[k+2]-C.position.z;
    // Compare the rendered Float32 values, including temperature and ice,
    // rather than inferring appearance from a motion or ownership revision.
    if(recolour){
      const c=packetColour(pgxDust,i);
      if(DC[j]!==Math.fround(c.r)||DC[j+1]!==Math.fround(c.g)||DC[j+2]!==Math.fround(c.b)){
        c.toArray(DC,j);colourChanged=true;
      }
    }
  }
  if(dirty){
    dg.setDrawRange(0,dust);
    uploadPackets(dg.attributes.position,dust);
    if(colourChanged)uploadPackets(dg.attributes.color,dust);
    if(sizeChanged)uploadPackets(dg.attributes.dustSize,dust);
  }
  drawMicroField();
  for(const ring of RNG.list)if(!ring.measured&&ring.mesh.visible)pgxDrawGrains(ring);
  pgxFinishRingDraw();
  pgx.stats.draw=performance.now()-start;
  ringDraw.ownAvg+=.045*(pgx.stats.draw-ringDraw.ownAvg);
}
