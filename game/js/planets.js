const FS=`
#define CETI_FRAGMENT 1
${atlasCoords}
${transferGL}
${MOB?'#define NHS 3':'#define NHS 6'}
varying vec3 vO,vN,vW,vC,vSun;
uniform vec4 hsA[6],hsB[6];
${faultGL}
${thermalGL}
uniform vec3 uL,c1,c2,jd;
uniform float hx,jv,lv,bd,rr,nl,tm,pulseWorld;
uniform vec4 sp[20];
uniform vec3 sc[20];
uniform vec2 pgFade,wind;
uniform vec4 geology,province;
uniform float cloudAmount,cloudR;
${NZ}
${atlasLand}
${weatherGL}
${opticsGL}
${ringShadowGL}
uniform vec4 surveyCut;
uniform float capBlend;
vec3 pgFire(float temp){return radiant(temp);}
#ifdef PG
uniform sampler2D pgA,pgB;
uniform float pgDebug;
varying vec3 pgCell;
varying vec4 pgWeather,pgMatter,pgPaint;
#endif
// Tangent-plane cyclones. The signed radius determines the handedness.
// These are geometric coordinate transforms, with no fBm inside the loop.
uniform vec4 zones,polarCaps;
uniform float gasSource;
vec2 jetCascade(vec3 q,float footprint){
 vec2 v=vec2(0.);
 float a=.56;
 for(int octaveIndex=0;octaveIndex<4;octaveIndex++){
   v+=a*(noisePair(q)-.5)*(1.-smoothstep(.28,1.3,footprint));
   footprint*=2.025;
   q=octave(q)+vec3(3.1,-.7,1.9);
   a*=.52;
 }
 return v;
}
uniform vec3 mist,belt,depthTint,oval;
uniform vec4 vortex[${MOB?5:8}];
vec3 jets(vec3 p){
 float phase=weatherState.x;
 float eye=0.,wall=0.,wake=0.;
 vec3 q=p;
 for(int i=0;i<${MOB?5:8};i++){
   if(float(i)>=zones.z)break;
   vec4 storm=vortex[i];
   vec3 axis=normalize(storm.xyz);
   float a=.14*sin(phase+axis.y*7.);
   axis.xz=mat2(cos(a),sin(a),-sin(a),cos(a))*axis.xz;
   float size=abs(storm.w);
   if(dot(p,axis)<1.-2.9*size*size)continue;
   vec3 east=normalize(vec3(-axis.z,0.,axis.x)),north=cross(axis,east);
   float squeeze=1.13+fract(13.*storm.x)*1.28;
   vec2 xy=vec2(dot(p,east),dot(p,north)*squeeze)/size;
   float r=length(xy),spin=sign(storm.w);
   float t=(1.62+1.45*zones.y)*spin*(1.-smoothstep(.0,2.1,r));
   vec2 v=mat2(cos(t),sin(t),-sin(t),cos(t))*xy;
   vec2 d=v-xy;
   q+=size*(east*d.x+north*d.y/squeeze);
   // Diffuse oval with a feathered rim. Avoid thin, high-contrast eye walls.
   float spiral=.06*sin(9.*r+3.*v.x+spin*sin(phase))*(1.-smoothstep(.8,2.,r));
   r+=spiral;
   eye=max(eye,1.-smoothstep(.12,1.14,r));
   wall=max(wall,1.-smoothstep(.04,.55,abs(r-1.)));
   wake+=spiral;
 }
 q=normalize(q);
 float px=max(length(dFdx(q)),length(dFdy(q)));
 float ice=polarCaps.w;
 float shear=zones.y;
 vec2 flow=jetCascade(q*vec3(3.2,6.,3.2)+sd,px*6.);
 vec3 stream=q*vec3(10.,23.,10.)+sd+vec3(0.,phase*.17,0.);
 vec2 curl=jetCascade(stream+shear*vec3(flow.y,flow.x,-flow.y)*1.75,px*23.);
 // Differential rotation stretches nested eddies along each jet. Latitude
 // is a Cartesian component, even inside the polar vortices.
 float pole=smoothstep(.72,1.,abs(q.y));
 float lat=q.y+(1.-pole)*shear*(.052*flow.x+.022*curl.y);
 float phaseJet=zones.x*lat+sd+1.25*sin(5.3*lat+sd)+shear*flow.y;
 float span=max(.00001,fwidth(phaseJet));
 float jet=sin(phaseJet);
 float jetsAA=1.-smoothstep(.95,3.8,span);
 float narrow=1.-smoothstep(.28,1.35,span);
 float streak=sin(phaseJet*2.39+sd+2.2*curl.x)+.54*sin(phaseJet*4.77+flow.y*4.);
 float roll=sin(lat*9.+sd*.53)+.53*cos(19.*lat-sd);
 float width=mix(.72,1.29,zones.w);
 float band=.5+.115*roll+(.212*width*jet*jetsAA+.088*streak*narrow)*mix(1.,.55,ice);
 band+=shear*(.39*flow.x+.43*curl.x+.17*curl.y);
 vec3 drift=q;
 float angle=sd+.054*jet+.082*flow.y+.032*curl.x+.031*sin(phase+lat*3.);
 drift.xz=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*q.xz;
 drift.y+=lat-q.y;
 vec2 puff=noisePair(drift*vec3(46.,111.,46.)+sd+1.72*curl.xyx)-.5;
 float resolved=1.-smoothstep(.002,.016,px);
 band+=.24*resolved*puff.y*shear;
 if(gasSource>.5){
   // Take only achromatic structure from the drifting deck. No borrowed
   // colour, geographic orientation or fixed storm placement.
   vec3 texel=atlasTex(chartPaint,normalize(drift)).rgb;
   float light=dot(texel,vec3(.27,.58,.15));
   band+=.32*(.71-light);
 }
 float cap=smoothstep(q.y>0.?polarCaps.x:polarCaps.y,1.,abs(q.y)+.07*flow.y+.025*curl.y);
 band=mix(band,.16+.71*polarCaps.z+.63*flow.y+.23*curl.x,.86*cap);
 vec3 c=mix(mist,belt,smoothstep(.02,.57,band));
 c=mix(c,depthTint,smoothstep(.46,1.04,band));
 float visible=1.-smoothstep(.015,.09,px);
 c=mix(c,oval,eye*mix(.89,.7,ice)*visible);
 c=mix(c,mist,.44*wall*visible);
 c*=1.+.15*curl.x+.10*flow.y+.43*wake*visible+.17*resolved*puff.x;
 float nearView=1.-smoothstep(.00035,.002,px);
 if(nearView>.001){
   vec3 eddy=q*731.+sd+puff.xyx;
   vec2 puffs=noisePair(eddy)-.5;
   vec2 fine=noisePair(eddy*9.7+puffs.yxy*2.)-.5;
   c*=1.+nearView*(.17*puffs.x+.095*puffs.y+.07*fine.y*(1.-smoothstep(.00004,.00019,px)));
 }
 return max(c,vec3(.01));
}
${cloudFieldGL}
float shadow(vec3 p,float sun){
 return coverSun(p,vSun,wind,cloudAmount*(bd>.5?.34:1.));
}
void main(){
 vec3 p=normalize(vO),V=normalize(cameraPosition-vW),N=normalize(vN);
 if(surveyCut.w>0.&&1.-dot(p,surveyCut.xyz)<surveyCut.w&&capBlend>=1.)discard;
 float sun=dot(N,uL),nv=clamp(dot(N,V),0.,1.);
 float day=daylight(sun);
 float water=0.,snow=0.,melt=0.,glow=0.,strength=1.,mineral=.5,state=0.;
 float temp=geology.z,delta=0.,frost=0.;
 float px=max(length(dFdx(p)),length(dFdy(p)));
 vec3 col,spec=vec3(0.);
 float slopes=1.,ventLight=0.,height=0.;
 float grain=.5,ridge=.5;
 #ifdef PG
 if(pgDebug>.5){
   vec4 a=texture2D(pgA,pgCell.xy),b=texture2D(pgB,pgCell.xy);
   float land=chartInfo.x>0.?step(.0,atlasBed(p,0.)):mod(floor(255.*a.a+.5),2.);
   vec3 tint=mix(vec3(.04,.31,.63),vec3(.61,.8,.42),land);
   if(pgDebug>1.5)tint=.47+.37*cos(vec3(.2,2.4,4.6)+floor(255.*b.b+.5)*2.39996);
   float boundary=1.-smoothstep(.0,max(.016,fwidth(pgCell.z)),pgCell.z);
   gl_FragColor=vec4(day*tint*(1.-.55*boundary)*(.65+.35*max(0.,sun)),pgFade.x);return;
 }
 temp=pgWeather.x;
 #ifdef PG_BYTE
 delta=pgWeather.y-128./255.;
 #else
 delta=pgWeather.y-.5;
 #endif
 frost=pgWeather.z;melt=pgWeather.w;
 strength=pgMatter.x;glow=pgMatter.y;mineral=pgMatter.z;state=pgMatter.w;
 #endif
 if(chartInfo.x>0.&&bd<.5){
   height=visibleBed(p,delta,px);
   float width=max(.5,fwidth(height)*.52);
   water=chartInfo.z*(1.-smoothstep(-width,width,height));
   vec4 soil=atlasSoil(p,height);
   snow=soil.a;
   grain=fb(p*148.+sd);
   col=exposedRock(atlasColor(p,height,water,soil),p,px,vSun,1.-water);
   // Рудные пояса остаются в системе координат планеты.
   float resolved=1.-smoothstep(.00052,.003,px);
   if(resolved>.0){
     vec3 q=p*(104.+geotype.y*9.)+sd;
     vec2 knot=noisePair(q);
     float vein=1.-smoothstep(.015,.12,abs(knot.x-.51+.32*(knot.y-.5)));
     float crust=geotype.x==1.?smoothstep(.52,.89,knot.y):vein;
     float mass=resolved*(1.-water*(1.-snow));
     col=mix(col,mix(bedrock,seamTint,crust),mass*(.075+.13*crust));
     col*=1.+mass*(knot.x-.5)*.24;
     ventLight=mass*geotype.w*crust*.19;
   }
   ridge=smoothstep(.02,.19,height/chartInfo.w);
   slopes=atlasSlope(p,vSun,height,delta,water,px);
   spec=atlasGlint(N,V,uL,water*(1.-snow),day);
 }else if(bd>.5){
   if(chartInfo.x>0.&&gasSource<.5){
     vec3 base=atlasTex(chartPaint,p).rgb;
     if(chartMode.y<1.)base=mix(atlasTex(chartOld,p).rgb,base,chartMode.y);
     // The catalogue giants already have measured bands and storms.
     if(chartMode.x==7.){
       // The mosaic records bright cloud tops in a narrow tonal range.
       // Recover contrast around the midtones without drawing new features.
       vec3 mid=vec3(.75,.70,.64);
       base=mid*.94+1.48*(base-mid);
       float lum=dot(base,vec3(.2126,.7152,.0722));
       base=mix(vec3(lum),base,1.12);
     }
     col=max(base,vec3(.0));
   }else if(chartMode.x>.5){
     // During a system reset the local preview can be one frame late.
     // Never give a catalogue planet randomly generated storms.
     col=c1;
   }else{
     // Convert the designed display swatches to material reflectance
     // before the shared exposure curve, preserving saturated belts.
     vec3 pigment=jets(p);
     col=pigment*(.39+1.06*pigment);
   }
   // У гигантов вместо грунта разрешаются волны в облачном слое.
   if(chartMode.x<.5){
   float resolved=1.-smoothstep(.00065,.004,px);
   vec3 stream=p*vec3(41.,geotype.y*9.,41.)+sd;
   stream.xz+=weatherState.x*vec2(.21,-.13);
   vec2 belts=noisePair(stream);
   vec2 fleck=noisePair(stream.zxy*4.2+belts.xyx*2.7)-.5;
   float foam=smoothstep(.45,.94,belts.y+.41*fleck.x);
   float strands=geotype.x<9.5?fleck.x:geotype.x<10.5?belts.x-.5:foam-.5;
   col=mix(col,seamTint,.08*resolved*foam);
   col*=1.+.19*resolved*strands;
   }
 }else{
   // An unresolved marker or a pending Solar System image has no
   // alternate geography. Display only the mean material until published.
   col=mix(c1,c2,clamp(geology.w,0.,1.));
 }
 #ifdef PG
 col=col*(1.-.41*pgPaint.w)+pgPaint.xyz*.41;
 #else
 for(int i=0;i<20;i++){
   float w=sp[i].w;
   if(w>0.)col=mix(col,sc[i],(1.-smoothstep(w*.45,w,distance(p,sp[i].xyz)))*(.6+.4*n(p*50.)));
 }
 #endif
 vec3 illumination=pgxShade((vW-ringCenter)/rr);
 vec3 diffuse=surfaceLight(sun);
 if(diskWeight>0.){
   vec3 extended=vec3(0.);
   for(int i=0;i<8;i++)extended+=surfaceLight(dot(N,diskLight[i]))*.125;
   diffuse=mix(diffuse,extended,diskWeight);
 }
 vec3 o=(col*diffuse*slopes+spec)*illumination*shadow(p,sun)+seamTint*ventLight;
 o+=col*vec3(.45,.65,1.)*jv*smoothstep(-.2,.5,dot(N,jd));
 if(chartInfo.x>0.)o+=vec3(1.,.69,.34)*texture2D(chartData,atlasUV(p)).a*.43*(1.-smoothstep(-.32,-.06,sun))*(1.-melt);
 else if(nl>.0&&(sun<.25||illumination.g<.85)){
   float network=fb(p*37.+sd);
   float lights=smoothstep(.56,.71,network)*smoothstep(.57,.91,n(p*274.+sd));
   o+=vec3(1.,.68,.27)*nl*.32*lights*(1.-illumination.g*smoothstep(-.28,.19,sun))*(1.-water)*(1.-snow)*(1.-melt);
 }
 #ifdef PG
 if(world.x<.5&&(temp>765.||glow>.001||melt>.001)){
   float crack=smoothstep(.8,.96,1.-abs(2.*fb(p*9.+sd)-1.))*(1.-strength);
   float lava=.1+.46*grain+.26*melt+.25*crack+.29*ridge;
   o*=1.-max(.78*max(melt,crack),.96*smoothstep(1000.,1730.,temp));
   o+=pgFire(temp)*lava+vec3(1.,.32,.045)*glow*(.4+crack+grain);
 }
 #else
 float l=day;
{float hv=hx*.3,rg=0.;for(int i=0;i<NHS;i++){vec4 A=hsA[i],Q=hsB[i];if(A.w<=0.&&Q.z<=0.)continue;float an=acos(clamp(dot(p,A.xyz),-1.,1.));hv+=A.w*exp(-an*an/(Q.x*Q.x+1e-4));if(Q.y>=0.){float fa=Q.y<3.14159?Q.y:6.28318-Q.y,dd=(an-fa)/(.07+.1*fa);rg+=Q.z*exp(-dd*dd);}}
if(hv>.003||rg>.003){hv=min(hv,1.2);float hn=smoothstep(.3,.7,fb(p*5.+sd+tm*.004)),cr2=smoothstep(.62,.98,1.-abs(2.*fb(p*9.+sd*2.)-1.)),lm=dot(col,vec3(.3,.59,.11)),rm=pow(1.-max(dot(N,V),0.),2.),hh=hv*(.35+.65*hn);
vec3 hg=mix(vec3(.75,.09,.02),vec3(1.,.5,.12),smoothstep(.15,.6,hh));hg=mix(hg,vec3(1.,.78,.45),smoothstep(.7,1.1,hh)*.55);
o=mix(o,o*vec3(.5,.38,.33),min(hv,1.)*.55);o+=hg*hh*(.12+.55*cr2+.35*lm)*(.7+.6*rm)+vec3(1.,.72,.42)*rg*(.15+.45*lm)*(.4+.6*l);}}
 if(tl>.01&&geology.w<.03){
   float tt=dot(p,ss)+.12*(fb(p*7.+sd)-.5);
   o=mix(o,o*vec3(.6,.48,.4)+.015*illumination,smoothstep(.45,.95,tt)*tl);
   o=mix(o,vec3(.82,.9,1.)*(.05+1.05*l)*illumination,(1.-smoothstep(-.5,-.12,tt))*tl*.8);
 }
 if(world.x<.5&&lv>.0)o+=vec3(1.,.35,.05)*lv*smoothstep(.5,.62,fb(p*6.+3.))*(1.-.7*l);
 #endif
 if(bd<.5||faults>0.){
   vec4 hit=faults>0.?texture2D(faultMap,faultUV(p)):vec4(0.);
   float wear=hit.b*faults,interior=smoothstep(.04,.51,hit.a)*faults;
   float metal=smoothstep(.57,.98,hit.a)*faults;
   float K=hit.g*5400.*faults;
   float liquid=smoothstep(1190.,1860.,K);
   vec3 coords=p*18.+sd;
   float crust=fb(coords+2.6*fb(coords*.32));
   float vein=1.-smoothstep(.012,.11,abs(crust-.52));
   float grit=grain-.5;
   vec3 base=mix(col, mix(vec3(.18,.065,.028),vec3(.57,.48,.39),metal),interior);
   base*=1.+.32*grit-.48*wear;
   float rough=clamp(.83-.56*water-.26*metal-.45*liquid+.16*grit,.17,.98);
   // Normal map from the gradient of a triplanar height field, including
   // subpixel-filtered folds in the cooling skin.
   vec3 tx=dFdx(vW),ty=dFdy(vW);
   vec3 face=normalize(cross(tx,ty)+1.e-24*N);
   if(dot(face,N)<0.)face=-face;
   vec3 normal=mix(N,face,.67*faults);
   float relief=(.24*crust+.18*grit+wear*.15*vein)*(1.-water*.92);
   normal=normalize(normal-normalize(tx+N*1.e-22)*dFdx(relief)-normalize(ty+N*1.e-22)*dFdy(relief));
   vec3 rock=microSurface(max(vec3(.01),base),normal,V,uL,rough,metal*.78);
   float coverage=max(interior,max(wear,liquid));
   float blend=mix(.16*(1.-water),1.,coverage);
   o=mix(o,rock*illumination*shadow(p,sun),blend);
   // An optically thick melt has a cooler, patchy skin. Exposed veins
   // radiate at the liquid temperature and the skin cools first.
   float skin=smoothstep(.32,.68,crust+.16*grit);
   float exposed=clamp(.12+.62*vein+.46*skin+.12*wear,0.,1.);
   float colorK=min(K,1350.+1350.*exposed+410.*grit);
   o+=radiant(colorK)*(.09+exposed*exposed*.96);
 }
 o=max(o,vec3(0.));
 if(at>.00001){
   // Interpolating vertex radius across a triangle subtracts the sagitta,
   // sometimes several scale heights. Resolve the physical datum per pixel.
   vec3 endPoint=p;
   if(chartInfo.x>0.&&bd<.5){
     float bed=height;
     endPoint*=1.+(chartInfo.z>.001?max(0.,bed):bed)/chartInfo.y;
   }
   vec3 outward=vC-endPoint;
   o=throughAir(o,endPoint,normalize(outward),length(outward),vSun,illumination);
 }
 // Integrate an unresolved curtain across the pixel. A surface decal
 // with no slant extinction produced isolated green edge pixels at night.
 if(pulseWorld>.5)o*=vec3(.69,.78,.97)*(.9+.075*sin(tm*13.2));
 if(world.w>.0&&sun<.13&&at>.002&&abs(p.y)>.48){
   vec3 pole=normalize(vec3(.15*sin(sd),1.,.21*cos(sd)));
   float ml=abs(dot(p,pole));
   vec3 q=p*5.2+vec3(sd,tm*.053,0.);
   float drift=n(q)+.32*n(q*3.1);
   float oval=ml-(.79+.121*world.y)-.117*(drift-.6);
   float width=sqrt(.00023+.54*px*px);
   float beam=.015/width*exp(-abs(oval)/width);
   float ribbons=mix(n(q*vec3(13.,2.,13.)+tm*.13),.5,smoothstep(.004,.023,px));
   vec3 hue=mix(vec3(.08,.99,.69),vec3(.49,.32,1.),smoothstep(-.018,.027,oval+.024*(biosphere.w-.5)));
   if(pulseWorld>.5)hue=mix(vec3(.12,.95,1.),vec3(.94,.14,1.),.5+.5*sin(tm*13.2+drift*4.));
   float slant=exp(-.31/max(.001,nv));
   o+=hue*beam*(.17+.54*ribbons)*world.w*(1.-smoothstep(-.38,.13,sun))*min(1.,at*2.7)*slant;
 }


 #ifdef PG
 // Incoming terrain can extend beyond the outgoing sphere at the
 // horizon. Write full limb radiance wherever it already writes depth.
 float opacity=mix(1.,pgFade.x,smoothstep(.15,.295,nv));
 gl_FragColor=vec4(o+dither(),opacity);
 #else
 gl_FragColor=vec4(o+dither(),1.);
 #endif
}
`;
const shellGL=`
varying vec3 vO,vN,vW,vC,vSun;
uniform vec3 uL;
uniform vec2 pgFade;
${NZ}
${opticsGL}
`;
const CF=`${shellGL}
${preciseDepth?spaceDepthGL:''}
#define CETI_FRAGMENT 1
${atlasCoords}
${transferGL}
${ringShadowGL}
${weatherGL}
${cloudFieldGL}
uniform float rr,cloudR,cloudK,bd;
// Intersection distances are computed against analytic radii. The mesh
// is a conservative proxy and never determines the density boundary.
void main(){
 vec3 ray=normalize(vO-vC),eye=vC*cloudR;
 float r=length(eye),t=-dot(eye,ray);
 ${preciseDepth?'':'if((r>=cloudR)==(dot(ray,vO)>0.))discard;'}
 vec3 foot=eye+ray*t;
 float d2=dot(foot,foot);
 float outer=1.+(cloudGeo.z+.33)*viewAir.x,base=1.+cloudGeo.x*viewAir.x;
 if(d2>=outer*outer)discard;
 float halfD=sqrt(outer*outer-d2),lo=max(0.,t-halfD),hi=t+halfD;
 float inner=sqrt(max(0.,base*base-d2));
 if(d2<base*base){
   if(r<base){
     if(t>0.&&d2<1.)discard;
     lo=max(lo,t+inner);
   }else if(t>0.)hi=min(hi,t-inner);
 }
 if(hi<=lo)discard;
 float distanceH=(hi-lo)/viewAir.x;
 float pixel=length(fwidth(ray))*.65;
 float footprint=pixel*(lo+hi)*.5/viewAir.x;
 vec3 a=normalize(eye+ray*mix(lo,hi,.18)),b=normalize(eye+ray*mix(lo,hi,.82));
 vec3 front=forecast(a,cloudK,footprint*viewAir.x);
 vec3 back=distanceH>2.6?forecast(b,cloudK,footprint*viewAir.x):front;
 if(max(max(front.x,front.z),max(back.x,back.z))<-.19&&distanceH<2.6&&viewAir.z!=3.)discard;
 float steps=min(26.,airQuality.y+floor(airQuality.x*1.5*smoothstep(3.,22.,distanceH)));
 // At subpixel cloud scales spend the budget on the vertical profile.
 // Sample the synoptic map at the ends and the middle of grazing paths.
 float farCloud=airQuality.x==1.?smoothstep(.24,.87,footprint):0.;
 if(farCloud>0.)steps=max(5.,floor(steps*(1.-.44*farCloud)+.5));
 bool sparse=distanceH>5.&&farCloud>.5;
 vec3 middle=sparse?forecast(normalize(eye+ray*(lo+hi)*.5),cloudK,footprint*viewAir.x):front;
 float ds=(hi-lo)/steps;
 float jitter=dither()*255.*mix(.045,.012,smoothstep(.04,.4,footprint));
 vec3 sum=vec3(0.);
 float trans=1.,depth=0.,mu=dot(ray,vSun);
 float lining=min(5.,aerosolPhase(mu,.74));
 float extinction=bd>.5?1.26:mix(6.4,3.5,cloudSurvey*chartMode.y);
 for(int i=0;i<26;i++){
   if(float(i)>=steps||trans<.016)break;
   float f=(float(i)+.5+jitter)/steps;
   vec3 pos=eye+ray*(lo+f*(hi-lo));
   float z=(length(pos)-1.)/viewAir.x;
   vec3 weather=mix(front,back,smoothstep(.06,.94,f));
   if(sparse)weather=mix(weather,middle,1.-smoothstep(.0,.37,abs(f-.5)));
   else if(distanceH>5.)weather=forecast(normalize(pos),cloudK,footprint*viewAir.x);
   float rho=cloudDensity(pos,z,weather,cloudK,footprint);
   if(rho<.0005)continue;
   float alpha=1.-exp(-rho*ds/viewAir.x*extinction);
   float sun=dot(normalize(pos),vSun);
   float visibility=solarCloud(pos,vSun,weather,cloudK,footprint);
   float day=smoothstep(-.105,.28,sun+sqrt(max(0.,2.*z*viewAir.x)));
   vec3 beam=skyBeam(max(0.,z),sun);
   float silver=lining*.21*visibility*(1.-alpha);
   vec3 direct=beam*(.22+.89*sqrt(max(0.,sun)))*(.34+.99*visibility+silver);
   vec3 bounce=vec3(.22,.279,.385)*day*(.63+.45*visibility);
   vec3 tint=mix(vec3(1.),airM,airOpt.w);
   vec3 light=(direct+bounce)*tint*1.12;
   light*=smoothstep(-.075,.135,sun+.21*sqrt(max(0.,2.*z*viewAir.x)));
   float weight=trans*alpha;
   depth+=weight*f;
   sum+=weight*light;
   trans*=1.-alpha;
 }
 float alpha=1.-trans;
 if(alpha<.001)discard;
 float centerDepth=mix(lo,hi,depth/alpha);
 vec3 col=throughAir(sum/alpha,eye+ray*centerDepth,-ray,centerDepth,vSun,vec3(1.));
 // Neutral condensates must stay achromatic even under coloured
 // starlight and through the wavelength-dependent foreground column.
 if(airOpt.w==0.)col=vec3(dot(col,vec3(.2126,.7152,.0722)));
 else if(viewAir.z==4.){
   float radiance=dot(col,vec3(.3,.55,.15));
   vec3 tint=mix(airM,vec3(1.,.67,.24),.32);
   col=mix(col,tint*(radiance*1.35),.94);
   alpha*=.63;
 }
 // Long slant paths lose unresolved cloud contrast to aerial perspective.
 float slant=abs(dot(ray,normalize(eye+ray*centerDepth)));
 float unresolved=1.-smoothstep(.025,.25,slant);
 alpha*=1.-.94*unresolved*smoothstep(.0,1.3,footprint);
 float fraction=centerDepth/max(1.e-7,length(vO-vC)*cloudR);
 ${preciseDepth?'gl_FragDepthEXT=spaceDepth(fraction/gl_FragCoord.w);':''}
 vec3 sampleWorld=mix(cameraPosition,vW,fraction);
 gl_FragColor=vec4(col*pgxShade((sampleWorld-ringCenter)/rr)+dither(),alpha*pgFade.y);
}`;
// Retain the simulation's legacy haze carrier for cloning and updates.
// Its entire optical contribution is accounted for by transferGL.
const MF='void main(){discard;}';
// Optical path in host radii. Fixed quadrature nodes along the
// finite ray segment, with the ground at one and vacuum at the shell edge.
const airPathGL=`
vec3 airTransmission(vec3 eye,vec3 ray,float outer,float density,vec3 hue,float day){
 float mid=-dot(eye,ray);
 vec3 foot=eye+mid*ray;
 float h=max(.001,outer-1.),det=outer*outer-dot(foot,foot);
 if(det<=0.||density<.0001)return vec3(1.);
 float halfChord=sqrt(det),lo=max(0.,mid-halfChord),hi=mid+halfChord;
 if(hi<=lo)return vec3(1.);
 vec3 column=vec3(0.);
 const int N=${MOB?4:6};
 float ds=(hi-lo)/float(N);
 for(int i=0;i<N;i++){
   float z=clamp((length(eye+ray*(lo+(float(i)+.5)*ds))-1.)/h,0.,1.);
   column+=exp(-z*vec3(4.65,13.,5.4))*(1.-smoothstep(.62,1.,z));
 }
 column*=ds/h;
 vec3 molecular=mix(vec3(.68,1.,1.61),vec3(1.45)-.78*hue,.35);
 vec3 absorption=vec3(1.25)-.65*hue;
 vec3 tau=column.x*1.78*molecular+column.y*1.27+column.z*.32*absorption;
 return exp(-min(vec3(16.),tau*density*mix(.19,1.,day)));
}
`;

const AF2=`${shellGL}
${eclipseGL}
${transferGL}
uniform vec3 pc;
uniform float pr,ah,airFloor;
uniform vec4 shadowCone;
void main(){
 vec3 eye=vC*ah,ray=normalize(vO-vC);
 if(viewAir.y<=0.)discard;
 float along=-dot(eye,ray),r=length(eye);
 vec3 foot=eye+along*ray;
 float impact=length(foot);
 if(r>ah&&impact<airFloor)discard;
 float chord=sqrt(max(0.,ah*ah-impact*impact));
 float start=max(0.,along-chord),end=along+chord;
 if(end<=start)discard;
 float split=clamp(along,start,end);
 vec3 nearTr,farTr;
 vec3 sky=integrateAir(eye+ray*start,ray,vSun,split-start,-1.,airSteps,nearTr);
 vec3 back=integrateAir(eye+ray*split,ray,vSun,end-split,1.,airSteps,farTr);
 sky+=nearTr*back;
 vec3 through=nearTr*farTr;
 // The depth-tested stellar photosphere already supplies the direct disc.
 // Suppress the point-source aureole across a resolved shadow.
 // Keep local haze, clouds, and the geometric horizon in the original ray.
 if(r<ah&&shadowCone.w>.0){
   float d=length(normalize(vW-cameraPosition)-shadowCone.xyz)/max(.00001,shadowCone.w);
   float contrast=smoothstep(.002,.025,shadowCone.w)*smoothstep(.0,.11,dot(ray,normalize(eye)));
   sky*=1.-.84*contrast*(1.-smoothstep(.79,1.14,d));
 }
 if(viewAir.z==4.&&r>ah){
   // A narrow forward-lit limb survives even the four-tap mobile path.
   float z=(impact-1.)/viewAir.x;
   float edge=smoothstep(4.15,6.3,z)*(1.-smoothstep(6.3,7.85,z));
   sky+=vec3(.09,.29,.69)*edge*smoothstep(-.4,.42,dot(foot,vSun))*min(1.,airOpt.x);
 }
 sky*=uncovered(r<ah?eye:foot);
 float alpha=clamp(1.-dot(through,vec3(.22,.61,.17)),0.,1.);
 gl_FragColor=vec4((sky+dither()*alpha)*pgFade.y,alpha*pgFade.y);
}`;
