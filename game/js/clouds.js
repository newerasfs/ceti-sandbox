// One periodic volume for every planet. RGBA = distance to a cellular
// core, distance to a cell wall, smooth potential and high frequency grit.
// Deterministic local PRNG, independent of the world generator.
const weatherVolume=(()=>{
 if(!R.capabilities.isWebGL2)return null;
 const n=64,data=new Uint8Array(4*n*n*n);
 const t=new T.DataTexture3D(data,n,n,n);
 t.format=T.RGBAFormat;t.type=T.UnsignedByteType;
 t.wrapS=t.wrapT=t.wrapR=T.RepeatWrapping;
 imageFilters.apply(t);t.needsUpdate=true;
 return t;
})();
const weatherReady=weatherVolume?fetch('assets/textures/weather.rgba').then(async response=>{
 if(!response.ok)throw Error('weather.rgba HTTP '+response.status);
 const bytes=new Uint8Array(await response.arrayBuffer());
 if(bytes.length!==weatherVolume.image.data.length)throw Error('Invalid 3D weather data');
 weatherVolume.image.data.set(bytes);weatherVolume.needsUpdate=true;
}):Promise.resolve();
const frontMap=new T.TextureLoader().load('assets/textures/fronts.jpg',undefined,undefined,
 ()=>console.error('Could not load assets/textures/fronts.jpg'));
frontMap.flipY=false;frontMap.wrapS=T.RepeatWrapping;
imageFilters.apply(frontMap);
const cloudFieldGL=`
${R.capabilities.isWebGL2?`
uniform highp sampler3D vaporNoise;
vec4 vapor(vec3 q){return texture(vaporNoise,q);}
`:`
vec4 vapor(vec3 q){return vec4(noisePair(q*6.),noisePair(q*8.+.7));}
`}
uniform sampler2D measuredFronts;
// Pressure fronts and convective potential advect with the same rotations
// on the shell and the receiving terrain. Interpolate only the synoptic
// scale along short paths. Turbulence is evaluated at every 3D sample.
vec3 forecast(vec3 p,float amount,float span){
 vec3 q=weatherSpace(p);
 vec2 broad=noisePair(q*.71)-.5;
 vec2 rolls=noisePair(q*1.72+.86*broad.xyx)-.5;
 float width=span*1.6*max(climate.x,climate.y);
 vec2 knot=(noisePair(octave(q*1.8)+rolls.yxy*.94)-.5)*(1.-smoothstep(.032,.19,width));
 vec2 streak=(noisePair(octave(octave(q*1.8))+knot.xyx*1.25)-.5)*(1.-smoothstep(.016,.095,width));
 float lat=abs(p.y+.091*broad.y);
 float front=1.-smoothstep(.017,.13,abs(rolls.y+.5*broad.x+.3*knot.y));
 float humidity=.52*broad.x+.31*rolls.x+.16*knot.x+.12*streak.x;
 humidity+=.054*exp(-lat*11.)-.047*exp(-13.*abs(lat-.42));
 humidity+=.065*front+.031+.06*(chartInfo.z-.5)+.095*(amount-.55)-weatherState.y;
 // Measured weather seeds the mesoscale field. Use the same rotating
 // coordinates on the shell and the receiver, including during map promotion.
 float measured=cloudSurvey*chartMode.y;
 float cover=measured>0.?atlasTex(chartPaint,p).a:0.;
 humidity=mix(humidity,.09*humidity+.34*cover-.058,measured);
 if(viewAir.z==4.){
   float belt=sin(21.*lat+sd+1.5*rolls.y);
   humidity+=.046*belt+.078*sin(viewAir.w+4.*lat)-.04;
 }
 if(viewAir.z==3.)humidity+=.33;
 if(measured<1.&&viewAir.z<3.){
   float angle=sd+weatherState.x*.12;
   vec3 tilted=normalize(p+.085*vec3(rolls.x,knot.y,rolls.y));
   tilted.xz=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*tilted.xz;
   float latShift=.41*sin(2.1*angle);
   tilted.xy=mat2(cos(latShift),sin(latShift),-sin(latShift),cos(latShift))*tilted.xy;
   // Differential shear rolls fronts into broad rotating lows.
   float spin=.64*climate.w*rolls.x*(1.-smoothstep(.13,.41,abs(rolls.y)));
   tilted.xz=mat2(cos(spin),sin(spin),-sin(spin),cos(spin))*tilted.xz;
   float frontMap=atlasTex(measuredFronts,tilted).r;
   humidity=mix(humidity,.34*frontMap-.076,.45*(1.-measured));
 }
 float towers=humidity+.25*rolls.y+.22*knot.y+.073*climate.w;
 float ice=.64*broad.y+.32*rolls.y+.28*knot.y+.18*streak.y+.39*humidity;
 return vec3(humidity,towers,mix(ice+.1*front,.16*ice+.44*cover-.067,measured));
}
float cloudDensity(vec3 pos,float h,vec3 weather,float amount,float footprint){
 float t=(h-cloudGeo.x)/(cloudGeo.y-cloudGeo.x);
 float anvil=1.-smoothstep(.02,.33,abs(h-cloudGeo.z));
 if(t<0.||h>cloudGeo.z+.33)return 0.;
 // Radial distances and tangential distances have the same metric. No
 // lat/long projection. Larger wisps are tilted by upper-level shear.
 vec3 q=pos*(.054/viewAir.x)+sd+vec3(.025*h*climate.z,0.,.019*weatherState.x);
 vec4 billow=vapor(q);
 float shape=.52*(billow.r-.46)+.34*(billow.b-.5)+.14*(billow.g-.30);
 float fade=1.-smoothstep(.12,1.05,footprint);
 float erosion=0.;
 if(airQuality.x>.5&&fade>.0){
   vec4 eddy=vapor(q*4.29+billow.bgr*.19);
   erosion=fade*(.67-eddy.r-.28*eddy.g);
   if(airQuality.x>1.5&&footprint<.39){
     vec4 grit=vapor(q*17.1+.27*eddy.grb);
     erosion+=(.49-grit.r)*.58*(1.-smoothstep(.07,.39,footprint));
   }
 }
 float field=weather.x+mix(.08,.33,fade)*shape-.103*erosion;
 float convection=smoothstep(.02,.33,weather.y+.13*shape);
 float core=smoothstep(.0,.13,t)*(1.-smoothstep(.28+.33*convection,.69+.45*convection,t));
 float stratus=smoothstep(.01,.14,t)*(1.-smoothstep(.24,.47,t));
 float cumulus=smoothstep(-.032,.22,field+.034*convection)*core;
 float sheet=smoothstep(-.026,.22,weather.x+.089*billow.b-.04)*stratus;
 float tower=convection*(1.-smoothstep(.12,.38,abs(t-.96)))*smoothstep(.02,.22,field);
 float lace=smoothstep(.044,.27,weather.z+.16*shape-.093*erosion);
 float cirrus=anvil*lace*max(.06,weatherState.z);
 float overcast=viewAir.z==3.?.51*core:0.;
 return amount*(.81*cumulus+.4*sheet+.67*tower+.41*cirrus+overcast);
}
float solarCloud(vec3 pos,vec3 L,vec3 weather,float amount,float footprint){
 float tau=0.;
 // At orbital distances several shadow samples fall in one footprint.
 // Keep the vertical density integral, skip unresolved secondary rays.
 if(footprint>.75){
   float h=(length(pos)-1.)/viewAir.x;
   float left=clamp(cloudGeo.y-h,0.,.68);
   return exp(-left*amount*3.4*smoothstep(-.08,.24,weather.x));
 }
 // Increasing steps resolve nearby shading, then the rest of the deck.
 for(int i=0;i<5;i++){
   if(float(i)>=1.+airQuality.x+(airQuality.x>2.5?1.:0.))break;
   float stepH=.215*exp2(float(i)*.56);
   vec3 q=pos+L*viewAir.x*(stepH*2.7-.41);
   float h=(length(q)-1.)/viewAir.x;
   tau+=stepH*cloudDensity(q,h,weather,amount,footprint+.17*stepH);
 }
 return exp(-4.8*tau);
}
float coverSun(vec3 p,vec3 L,vec2 wind,float amount){
 if(amount<.01)return 1.;
 float mu=dot(p,L),h=mix(cloudGeo.x,cloudGeo.y,.39),r=1.+h*viewAir.x;
 if(mu<-.08)return 1.;
 vec3 pos=p+L*(sqrt(max(0.,mu*mu+r*r-1.))-mu);
 mat2 spin=mat2(wind.x,wind.y,-wind.y,wind.x);
 pos.xz=spin*pos.xz;L.xz=spin*L.xz;
 vec3 weather=forecast(normalize(pos),amount,length(fwidth(p))*.67);
 float tau=cloudDensity(pos,h,weather,amount,.72);
 if(airQuality.x>1.5){
   vec3 q=pos+L*(viewAir.x*.32/max(.24,mu));
   tau=.69*tau+.31*cloudDensity(q,(length(q)-1.)/viewAir.x,weather,amount,.28);
 }
 return .37+.63*exp(-2.32*tau/max(.52,mu));
}
`;
