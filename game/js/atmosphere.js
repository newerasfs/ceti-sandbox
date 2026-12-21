const AirColumn=(()=>{
 const gases={
   N2:[28.014,1.03,0,0,0],O2:[31.998,.87,0,0,0],CO2:[44.01,2.38,.001,.001,.003],
   CH4:[16.04,2.19,1.75,.39,.06],NH3:[17.03,1.84,.11,.21,.56],
   H2:[2.016,.22,0,0,0],He:[4.003,.015,0,0,0],H2O:[18.015,.77,.07,.02,.004],
   O3:[48,1.5,86000,136000,5400]
 };
 // Mole fractions, aerosol optical depth at reference pressure, HG g,
 // aerosol height in gas scale heights, RGB single scattering albedo.
 const airTypes={
   temperate:[{N2:.78,O2:.21,H2O:.0096,CO2:.0004,O3:3.8e-7},.066,.73,.19,[.98,.98,.98]],
   dust:[{CO2:.956,N2:.044},.36,.68,1.02,[.97,.70,.41]],
   acid:[{CO2:.965,N2:.035},4.6,.79,1.6,[1,.89,.54]],
   tholin:[{N2:.949,CH4:.051},2.75,.74,1.8,[1,.56,.17]],
   hydrogen:[{H2:.86,He:.137,NH3:.001,CH4:.002},.32,.69,.65,[.99,.93,.8]],
   methane:[{H2:.8,He:.17,CH4:.03},.31,.72,.68,[.72,.92,.99]],
   solution:[{N2:.905,H2:.08,NH3:.008,H2O:.003,CH4:.004},.33,.68,.46,[.94,.88,.64]],
   vapor:[{N2:.56,H2O:.39,CO2:.05},.57,.79,.64,[1,.92,.82]]
 };
 let columns;
 function lut(){
   if(columns)return columns;
   // Spherical Chapman integral above a point along an outward ray.
   // x=sqrt(cosine), y=log2(H/R). Store log2(1+air masses).
   const d=new Uint8Array(128*64*4);
   for(let j=0;j<64;j++)for(let i=0;i<128;i++){
     const mu=(i/127)**2,e=2**(-16+j/63*12);
     let sum=0;
     for(let k=0;k<96;k++){
       const s=((k+.5)/96)**2*6/(mu+Math.sqrt(e)*.75);
       sum+=Math.exp((1-Math.sqrt(1+e*s*(2*mu+e*s)))/e)*2*s/(k+.5);
     }
     d[4*(128*j+i)]=Math.round(255*Math.log2(1+sum)/9);
   }
   columns=new T.DataTexture(d,128,64,T.RGBAFormat);
   columns.magFilter=columns.minFilter=T.LinearFilter;columns.needsUpdate=true;
   return columns;
 }
 function init(b){
   const u=b.airUniforms={airQuality:{value:new T.Vector2()},viewAir:{value:new T.Vector4()},chapman:{value:lut()},airR:{value:V3()},airA:{value:V3()},airM:{value:V3()},
     airGeo:{value:new T.Vector4()},airOpt:{value:new T.Vector4()},cloudGeo:{value:new T.Vector4()},
     airSteps:{value:6},diskWeight:{value:0},diskLight:{value:Array.from({length:8},()=>V3())},shadowCone:{value:new T.Vector4()},lightDisc:{value:.00465},solarRGB:{value:V3(1,1,1)}};
   Object.assign(b.u,u);
 }
 function mode(b){
   if(b.variant==='mixed'||b.variant==='ammonia')return 'solution';
   if(b.kind==='gas'||b.hydrogen)return 'hydrogen';
   if(b.kind==='ice')return 'methane';
   if(b.kind==='cryo')return 'tholin';
   if(b.special==='toxic'||b.atm>9)return 'acid';
   if(b.water<.008&&b.atm<.08)return 'dust';
   return b.T>352?'vapor':'temperate';
 }
 function inventory(b,flux){
   // Approximate volatile inventory and thermal escape. One Earth column
   // of N2 at terrestrial mass. Jeans parameter evaluated in a hot exosphere.
   const g=PGSC.gravity(b),vol=pgClamp(b.water||0),r=PGSC.radius(b)*1000;
   if(flux==null){
     flux=0;
     for(const s of SR)flux+=stellarFlux(s,s.pos.distanceToSquared(b.pos));
   }
   const exo=Math.max(130,equilibrium(flux)*3.6),lambda=9.80665*g*r*.028/(8.314*exo);
   const retention=sstep(5,27,lambda);
   const rich=b.variant==='mixed'||b.variant==='ammonia';
   return pgClamp((rich?2.45+1.25*vol:.055+1.3*vol)*retention*g*g,.001,rich?6:2.8);
 }
 function update(b){
   const u=b.airUniforms,k=mode(b),[base,haze,gHG,hm,omega]=airTypes[k];
   const p=Math.max(0,b.atm),gravity=Math.max(.08,9.80665*PGSC.gravity(b));
   const T=Math.max(3,b.T),radius=PGSC.radius(b)*1000;
   const mix={...base};let sum=1;
   for(const [key,amt] of Object.entries(b.addedGas||{})){
     const fraction=amt/Math.max(.001,p-amt);mix[key]=(mix[key]||0)+fraction;sum+=fraction;
   }
   let mass=0,beta=0;
   const a=u.airA.value.setScalar(0);
   for(const id in mix){
     const x=mix[id]/sum,[m,r,red,gr,bl]=gases[id];mass+=m*x;beta+=r*x;
     a.x+=red*x;a.y+=gr*x;a.z+=bl*x;
   }
   const H=8314.462618*T/(mass*gravity);
   const rel=pgClamp(H/radius,.00008,.034);
   // Giant textures represent the optically thick upper deck. Integrate
   // only gas above the cloud tops, at ~0.18 bar (ammonia) or ~0.3 bar (methane).
   const above=b.belts?(k==='methane'?.3:.18):1;
   const physicalColumn=p*above*9.80665/gravity*28.97/mass;
   // Bound the *visual* molecular column on low-gravity moons so
   // Rayleigh loss does not erase differences between haze profiles.
   const superEarth=b.kind==='rock'&&b.rE>1.5&&!b.variant&&k==='temperate';
   const thickness=k==='solution'?.21+.77*b.surfaceTraits.opacity:1;
   const column=k==='tholin'?Math.min(b.hazeProfile?1.18:1.75,physicalColumn):
      superEarth?Math.min(2.8,physicalColumn*1.52):physicalColumn*thickness;
   const dust=k==='dust',ref=dust?.006:k==='acid'?92:k==='tholin'?1.5:1;
   const methane=b.kind==='cryo',richness=b.surfaceTraits.opacity;
   // A persistent photochemical haze on methane worlds. Thin/remove it
   // along with the gas or the aerosol inventory in the editor.
   let depth=haze*Math.min(3,(p*above/ref)**.72);
   if(b.kind==='cryo'){
     if(b.hazeProfile){
       const profile=b.hazeProfile;
       depth=-Math.log(profile.transmission)*Math.pow(p/profile.pressure,.72);
     }else depth=Math.hypot(depth,-Math.log(.025)*sstep(0,.18,p));
   }
   const province=dust&&b.martian?b.u.province.value.w:0;
   if(province)depth*=1+province*(b.martian.opacity*(.72+.57*richness)-1);
   const aerosol=depth*(b.aerosols??1)*thickness;
   const extinction=.098*column*beta;
   u.airR.value.set(...[680,550,440].map(w=>extinction*(550/w)**4));
   a.multiplyScalar(column);u.airM.value.fromArray(omega);
   if(province)u.airM.value.lerp(b.martian.dust,province);

   if(methane){
     const hues=[[1,.6,.26],[.89,.71,.46],[.82,.51,.28],[.79,.73,.32],[1,.58,.24],[.75,.65,.52],[.75,.79,.67]];
     const tint=b.surfaceTraits.hue-.5;
     u.airM.value.fromArray(hues[(b.pal||0)%hues.length]);
     u.airM.value.y+=.13*tint;
     u.airM.value.z+=.19*tint;
     if(b.fx&&b.name==='Titan')u.airM.value.set(1,.62,.13);
   }else if(b.solution){
     const shade=b.solutionTones[1];
     u.airM.value.set((shade>>16)/255,(shade>>8&255)/255,(shade&255)/255);
   }
   const top=Math.max(6,Math.log(1+column/.001),hm*Math.log(1+aerosol/.004));
   const height=pgClamp(rel*top,.002,.29);
   // Cloud decks hide most of a giant's molecular column. The physical
   // scale height and shell used by the simulation stay in SI units.
   b.air={H,gravity,mass,k,mix,density:p*100*mass/(8.31446*T),optical:extinction+aerosol};
   b.ahv=1+height;
   const giant=!!b.belts||b.kind==='ocean'&&b.rE>2.6;
   const none=p<=0||b.kind==='airless';
   const dense=b.rE>1.5&&!giant&&!dust;
   const thermal=pgClamp(.5+.18*Math.log(T/260)+.15*Math.log(28/mass)+.2*Math.log1p(p));
   const visual=none?0:giant?.015+.014*thermal:dust?.015+.009*thermal:
     methane?.052:superEarth?.05+.014*thermal:dense?.035+.014*thermal:.025+.010*thermal;
   // Optical depth is conserved as the vertical coordinate is rescaled.
   // Dust opacity corresponds to clear weather. The aerosol brush can
   // raise it into the optically thick regime.
   let hazeTau=none?0:aerosol*(dust?.21:giant?.40:k==='hydrogen'?.38:k==='temperate'?1.41:k==='solution'?.38:1);
   const gasScale=none?0:k==='acid'?Math.min(1,1.8/column):giant?.32:k==='hydrogen'?.35:
     k==='solution'?.49:k==='temperate'?1.31*(.48+.52*sstep(236,279,T))*(.63+.37*sstep(.02,.38,b.water||0)):1;
   u.airR.value.multiplyScalar(gasScale);
   // Transfer a fraction of the humid marine column to wavelength-neutral
   // aerosol extinction, keeping the green optical depth constant.
   if(k==='temperate'){
     const humid=sstep(.13,.5,b.water||0)*sstep(250,281,T);
     hazeTau+=.14*humid*u.airR.value.y;
     u.airR.value.multiplyScalar(1-.14*humid);
   }
   a.multiplyScalar(gasScale);
   const scale=visual/(methane?8:dust?5.7:4.33);
   // Only a photosphere may supply a synthetic solar disc. Choose by
   // received flux instead of mass in a multiple-star system.
   let star=null,brightest=0;
   for(const source of SR){
     const flux=stellarFlux(source,b.pos.distanceToSquared(source.pos));
     if(flux>brightest){star=source;brightest=flux}
   }
   const temp=star?.star[5]||5800;
   u.lightDisc.value=star&&!star.dk&&!star.spin?pgClamp(star.vr/Math.max(.00001,b.pos.distanceTo(star.pos)),.0002,.21):0;
   u.solarRGB.value.set(1,pgClamp(temp/5800,.56,1),pgClamp(temp/6250,.37,1.12));
   u.shadowCone.value.set(0,0,0,0);
   u.diskWeight.value=0;
   if(star?.dk){
     const d=Math.max(1.e-10,b.pos.distanceTo(star.pos));
     u.shadowCone.value.set((star.pos.x-b.pos.x)/d,(star.pos.y-b.pos.y)/d,(star.pos.z-b.pos.z)/d,
       pgClamp(star.vr/d,0,.7));
     // Quadrature across two luminous radii. Keep total radiant flux
     // fixed as the disk occupies a larger fraction of the sky.
     const tilt=star.tilt+star.dk.rotation.z;
     u.diskWeight.value=sstep(.0005,.008,star.vr/d);
     for(let i=0;i<8;i++){
       const angle=i*Math.PI/4,r=star.vr*(i%2?3.55:1.76);
       const x=r*Math.cos(angle);
       u.diskLight.value[i].set(x*Math.cos(tilt),x*Math.sin(tilt),r*Math.sin(angle))
         .add(star.pos).sub(b.pos).normalize();
     }
     const c=star.fl.material.uniforms.col.value;
     u.solarRGB.value.set(c.r,c.g,c.b).multiplyScalar(.78);
   }
   if(!star)u.solarRGB.value.setScalar(0);
   u.airGeo.value.set(rel,Math.max(.63,hm),H,height);
   u.airOpt.value.set(hazeTau,methane?.57:gHG,+dust,methane?.7:k==='acid'&&(b.name==='Venus'||b.cls==='Venusian World'||b.special==='toxic')?1:0);
   u.airSteps.value=renderTier.air;
   u.airQuality.value.set(renderTier.level,renderTier.cloud);
   const low=k==='acid'?2.8:methane?1.85+.9*b.surfaceTraits.pressure:.12;
   u.cloudGeo.value.set(low,low+(k==='acid'||methane?1.34:.67),low+(methane?2.03:k==='acid'?1.7:1.36),k==='solution'?1:k==='methane'?.65:0);
   b.u.at.value=1-Math.exp(-5*(u.airR.value.y+hazeTau));
   const hue=b.u.ac.value;
   hue.setRGB(u.airR.value.x+u.airM.value.x*hazeTau,u.airR.value.y+u.airM.value.y*hazeTau,u.airR.value.z+u.airM.value.z*hazeTau);
   hue.multiplyScalar(.84/Math.max(.01,hue.r,hue.g,hue.b));
   b.visualAir=1+visual;
   u.viewAir.value.set(Math.max(.00001,scale),visual,k==='acid'?3:methane?4:0,b.surfaceTraits.circulation??0);
   return b.ahv;
 }
 return {init,update,inventory,airTypes};
})();
const transferGL=`
uniform sampler2D chapman;
uniform vec3 airR,airA,airM,solarRGB;
uniform vec4 airGeo,airOpt,cloudGeo,viewAir;
uniform vec2 airQuality;
uniform float lightDisc,diskWeight;
uniform vec3 diskLight[8];
uniform int airSteps;
float airMass(float mu,float h){
 vec2 uv=vec2(sqrt(clamp(mu,0.,1.)),clamp((log2(h)+16.)/12.,0.,1.));
 return exp2(9.*texture2D(chapman,(uv*vec2(127.,63.)+.5)/vec2(128.,64.)).r)-1.;
}
// Direct stellar attenuation through a spherical exponential atmosphere.
// Below the local horizontal include the incoming side of the tangent.
// Positive angular radius gives a finite penumbra even on tiny worlds.
vec3 skyBeam(float z,float mu){
 float e=viewAir.x,m=airGeo.y;
 float dip=min(z,.5*min(mu,0.)*min(mu,0.)/e);
 float horizon=mu+sqrt(2.*e*z);
 float width=lightDisc+.009;
 float light=smoothstep(-width,width,horizon);
 float scale=1.+smoothstep(0.,sqrt(e)*1.5,-mu);
 float a=airMass(mu,e)*exp(dip-z)*scale;
 float b=airMass(mu,e*m)*exp((dip-z)/m)*scale;
 return solarRGB*light*exp(-min(vec3(40.),(airR+airA)*a+airOpt.x*b));
}
float aerosolPhase(float mu,float g){
 float d=max(.001,1.+g*g-2.*g*mu);
 return (1.-g*g)/(d*sqrt(d));
}
vec3 particleColor(float mu){
 float aureole=.49*exp(-19.*max(0.,1.-mu));
 return mix(airM,vec3(.39,.67,1.12),airOpt.z*aureole);
}
vec3 sourceAir(float z,float sun,float mu,vec3 rayTau,float hazeTau,vec3 extinction){
 float horizon=sun+sqrt(2.*z*viewAir.x);
 float day=smoothstep(-.072,.31,sun+.24*(horizon-sun));
 float thick=smoothstep(.22,2.4,airOpt.x);
 vec3 beam=skyBeam(z,sun);
 // Average the forward spike over the unresolved scattering lobe.
 float phase=aerosolPhase(mu,airOpt.y);
 float hg=phase/(1.+.21*phase);
 beam*=smoothstep(-.079,.17,sun+.19*(horizon-sun));
 vec3 scatter=rayTau*(.75*(1.+mu*mu))+particleColor(mu)*hazeTau*hg;
 // A hemispheric diffuse term approximates later scattering orders in
 // dense decks. Both sources vanish in the planet's umbra.
 vec3 diffuse=(rayTau+airM*airM*hazeTau)*day*(.142+.405*thick)*exp(-airA*.23);
 // Secondary white scattering in humid aerosol widens the pale limb.
 diffuse+=(rayTau*.24+vec3(.79,.84,.93)*hazeTau*min(1.,9.*airR.g))*day*exp(-airA*.5);
 if(viewAir.z==4.){
   // Multiple scattering in tholins absorbs blue. The upper, detached
   // aerosol layer has a smaller particle size and a cooler spectrum.
   vec3 tint=mix(airM*airM,vec3(.23,.52,1.),smoothstep(5.9,7.4,z));
   diffuse=day*(.32+.51*thick)*(rayTau*.37+tint*hazeTau);
   scatter=mix(scatter,vec3(.26,.55,1.)*hazeTau*hg+rayTau,smoothstep(5.8,7.2,z));
 }
 return (.54*beam*scatter+diffuse)/max(extinction,vec3(1.e-8));
}
// Solve the transfer equation front to back in radii. Each interval
// integrates a constant source analytically. Remap the quadrature nodes
// toward the lower endpoint, including on the far half of a tangent.
vec3 integrateAir(vec3 origin,vec3 ray,vec3 sunDir,float segment,float bias,int count,out vec3 tr){
 tr=vec3(1.);
 vec3 sky=vec3(0.);
 if(viewAir.y<=0.||segment<=0.)return sky;
 float mu=dot(sunDir,ray),inv=1./float(count);
 float density=segment/viewAir.x;
 bias*=.91*smoothstep(.25,3.,density);
 float a=0.;
 for(int i=0;i<16;i++){
   if(i>=count)break;
   float b=float(i+1)*inv;
   b-=bias*b*(1.-b);
   vec3 point=origin+ray*(.5*(a+b)*segment);
   float radius=length(point);
   float z=max(0.,(radius-1.)/viewAir.x);
   float ds=(b-a)*density*(1.-smoothstep(.72,1.,z*viewAir.x/viewAir.y));
   float gas=ds*exp(-z),aerosol=airOpt.x*ds*exp(-z/airGeo.y)/airGeo.y;
   if(viewAir.z==4.){
     float altitude=(z-6.12)*2.1;
     aerosol*=.9+.11*cos(3.9*z)+1.1*exp(-altitude*altitude);
   }
   vec3 tau=(airR+airA)*gas+aerosol,loss=exp(-tau);
   float sun=dot(point,sunDir)/radius;
   sky+=tr*(1.-loss)*sourceAir(z,sun,mu,airR*gas,aerosol,tau);
   tr*=loss;
   a=b;
 }
 return sky;
}
// The same clipped path to a solid, a leaf or a cloud sample. At the
// horizon the near integral is identical to the near half of a miss.
vec3 throughAir(vec3 color,vec3 endPoint,vec3 V,float distanceR,vec3 sunDir,vec3 light){
 if(viewAir.y<=0.)return color;
 float r=1.+viewAir.y,along=dot(endPoint,V);
 float reach=sqrt(max(0.,along*along+r*r-dot(endPoint,endPoint)))-along;
 float path=clamp(reach,0.,distanceR);
 vec3 tr;
 int steps=path<viewAir.x*.02?2:airSteps;
 vec3 sky=integrateAir(endPoint+V*path,-V,sunDir,path,-1.,steps,tr);
 return color*tr+sky*light;
}
vec3 mistColor(float sun,float mu){
 return sourceAir(.34,sun,mu,airR,airOpt.x,airR+airA+airOpt.x);
}
`;
