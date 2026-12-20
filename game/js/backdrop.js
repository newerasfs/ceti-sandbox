/* js/backdrop.js - Camera-locked, seamless galactic sky and optical star profiles. */
const exposureMode={value:0},photoEV={value:.7};
const skyTransmission={value:1},skyStyle={value:0},skySeed={value:0},skyInside={value:0};
const skyQuadVS=`
 varying vec2 uvSky;
 void main(){uvSky=uv;gl_Position=vec4(position.xy,0.,1.);}
`;
const skyBasis=new T.Matrix3(),worldToGalaxy=new T.Matrix3();
function aimGalaxy(){
 // Frame the galactic plane behind the opening view. Its orientation is then
 // fixed in world space, including when flying to another body or system.
 const forward=C.getWorldDirection(V3());
 const pole=V3(0,1,0).addScaledVector(forward,-forward.y).normalize().applyAxisAngle(forward,.48);
 const center=forward.applyAxisAngle(pole,-.23);
 const east=V3().crossVectors(center,pole);
 skyBasis.set(center.x,pole.x,east.x,center.y,pole.y,east.y,center.z,pole.z,east.z);
 worldToGalaxy.copy(skyBasis).transpose();
}
const skyMap=new T.WebGLRenderTarget(MOB?1024:2048,MOB?512:1024,{
 depthBuffer:false,stencilBuffer:false,wrapS:T.RepeatWrapping,
 magFilter:T.LinearFilter,minFilter:T.LinearMipmapLinearFilter,generateMipmaps:true
});
const skyBake=new T.FullScreenQuad(new T.ShaderMaterial({
 depthTest:false,depthWrite:false,uniforms:{style:skyStyle,seed:skySeed,embedded:skyInside},
 vertexShader:skyQuadVS,
 fragmentShader:`
 varying vec2 uvSky;
 uniform float style,seed,embedded;
 float hash31(vec3 p){
   p=fract(p*vec3(.1031,.1030,.0973));
   p+=dot(p,p.yzx+33.33);
   return fract((p.x+p.y)*p.z);
 }
 float noise(vec3 p){
   vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
   vec2 e=vec2(0.,1.);
   return mix(mix(mix(hash31(i+e.xxx),hash31(i+e.yxx),f.x),
                  mix(hash31(i+e.xyx),hash31(i+e.yyx),f.x),f.y),
              mix(mix(hash31(i+e.xxy),hash31(i+e.yxy),f.x),
                  mix(hash31(i+e.xyy),hash31(i+e.yyy),f.x),f.y),f.z);
 }
 float clouds(vec3 p){
   return .50*noise(p)+.25*noise(p*2.08)+.13*noise(p*4.29)+
          .075*noise(p*8.81)+.045*noise(p*18.13);
 }
 void main(){
   vec2 a=(uvSky-.5)*vec2(6.2831853,3.1415927);
   vec3 g=vec3(cos(a.x)*cos(a.y),sin(a.y),sin(a.x)*cos(a.y));
   vec3 warp=vec3(noise(g*7.+8.1),noise(g*8.2-17.),noise(g*5.7+23.))-.5;
   vec3 p=g+warp*.13;
   float arms=clouds(p*11.);
   float detail=clouds(p*37.+9.);
   float grain=noise(g*420.+33.);
   float diskY=g.y+.033*sin(a.x*3.)+.018*sin(a.x*8.);
   float bulge=exp(-2.2*(1.-g.x));
   float width=.11+.11*bulge;
   float band=exp(-pow(abs(diskY)/width,1.42));
   float halo=exp(-abs(diskY)*5.)*(.25+.75*bulge);
   float emission=band*(.17+.83*pow(arms,1.35))*(.44+.56*bulge);
   float branch=abs(diskY-.036+.12*(detail-.5));
   float rift=exp(-branch/(.023+.026*bulge));
   float filaments=smoothstep(.31,.67,clouds(p*vec3(19.,37.,19.)+18.));
   float extinction=(.73*rift+.40*band)*(.20+.80*filaments);
   float clusters=pow(clamp(detail,0.,1.),2.5)*band;
   vec3 dustHue=mix(vec3(.44,.55,.81),vec3(1.,.73,.54),clamp(.17+.71*bulge+.19*(arms-.5),0.,1.));
   // Faint integrated starlight remains even in systems without gas.
   float light=.122*emission*(1.-extinction)+.038*clusters;
   vec3 sky=vec3(.003,.005,.010)+.003*arms+
     mix(vec3(.58,.68,.85),dustHue,.48)*light*(1.+.18*(grain-.5))+
     vec3(.006,.009,.016)*halo*(.48+arms);
   float tr=1.;
   if(style>.5){
     // Ray/sphere intersection in cloud coordinates. Only march through gas.
     float az=seed*6.2831853;
     vec3 axis=normalize(vec3(cos(az),.42*sin(az*3.1),sin(az)));
     vec3 center=axis*mix(2.15,.42,embedded);
     float b=dot(center,g),disc=b*b+1.-dot(center,center);
     if(disc>0. && b+sqrt(disc)>0.){
       float start=max(0.,b-sqrt(disc)),stop=b+sqrt(disc);
       const int steps=${MOB?16:28};
       float ds=(stop-start)/float(steps);
       float jitter=hash31(vec3(gl_FragCoord.xy,7.));
       vec3 offset=vec3(19.,37.,53.)*seed;
       vec3 lamp=normalize(vec3(-.62,.76,.32));
       float phase=.84/pow(1.16-.8*dot(g,lamp),1.5);
       vec3 tint=style<1.5?vec3(.23,.56,1.):style<2.5?vec3(.67,.47,.86):vec3(.96,.50,.34);
       vec3 glow=vec3(0.);
       for(int i=0;i<steps;i++){
         vec3 x=g*(start+(float(i)+jitter)*ds)-center;
         vec3 q=x*3.6+offset;
         q+=.78*(noise(q*.76+6.)-.5);
         float bulk=noise(q);
         float f=.52*bulk+.26*noise(q*2.15)+.15*noise(q*4.55)+.07*noise(q*9.3);
         float rho=smoothstep(.39,.73,f-.21*dot(x,x));
         if(rho<.002)continue;
         // Approximate optical depth toward the light at two distances.
         float shade=max(0.,noise(q+.42*lamp)-.42)+
                     .65*max(0.,noise(q+1.15*lamp)-.40);
         float lit=exp(-4.8*shade);
         float scatter=1.-exp(-ds*4.6*rho);
         vec3 hue=mix(tint,tint*.74+vec3(.24),lit*lit);
         glow+=tr*scatter*hue*(.022+.19*lit*(.64+.36*phase));
         tr*=1.-scatter;
         if(tr<.015)break;
       }
       sky=sky*tr+glow/(1.+2.2*glow);
     }
   }
   sky+=(hash31(vec3(gl_FragCoord.xy,31.))-.5)/255.;
   gl_FragColor=vec4(sky,tr);
 }`
}));
let bakedSky=-1,bakedSeed=-1,bakedInside=-1;
function refreshSky(){
 const aniso=Math.max(1,Math.min(renderTier.aniso,R.capabilities.getMaxAnisotropy()));
 if(skyMap.texture.anisotropy!==aniso){
   skyMap.dispose();skyMap.texture.anisotropy=aniso;bakedSky=-1;
 }
 if(SR.some(b=>isPulsar(b.star))){
   if(skyStyle.value)skyStyle.value=1;
 }
 if(bakedSky===skyStyle.value && bakedSeed===skySeed.value && bakedInside===skyInside.value)return;
 const target=R.getRenderTarget();
 R.setRenderTarget(skyMap);skyBake.render(R);R.setRenderTarget(target);
 bakedSky=skyStyle.value;bakedSeed=skySeed.value;bakedInside=skyInside.value;
}
const galacticBackdrop=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
 depthTest:false,depthWrite:false,uniforms:{
   skyMap:{value:skyMap.texture},unproject:{value:C.projectionMatrixInverse},
   cameraWorld:{value:C.matrixWorld},worldToGalaxy:{value:worldToGalaxy},
   transmission:skyTransmission,photo:exposureMode,ev:photoEV
 },
 vertexShader:skyQuadVS,
 fragmentShader:`
 varying vec2 uvSky;
 uniform sampler2D skyMap;
 uniform mat4 unproject,cameraWorld;
 uniform mat3 worldToGalaxy;
 uniform float transmission,photo,ev;
 void main(){
   vec4 ray=unproject*vec4(uvSky*2.-1.,1.,1.);
   vec3 g=normalize(worldToGalaxy*mat3(cameraWorld)*ray.xyz);
   vec2 uv=vec2(atan(g.z,g.x)*.15915494,asin(clamp(g.y,-1.,1.))*.31830989)+.5;
   vec3 sky=texture2D(skyMap,uv).rgb;
   gl_FragColor=vec4(sky*transmission*mix(1.,.002+.16*smoothstep(1.2,5.5,ev+dot(sky,vec3(.4,.8,.2))),photo),1.);
 }`
}));
galacticBackdrop.frustumCulled=false;galacticBackdrop.renderOrder=-100;S.add(galacticBackdrop);

// Deterministic field. Galactic stars use the same basis as the dust panorama.
const SF=(()=>{
 let seed=0x508f3210;
 const next=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const count=MOB?10000:19000,position=new Float32Array(count*3);
 const spectrum=new Float32Array(count*4),diameter=new Float32Array(count);
 for(let i=0;i<count;i++){
   const lon=(next()-.5)*Math.PI*2;
   let y=2*next()-1;
   if(i>count*.58){
     y=(next()+next()+next()-1.5)*(.17+.20*Math.exp(-Math.abs(lon)*.82));
     y+=.022*Math.sin(lon*3);
   }
   const radial=Math.sqrt(1-y*y),magnitude=next(),rare=magnitude**15,temp=next();
   const hue=temp<.17?[.67,.79,1]:temp<.61?[.94,.97,1]:temp<.91?[1,.86,.70]:[1,.68,.49];
   position.set([radial*Math.cos(lon),y,radial*Math.sin(lon)],i*3);
   spectrum.set([...hue,.041+.36*magnitude**4+.72*rare],i*4);
   diameter[i]=2.15+1.65*magnitude**4+5.4*rare;
 }
 const g=new T.BufferGeometry();
 for(const [name,data,size] of [['position',position,3],['spectrum',spectrum,4],['diameter',diameter,1]])
   g.setAttribute(name,new T.BufferAttribute(data,size));
 const points=new T.Points(g,new T.ShaderMaterial({
   depthTest:false,depthWrite:false,blending:T.AdditiveBlending,
   uniforms:{dustMap:{value:skyMap.texture},galaxyToWorld:{value:skyBasis},transmission:skyTransmission,
     pixelRatio:{value:1},photo:exposureMode,ev:photoEV},
   vertexShader:`
   attribute vec4 spectrum;
   attribute float diameter;
   uniform mat3 galaxyToWorld;
   uniform sampler2D dustMap;
   uniform float pixelRatio;
   varying vec4 star;
   void main(){
     vec3 view=mat3(viewMatrix)*galaxyToWorld*position;
     vec4 clip=projectionMatrix*vec4(view,1.);
     gl_Position=vec4(clip.xy,clip.w*.9999,clip.w);
     gl_PointSize=diameter*pixelRatio;
     star=spectrum;
     vec2 st=vec2(atan(position.z,position.x)*.15915494,asin(position.y)*.31830989)+.5;
     star.w*=.80*mix(.20,1.,texture2D(dustMap,st).a);
   }`,
   fragmentShader:`
   uniform float transmission,photo,ev;
   varying vec4 star;
   void main(){
     vec2 p=gl_PointCoord*2.-1.;
     float r2=dot(p,p),bright=smoothstep(.47,1.11,star.w);
     float image=exp(-13.5*r2)+(.09+.09*bright)*exp(-4.6*r2);
     vec2 crossGlow=exp(-abs(p)*49.)*(1.-smoothstep(vec2(.07),vec2(.91),abs(p.yx)));
     image+=.22*bright*(crossGlow.x+crossGlow.y);
     float wings=1.-smoothstep(.70,1.,r2);
     gl_FragColor=vec4(star.rgb*(star.w*image*wings*transmission*mix(1.,.0004+.26*smoothstep(1.5,5.,ev+bright*1.35),photo)),1.);
   }`
 }));
 points.frustumCulled=false;points.renderOrder=-99;S.add(points);
 return points;
})();
const GT=(()=>{const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d'),r=x.createRadialGradient(32,32,0,32,32,32);r.addColorStop(0,'rgba(255,255,255,1)');r.addColorStop(.2,'rgba(255,255,255,.5)');r.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=r;x.fillRect(0,0,64,64);return imageFilters.apply(new T.CanvasTexture(c))})();
// One neutral, apodized diffraction kernel. The source supplies all colour.
