/* js/star-shaders.js - GLSL for stars, pulsar jets and black-hole transport
 * Defines: SBF, COF, compactVS, jetVS, jetFS, pulsarFS, DKF
 * Needs:   nothing at load time (strings only)
 * (classic script: top-level const/let/function are shared globals across all js/*.js)
 */
const SBF=`
varying vec3 vO,vN,vW;
uniform vec3 col;
uniform float t,k,kelvin;
${NZ}
void main(){
 vec3 N=normalize(vN),V=normalize(cameraPosition-vW);
 float mu=clamp(dot(N,V),0.,1.);
 vec3 p=normalize(vO);
 float a=.019*t*(1.-.29*p.y*p.y)+sd;
 p.xz=mat2(cos(a),sin(a),-sin(a),cos(a))*p.xz;
 float px=max(length(dFdx(p)),length(dFdy(p)));
 if(kelvin>100000.){
   gl_FragColor=vec4(mix(vec3(.24,.57,1.),vec3(1.09,1.22,1.44),sqrt(mu))*k,1.);return;
 }
 vec3 q=p+sd;
 vec2 flow=noisePair(q*6.+t*.026)-.5;
 vec3 adv=p+.034*flow.xyx;
 vec2 cells=noisePair(adv*22.+t*.043);
 float field=n(adv*5.7+sd+.009*t)+.23*(cells.x-.5)+.19*flow.y;
 float activity=smoothstep(.57,.84,field);
 float spots=field*.91+.18*(n(adv*51.)-.5)+.12*(cells.y-.5)-.38*smoothstep(.42,.82,abs(p.y));
 float penumbra=smoothstep(.776,.887,spots);
 float umbra=smoothstep(.856,.945,spots);
 float grain=0.;
 if(px<.032){
   vec3 grid=adv*91.+1.13*cells.xyx+vec3(t*.13,0.,0.);
   vec2 bubbles=noisePair(grid);
   grain=(smoothstep(.06,.68,abs(bubbles.x-.5)*1.76)-.45)*(1.-smoothstep(.006,.032,px));
   if(px<.009)grain+=(n(grid*3.1+t*.13)-.5)*.81*(1.-smoothstep(.002,.009,px));
 }
 float convection=.17*flow.x+.2*(cells.y-.5)+.205*grain;
 float faculae=activity*(.17+.28*(1.-mu))*(1.-penumbra);
 float energy=(.90+convection+faculae)*(.48+.52*pow(mu,.56))*(1.-.38*penumbra-.34*umbra);
 vec3 tint=mix(col*col,col,.36+.64*mu);
 tint=mix(tint,vec3(1.),clamp(.08+convection*.52+faculae*.53,0.,.39));
 gl_FragColor=vec4(tint*energy*k+dither(),1.);
}`;
const COF=`
varying vec3 vO,vN,vW;
uniform vec3 col;
uniform float t,Rc,k;
${NZ}
void main(){
 vec3 V=normalize(cameraPosition-vW),N=normalize(vN);
 vec3 foot=N-dot(N,V)*V;
 float r=length(foot)*Rc,h=max(0.,r-1.);
 if(r<.995)discard;
 vec3 p=normalize(foot);
 vec2 field2=noisePair(p*6.3+sd+t*.021);
 float ray=n(p*52.+field2.x*2.+t*.085);
 float wisps=fb(p*14.+ray*.32-h*.6+t*.026);
 float halo=(.23*exp(-h*9.)+.078*exp(-h*2.7))*(.23+1.23*wisps+.39*ray);
 // Loop footpoints live on the tangent circle. Only the back face
 // contributes, so the photosphere and foreground bodies mask it.
 float arch=0.;
 if(h<.29){
   vec3 q=p*7.+sd;
   float folds=n(q+.024*t);
   float lift=.164*smoothstep(.53,.87,folds)+.021*ray;
   float line=abs(h-lift+.036*(wisps-.5));
   arch=(exp(-line*90.)+.37*exp(-line*31.))*smoothstep(.01,.06,lift)
      *(.19+.8*ray)*(1.-smoothstep(.16,.29,h));
 }
 vec3 fire=mix(col*col,col,.28);
 gl_FragColor=vec4((col*halo+fire*(.44*arch+.28*exp(-h*62.)))*k*(1.-smoothstep(1.2,1.97,h)),1.);
}`;
// A conservative screen-facing proxy. Interpolate the actual view vector,
// so turning the camera never alters the apparent angular separation.
const compactVS=`
varying vec3 eyeRay,centre;
varying float radius;
varying mat3 diskBasis;
void main(){
 centre=modelViewMatrix[3].xyz;
 radius=max(1.e-12,length(modelViewMatrix[0].xyz));
 diskBasis=mat3(modelViewMatrix)*(1./radius);
 eyeRay=centre+vec3(position.xy*radius,0.);
 gl_Position=projectionMatrix*vec4(eyeRay,1.);
}`;
// Perspective-projected ribbons follow the same spinning magnetic pole
// that supplies irradiation to the planets.
const jetVS=`
varying vec2 jet;
varying float facing,breadth;
uniform float height;
void main(){
 vec3 axis=normalize(modelViewMatrix[1].xyz);
 vec3 eye=modelViewMatrix[3].xyz;
 float radius=max(1.e-12,length(modelViewMatrix[0].xyz));
 float z=position.y;
 vec3 pos=eye+axis*z*radius;
 vec3 sight=eye/max(length(eye),1.e-12);
 vec3 crossDir=cross(axis,sight);
 vec3 across=length(crossDir)>.00001?normalize(crossDir):vec3(1.,0.,0.);
 float width=1.67+.209*abs(z);
 float pixel=abs(pos.z)*2./(height*projectionMatrix[1][1]*radius);
 breadth=max(width,3.*pixel);
 jet=vec2(position.x*breadth,z);
 facing=dot(axis,-sight);
 pos+=across*jet.x*radius;
 gl_Position=projectionMatrix*vec4(pos,1.);
}`;
const jetFS=`
uniform float pulse,emerge;
varying vec2 jet;
varying float facing,breadth;
uniform float t;
${NZ}
void main(){
 float z=abs(jet.y),side=sign(jet.y),phase=z*.037-t*1.72;
 float sway=.22*sin(z*.049-t*.64)+.084*sin(phase*.63);
 float x=jet.x/breadth-side*sway*smoothstep(0.,37.,z);
 vec2 eddy=noisePair(vec3(5.*x,z*.054-t*.62,side*3.));
 float curl=x+.132*(eddy.x-.5)+.11*sin(phase+2.7*eddy.y);
 float fibril=n(vec3(curl*24.,z*.095-t*.84,side*9.));
 float knots=fb(vec3(12.*curl,z*.041-t*.53,7.*side));
 float braid=exp(-abs(curl)*6.)*(.06+.79*fibril*fibril+.59*knots);
 float streamer=x-.21*sin(.057*z-t*.94+eddy.y);
 braid+=.33*exp(-abs(streamer)*13.)*smoothstep(.19,.62,knots);
 float flow=.75+.21*cos(phase)+.23*pow(abs(facing),5.);
 float emission=emerge*flow*${PULSAR.jetBrightness.toFixed(6)}*(1.+${PULSAR.jetPulseBoost.toFixed(6)}*pulse);
 float core=exp(-abs(x)*19.)*exp(-z*.046);
 // Short optical-depth integral across the expanding sheath.
 float scatter=0.;
 const int samples=${MOB?2:4};
 for(int i=0;i<samples;i++){
   float w=(float(i)+.5)/float(samples)-.5;
   float arc=x+.33*sin(phase*.83+4.*w);
   float density=n(vec3(arc*6.,z*.085-t*.43,side*11.+w*3.));
   scatter+=density*exp(-7.3*arc*arc-3.*w*w);
 }
 float plume=(.27+1.74*knots*knots)*scatter/float(samples)+.11*exp(-6.*x*x);
 float fade=(1.-smoothstep(142.,390.,z))/(1.+.018*z);
 vec3 c=vec3(.76,.92,1.)*core+vec3(.28,.55,1.)*braid+vec3(.18,.31,.71)*plume;
 gl_FragColor=vec4(c*emission*fade*(1.+.24*side*facing),1.);
}`;
// The opaque surface writes depth so the rear jet and the central flare
// cannot add light through a resolved pulsar.
const pulsarSurfaceFS=`
varying vec3 vN,vW;
uniform vec3 tint,centerColor;
uniform float k,core,pulse;
void main(){
 float mu=clamp(dot(normalize(vN),normalize(cameraPosition-vW)),0.,1.);
 vec3 color=mix(tint,centerColor,mu*mix(${PULSAR.quietTint.toFixed(6)},1.,pulse));
 gl_FragColor=vec4(color*core*k*mix(${PULSAR.limb.toFixed(6)},1.,mu),1.);
}`;
// The flare is a single screen-space quad attached to the rotating pole.
// Project its tangent at the star, including perspective away from screen centre.
const pulsarVS=`
${flareCloudGL}
uniform float height,extent;
varying vec2 p,jetNormal;
varying float transmission;
void main(){
 vec4 eye=modelViewMatrix[3];
 vec3 pole=normalize(modelViewMatrix[1].xyz);
 vec2 axis=pole.xy-pole.z*eye.xy/min(-1.e-12,eye.z);
 jetNormal=vec2(-axis.y,axis.x)/max(length(axis),1.e-6);
 transmission=cloudTransmission();
 p=position.xy*extent;
 gl_Position=projectionMatrix*eye;
 gl_Position.xy+=p*(2.*gl_Position.w/height)*vec2(projectionMatrix[0][0]/projectionMatrix[1][1],1.);
}`;
const pulsarFS=`
varying vec2 p,jetNormal;
varying float transmission;
uniform vec3 tint,centerColor;
uniform float core,point,gain,extent,pulse;
void main(){
 float r=length(p);
 if(r>=extent)discard;
 float pointSize=${PULSAR.pointRadiusPx.toFixed(6)}*mix(${PULSAR.pointMinScale.toFixed(6)},1.,pulse);
 float star=point*core*(1.-smoothstep(0.,pointSize,r));
 float glow=0.;
 if(gain>0.){
   float d=r/${PULSAR.bloomRadiusPx.toFixed(6)};
   float bloom=exp(-d*d);
   float angle=atan(p.y,p.x+1.e-6);
   float sector=6.2831853/${Math.max(1,PULSAR.spikeCount).toFixed(6)};
   float side=r*sin(mod(angle+.5*sector,sector)-.5*sector);
   float ray=1.-smoothstep(0.,${PULSAR.spikeWidthPx.toFixed(6)},abs(side));
   ray*=1.-smoothstep(0.,${PULSAR.spikeLengthPx.toFixed(6)},r);
   float light=bloom+${(PULSAR.spikeCount?PULSAR.spikeGain:0).toFixed(6)}*ray;
   ${PULSAR.ringStrength>0?`
   // Optional blue fringe. Dispersion widens the band without splitting RGB.
   float band=(r-${PULSAR.ringRadiusPx.toFixed(6)})/${(PULSAR.ringWidthPx+PULSAR.dispersion).toFixed(6)};
   light+=${PULSAR.ringStrength.toFixed(6)}*exp(-band*band);`:''}
   float across=abs(dot(p,jetNormal));
   float mask=1.-smoothstep(0.,${PULSAR.jetHalfWidth.toFixed(6)}*r+1.e-6,across);
   glow=gain*min(1.,light)*(1.-${PULSAR.jetAttenuation.toFixed(6)}*mask);
 }
 vec3 rgb=mix(tint,centerColor,mix(${PULSAR.quietTint.toFixed(6)},1.,pulse))*star+tint*glow;
 gl_FragColor=vec4(rgb*transmission*min(1.,${PULSAR.coreMax.toFixed(6)}/max(rgb.b,1.e-6)),1.);
}`;
// March only the emitting sections of each geodesic. The lookup encodes
// the inbound radial solution, its mirror angle and the asymptotic bend.
const DKF=NZ+`
varying vec3 eyeRay,centre;
varying float radius;
varying mat3 diskBasis;
uniform sampler2D palette,panorama,skyStars;
uniform highp sampler2D orbits;
uniform vec2 tableSize;
uniform mat3 toGalaxy;
uniform vec3 ringTint;
uniform float t,thermal,powerK,skyGain,focalPx,air,emerge;
uniform int samples;
${Object.entries(BH_OPTICS).map(([name,value])=>'const float bh_'+name+'='+value.toFixed(9)+';').join('\n')}
const float bhPi=3.141592654;
vec2 unpackPair(vec4 v){return (v.rb*256.+v.ga)/257.;}
vec3 hue(float p){
 return texture2D(palette,vec2(clamp(p,0.,1.),.5)).rgb;
}
float orbitX(float b){
 float side=step(1.,b);
 float f=sqrt(abs(b-1.)/mix(1.,bh_lensExtent-1.,side));
 float col=mix(1.-f,f,side)*(.5*tableSize.x-1.)+side*.5*tableSize.x;
 return (col+.5)/tableSize.x;
}
vec3 distantSky(vec3 ray,vec3 radial,float x){
 vec2 cs=2.*unpackPair(texture2D(orbits,vec2(x,1.-.5/tableSize.y)))-1.;
 cs=dot(cs,cs)>.0001?normalize(cs):vec2(1.,0.);
 vec3 g=normalize(toGalaxy*(cs.x*ray-cs.y*radial));
 vec2 uv=vec2(atan(g.z,g.x+1.e-9)*.15915494,asin(clamp(g.y,-1.,1.))*.31830989)+.5;
 vec4 sky=texture2D(panorama,uv);
 return skyGain*(sky.rgb+sky.a*texture2D(skyStars,uv).rgb);
}
// Return source radiance and extinction per optical scale height.
// Interpolate two rotating noise fields to bound differential shear.
vec4 plasma(vec3 p,float r,float height,float angular,float detail){
 float f=(r-bh_isco)/(bh_outer-bh_isco),hot=1.-smoothstep(.0,.68,f);
 float omega=5.*pow(bh_isco/r,1.5);
 vec2 angle=.23*t*(floor(omega)+vec2(0.,1.))+2.7*log(r);
 vec2 s=sin(angle),c=cos(angle);
 vec2 a=p.x*c-p.z*s,b=p.x*s+p.z*c;
 float z=height*.64+r*1.6;
 vec2 eddy=mix(noisePair(vec3(a.x*3.,b.x*3.,z)),noisePair(vec3(a.y*3.,b.y*3.,z)),smoothstep(0.,1.,fract(omega)));
 float shear=r+.31*eddy.x+.11*eddy.y;
 vec2 curls=noisePair(vec3(p.xz*15.,r*3.+eddy.y*1.6)+.28*t);
 float streak=n(vec3(p.xz*6.,shear*7.+height*.37+.79*curls.y));
 float strand=n(vec3(p.xz*11.,shear*19.+streak+curls.x));
 float fire=.14+.9*eddy.y+.48*eddy.x+detail*(.71*(streak-.5)+.44*(strand-.5)+.52*(curls.x-.5));
 fire*=.67+.61*smoothstep(.22,.79,eddy.x*.48+streak*.32+curls.y*.20);
 float density=smoothstep(bh_isco,bh_isco+bh_innerFade,r)*
     (1.-smoothstep(bh_outer-bh_outerFade,bh_outer,r))*exp(-3.7*height*height);
 // Frequency ratio for a circular emitter in Schwarzschild coordinates.
 float g=sqrt(max(.01,1.-1.5/r))/max(.35,1.-angular/sqrt(2.*r*r*r));
 float beam=mix(1.,clamp(g*g*g,.2,3.8),.58);
 vec3 tint=hue(thermal+.24*(f-.29)-.27*log(g)+.09*(.9-fire));
 tint=mix(tint,vec3(1.,.945,.84),.14*hot);
 float heat=sqrt(max(0.,17.65*pow(bh_isco/r,3.)*(1.-sqrt(bh_isco/r))));
 return vec4(tint*beam*max(.04,fire)*(.29+1.07*heat),density*bh_opacity*(.53+.82*eddy.x));
}
void march(inout vec4 L,vec2 span,vec2 ann,float x,float sweep,vec3 axis,vec3 tangent,
           float impact,float detail,int count){
 float ds=clamp((span.y-span.x)/float(count),0.,.65);
 if(ds<=0.)return;
 float angular=cross(tangent,axis).y*impact;
 for(int i=0;i<12;i++){
   if(i>=count||L.a<.004)break;
   float a=span.x+(float(i)+.5)*ds;
   float phase=min(a,sweep-a);
   float row=clamp((phase-ann.x)/max(.000001,ann.y-ann.x),0.,1.);
   float u=unpackPair(texture2D(orbits,vec2(x,(2.5+row*(tableSize.y-4.))/tableSize.y))).x;
   float r=clamp(bh_isco/max(.001,u),bh_isco,bh_outer);
   vec3 p=axis*cos(a)+tangent*sin(a);
   float height=p.y/bh_halfThickness;
   if(abs(height)>1.35)continue;
   vec4 gas=plasma(p,r,height,angular,detail);
   float tau=gas.a*min(4.,ds*r/(impact*bh_halfThickness));
   float weight=L.a*(1.-exp(-tau));
   L.rgb+=weight*gas.rgb;
   L.a-=weight;
 }
}
void branch(inout vec4 L,vec2 span,vec2 ann,float x,float sweep,vec3 axis,vec3 tangent,
            float impact,float detail){
 if(span.y<=span.x)return;
 float amplitude=length(vec2(axis.y,tangent.y));
 if(amplitude<1.36*bh_halfThickness){
   march(L,span,ann,x,sweep,axis,tangent,impact,detail,2*samples);
   return;
 }
 // Clip the march to the slab around each real disk crossing.
 float halfArc=asin(clamp(1.35*bh_halfThickness/amplitude,0.,1.));
 float root=atan(-axis.y,tangent.y);
 root+=bhPi*ceil((span.x-halfArc-root)/bhPi);
 for(int j=0;j<2;j++){
   if(root-halfArc>=span.y)break;
   // Smooth the switch between radial and vertical clipping.
   float k=min(.13,.4*halfArc);
   vec2 ends=vec2(root-halfArc,root+halfArc);
   vec2 h=max(vec2(0.),k-abs(span-ends))/k;
   vec2 range=vec2(max(span.x,ends.x),min(span.y,ends.y))+vec2(1.,-1.)*.25*k*h*h;
   march(L,range,ann,x,sweep,axis,tangent,impact,detail,samples);
   root+=bhPi;
 }
}
void main(){
 float distanceEye=max(1.e-10,length(centre));
 if(centre.z>=0.||distanceEye<=radius*.39)discard;
 vec3 ray=eyeRay/max(1.e-12,length(eyeRay)),eye=-centre/distanceEye;
 vec3 offset=cross(eye,cross(ray,eye));
 float sine=length(offset),ratio=radius/distanceEye;
 float lensScale=ratio*sqrt(max(.1,1.-ratio/bh_critical));
 float b=sine/max(.0000001,lensScale);
 if(b>=bh_lensExtent||dot(ray,eye)>=0.)discard;
 float pixel=clamp(1./max(1.,focalPx*lensScale),.0001,.75);
 // The inbound branch can cross radiating gas even when the ray
 // terminates at the horizon. Only escaped rays see the far side.
 vec3 tangent=offset/max(1.e-12,sine);
 vec3 radial=tangent*(-dot(ray,eye))+eye*sine;
 // Keep the radial limit resolvable in the packed lookup table.
 float sampledB=max(b,.002);
 float x=orbitX(sampledB),impact=sampledB*bh_critical;
 float sweep=unpackPair(texture2D(orbits,vec2(x,1.5/tableSize.y))).x*bh_maxSweep;
 vec2 ann=unpackPair(texture2D(orbits,vec2(x,.5/tableSize.y)))*bhPi;
 // Rotate the inbound solution to the observer's finite radius.
 float phase=asin(clamp(sine,0.,1.));
 vec3 axis=(eye*cos(phase)-tangent*sin(phase))*diskBasis;
 vec3 along=(eye*sin(phase)+tangent*cos(phase))*diskBasis;
 float detail=smoothstep(4.,56.,1./pixel);
 vec4 L=vec4(0.,0.,0.,1.);
 float frontTransmission=1.;
 if(ann.y>ann.x){
   branch(L,vec2(max(phase,ann.x),ann.y),ann,x,max(sweep,2.*ann.y),axis,along,impact,detail);
   frontTransmission=L.a;
   if(b>1.&&sweep>2.*ann.x&&L.a>.004){
     vec4 first=L;
     branch(L,sweep-ann.yx,ann,x,sweep,axis,along,impact,detail);
     L=mix(first,L,smoothstep(.22,1.4,(b-1.)/pixel));
   }
 }
 float d=abs(b-1.),width=max(bh_ringWidth,pixel*bh_ringPixels);
 float ring=1.-smoothstep(0.,width,d);
 // A faint critical image is behind the near sheet. HDR highlights
 // and bloom originate across the emitting disk.
 float criticalImage=(.46*ring+.055*exp(-23.*d))*frontTransmission;
 vec3 color=powerK*(1.85*L.rgb+criticalImage*ringTint)*(1.-.12*air);
 if(b>1.&&L.a>.002)color+=L.a*smoothstep(0.,pixel,b-1.)*distantSky(ray,radial,x);
 float peak=max(color.r,max(color.g,color.b));
 float room=bh_hdrLimit-bh_hdrKnee;
 if(peak>bh_hdrKnee)color*=(bh_hdrKnee+room*(1.-exp((bh_hdrKnee-peak)/room)))/peak;
 gl_FragColor=vec4(color,emerge*(1.-smoothstep(bh_lensFadeStart,bh_lensExtent,b)));
}`;
