/* js/stars.js - Star rendering, mass-derived disk emission and ray tables
 * Defines: starFx, bhSize, bhRayTable
 * Needs:   shaders-stars.js, data.js (BH_OPTICS, BH_QUALITY, BH_THERMAL, ST)
 */
function stellarTint(s){
 const temp=s[5],c=new T.Color(0xff4624);
 return c.lerp(new T.Color(0xffac55),sstep(2750,4600,temp))
   .lerp(new T.Color(0xffebc3),sstep(4150,6100,temp))
   .lerp(new T.Color(0xe4eeff),sstep(5550,7900,temp))
   .lerp(new T.Color(0x88baff),sstep(7800,23500,temp));
}
function pulsarFx(b){
 const tint={value:new T.Color(PULSAR.color)},centerColor={value:new T.Color(PULSAR.centerColor)};
 const core={value:PULSAR.coreMin},pulse={value:0};
 b.mesh.material.dispose();
 // Keep the original illumination color for reflected light on distant planets.
 b.mesh.material=spaceMaterial({uniforms:{col:{value:stellarTint(b.star)},tint,centerColor,core,pulse,k:{value:1}},
   vertexShader:VS,fragmentShader:pulsarSurfaceFS});
 const sp=b.spin=new T.Group(),pole=new T.Group();
 pole.rotation.z=WORLD_GEN.beamAngle;sp.add(pole);b.mesh.add(sp);
 const flare=b.fl=new T.Mesh(new T.PlaneGeometry(2,2),spaceMaterial({
   uniforms:{tint,centerColor,core,pulse,height:UH,extent:{value:PULSAR.maxRadiusPx},gain:{value:0},point:{value:0},
     field:{value:fieldTex},sd:{value:0},cloud:{value:0},cloudPoint:{value:V3()},
     climate:{value:new T.Vector4()},weatherState:{value:V3()}},
   vertexShader:pulsarVS,fragmentShader:pulsarFS,transparent:true,depthWrite:false,blending:T.AdditiveBlending
 }));
 flare.frustumCulled=false;
 const jets=b.jetMesh=new T.Mesh(new T.PlaneGeometry(2,780,1,156),spaceMaterial({
   uniforms:{pulse,emerge:{value:1},t:pulsarTime,height:UH,field:{value:fieldTex},sd:{value:1}},
   vertexShader:jetVS,fragmentShader:jetFS,blending:T.AdditiveBlending,
   transparent:true,side:T.DoubleSide,depthWrite:false
 }));
 flare.renderOrder=-1;pole.add(flare,jets);
}
function starFx(b,s){
 if(s===ST[10])return blackHoleFx(b);
 if(isPulsar(s))return pulsarFx(b);
 const col=stellarTint(s);
 const base={col:{value:col},t:stellarTime,kelvin:{value:s[5]},field:{value:fieldTex},sd:{value:hs(b.name+'|'+s[5])%8191*.002}};
 b.mesh.material.dispose();
 b.mesh.material=spaceMaterial({uniforms:{...base,k:{value:1}},vertexShader:VS,fragmentShader:SBF,transparent:true,premultipliedAlpha:true,extensions:{derivatives:true}});
 const cm=new T.Mesh(SPH,spaceMaterial({uniforms:{...base,Rc:{value:3},k:{value:1}},vertexShader:VS,fragmentShader:COF,
   transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.BackSide}));
 cm.scale.setScalar(3);b.mesh.add(cm);b.crn=cm;
 b.fl=glareMesh(col);b.mesh.add(b.fl);
}
function bhTemperature(mass){
 const k=BH_THERMAL;
 return k.referenceK*Math.pow(mass/k.referenceMass,k.exponent);
}
// The normalized log temperature is also the normalized log mass.
// Store a filtered strip so radial, velocity and turbulence shifts all
// sample the same smooth, continuous curve, including its warm transitions.
const bhRamp=(()=>{
 const {anchors,warm,paletteSize:n}=BH_THERMAL;
 const lo=anchors[0].logM,hi=anchors[anchors.length-1].logM;
 const stops=anchors.concat(warm.map(({after:i,at,color})=>({
   logM:anchors[i].logM+at*(anchors[i+1].logM-anchors[i].logM),color
 }))).sort((a,b)=>a.logM-b.logM);
 const colors=stops.map(s=>new T.Color(s.color));
 function sample(p,out){
   const logM=lo+(hi-lo)*p;
   let i=0;
   while(i<stops.length-2&&logM>stops[i+1].logM)i++;
   return out.copy(colors[i]).lerp(colors[i+1],sstep(stops[i].logM,stops[i+1].logM,logM));
 }
 const data=new Uint8Array(4*n),c=new T.Color();
 for(let i=0;i<n;i++){
   sample(i/(n-1),c);
   data.set([Math.round(c.r*255),Math.round(c.g*255),Math.round(c.b*255),255],4*i);
 }
 const texture=new T.DataTexture(data,n,1,T.RGBAFormat);
 texture.minFilter=texture.magFilter=T.LinearFilter;texture.needsUpdate=true;
 return {texture,sample,lo,hi};
})();
function compactScale(b,M){
 const zone=STABLE.zoneAU*Math.cbrt(M/STABLE.mass);
 b.vr=AU_SCENE*(b.stable?zone/STABLE.shadowDistance:BH_OPTICS.visualRadius*Math.sqrt(M/BH_OPTICS.massUnit));
 b.L=b.stable?zone*zone:Math.max(.01,2*Math.pow(M/8,.7));
}
function bhSize(b,M){
 const k=BH_THERMAL,u=b.dk.material.uniforms;
 if(!Number.isFinite(M)||M<=0)throw RangeError('Invalid black hole mass');
 b.m=M;
 // Stable is an optically large, weakly accreting sandbox preset.
 compactScale(b,M);
 b.mesh.scale.setScalar(b.vr);
 b.diskK=bhTemperature(M);
 const hot=bhTemperature(10**bhRamp.lo),cold=bhTemperature(10**bhRamp.hi);
 const p=Math.min(1,Math.max(0,Math.log(b.diskK/hot)/Math.log(cold/hot)));
 u.thermal.value=b.stable ? .66+.16*p : p;
 u.powerK.value=Math.pow(b.diskK/Math.sqrt(hot*cold),k.brightnessExponent);
 bhRamp.sample(u.thermal.value,b.fl.material.uniforms.col.value);
 bhRamp.sample(u.thermal.value-BH_OPTICS.ringHeat,u.ringTint.value);
}
function bhMassLabel(b){
 return b.m.toFixed(b.m<100?1:0)+' M☉ · '+Math.round(b.diskK).toLocaleString('ru-RU')+' К';
}
// Schwarzschild geodesics are planar and reversible. Integrate once per
// impact parameter, independent of camera tilt, time, mass and pixel count.
// Inbound u=r_s/r obeys u''=1.5u²-u, u(0)=0, u'(0)=1/b. On escape
// reflect this branch about periapsis, preserving the entire winding angle.
const bhRayCache=new Map();
function bhRayTable(q){
 if(bhRayCache.has(q))return bhRayCache.get(q);
 const k=BH_OPTICS,half=Math.round(k.impactSamples*q.resolutionScale/2);
 const width=2*half,rows=Math.round(k.angleSamples*q.resolutionScale);
 const floating=R.extensions.has("OES_texture_float_linear")&&(R.capabilities.isWebGL2||R.extensions.has("OES_texture_float"));
 const data=new (floating?Float32Array:Uint8Array)(width*(rows+3)*4);
 // Two linear-filterable 16-bit scalars per texel, including on WebGL 1.
 function pack(x,y,a,b){
   const i=(y*width+x)*4;
   if(floating){data[i]=a;data[i+1]=a;data[i+2]=b;data[i+3]=b;return}
   const p=Math.round(65535*Math.max(0,Math.min(1,a)));
   const r=Math.round(65535*Math.max(0,Math.min(1,b)));
   data[i]=p>>8;data[i+1]=p&255;data[i+2]=r>>8;data[i+3]=r&255;
 }
 const phi=new Float64Array(q.maxSteps+1),u=new Float64Array(phi.length),v=new Float64Array(phi.length);
 const accel=z=>z*(1.5*z-1);
 function radiusAt(i,t){
   const d=phi[i]-phi[i-1];
   return u[i-1]+t*t*(3-2*t)*(u[i]-u[i-1])+d*t*(1-t)*((1-t)*v[i-1]-t*v[i]);
 }
 function crossing(i,target,turn){
   let a=0,b=1;
   const h=phi[i]-phi[i-1];
   for(let j=0;j<k.rootIterations;j++){
     const t=(a+b)*.5;
     const before=turn?v[i-1]+t*t*(3-2*t)*(v[i]-v[i-1])+
       h*t*(1-t)*((1-t)*accel(u[i-1])-t*accel(u[i]))>0:radiusAt(i,t)<target;
     if(before)a=t;else b=t;
   }
   return phi[i-1]+h*(a+b)*.5;
 }
 for(let x=0;x<width;x++){
   const escape=x>=half;
   const f=(escape?x-half:half-1-x)/(half-1);
   // Separate sides of the separatrix. Quadratic spacing resolves the
   // logarithmic bend without ever marching the infinite critical orbit.
   const delta=Math.max(f*f,.25/((half-1)**2));
   const b=Math.max(k.minImpact,k.critical*(1+delta*(escape?k.lensExtent-1:-1)));
   v[0]=1/b;
   let start=-1,end=-1,sweep=0,i=0;
   while(i<q.maxSteps){
     const a=u[i],d=v[i],r=1/Math.max(a,1e-10);
     const h=pgClamp(Math.min(k.maxRadialStep*b,q.nearStep+(q.step-q.nearStep)*
       sstep(k.photonSphere,k.adaptiveRadius,r)),1.e-7,q.step);
     const k1=accel(a),k2=accel(a+h*d/2),k3=accel(a+h*(d+h*k1/2)/2);
     const k4=accel(a+h*(d+h*k2/2));
     phi[i+1]=phi[i]+h;
     i++;
     u[i]=a+h*(d+h*(k1+k2+k3)/6);
     v[i]=d+h*(k1+2*k2+2*k3+k4)/6;
     if(start<0&&u[i]>=1/k.outer)start=crossing(i,1/k.outer,false);
     if(end<0&&u[i]>=1/k.isco)end=crossing(i,1/k.isco,false);
     if(escape&&v[i]<=0){
       sweep=2*crossing(i,0,true);
       if(end<0)end=sweep/2;
       break;
     }
     if(!escape&&u[i]>=1/k.horizon)break;
   }
   // Only the two radial intervals inside the emitting annulus matter.
   // Their angular separation may include multiple complete revolutions.
   if(start<0||end<start||!Number.isFinite(sweep+end+start)){
     start=end=0;
   }
   sweep=pgClamp(sweep,0,k.maxSweep);
   pack(x,0,start/Math.PI,end/Math.PI);
   pack(x,1,sweep/k.maxSweep,0);
   const bend=(sweep-Math.PI)*(1-sstep(k.lensFadeStart,k.lensExtent,b/k.critical));
   pack(x,rows+2,.5+.5*Math.cos(bend),.5+.5*Math.sin(bend));
   let j=1;
   for(let y=0;y<rows;y++){
     const angle=start+(end-start)*y/(rows-1);
     while(j<i&&phi[j]<angle)j++;
     const fraction=pgClamp((angle-phi[j-1])/Math.max(1e-12,phi[j]-phi[j-1]));
     pack(x,y+2,end>start?pgClamp(radiusAt(j,fraction)*k.isco):0,0);
   }
 }
 const texture=new T.DataTexture(data,width,rows+3,T.RGBAFormat,floating?T.FloatType:T.UnsignedByteType);
 texture.minFilter=texture.magFilter=T.LinearFilter;texture.needsUpdate=true;
 const table={texture,size:new T.Vector2(width,rows+3)};
 bhRayCache.set(q,table);
 return table;
}
// Bake just the immutable galactic catalogue. No readback of terrain,
// local atmosphere or another lens, even at the edge of the viewport.
let lensedStars;
function starPanorama(){
 if(lensedStars)return lensedStars;
 const w=MOB?1024:2048,h=w/2,data=new Uint8Array(w*h*4);
 const {position,spectrum}=SF.geometry.attributes;
 for(let i=0;i<position.count;i++){
   const lon=Math.atan2(position.getZ(i),position.getX(i)),lat=Math.asin(pgClamp(position.getY(i),-1,1));
   const x=Math.floor(w*(.5+lon/(2*Math.PI)))%w,y=Math.min(h-1,Math.floor(h*(.5+lat/Math.PI)));
   const j=4*(y*w+x);
   for(let c=0;c<3;c++)data[j+c]=Math.min(255,data[j+c]+205*spectrum.array[4*i+c]*spectrum.getW(i));
 }
 const tex=lensedStars=new T.DataTexture(data,w,h,T.RGBAFormat);
 imageFilters.apply(tex);
 tex.wrapS=T.RepeatWrapping;tex.needsUpdate=true;
 return tex;
}
function blackHoleFx(b){
 b.mesh.material.visible=false;
 const u={t:stellarTime,thermal:{value:0},ringTint:{value:new T.Color()},powerK:{value:1},sd:{value:1},
   field:{value:fieldTex},orbits:{value:null},tableSize:{value:null},samples:{value:2},palette:{value:bhRamp.texture},
   focalPx:{value:1},panorama:{value:skyMap.texture},skyStars:{value:starPanorama()},toGalaxy:{value:new T.Matrix3()},
   skyGain:{value:1},air:{value:0},emerge:{value:1}};
 const material=spaceMaterial({uniforms:u,vertexShader:compactVS,fragmentShader:DKF,
   transparent:true,depthTest:true,depthWrite:false});
 const dk=b.dk=new T.Mesh(new T.PlaneGeometry(22,22),material);
 dk.rotation.z=b.stable ? .075 : .21;dk.renderOrder=8;b.mesh.add(dk);
 dk.onBeforeRender=function(renderer,scene,camera){
   const q=renderTier===renderTiers.economy?BH_QUALITY.economy:
     renderTier.level>=2?BH_QUALITY.high:BH_QUALITY.balanced;
   const table=bhRayTable(q);
   u.orbits.value=table.texture;u.tableSize.value=table.size;u.samples.value=q.samples;
   const h=renderer.getRenderTarget()?.height??renderer.domElement.height;
   u.focalPx.value=.5*h*camera.projectionMatrix.elements[5];
   u.toGalaxy.value.setFromMatrix4(camera.matrixWorld).premultiply(worldToGalaxy);
   u.air.value=scene===S?pgClamp(observerAir()):0;
   u.skyGain.value=scene===S?skyTransmission.value*(exposureMode.value?(.002+.16*sstep(1.2,5.5,photoEV.value)):1):0;
   u.emerge.value=(b.rk??1)*(scene===S?sstep(.6,1.65,b.px??2):1);
 };
 b.fl=glareMesh(new T.Color());b.mesh.add(b.fl);
 bhSize(b,b.m);
}
