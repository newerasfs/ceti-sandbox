// Shared linear HDR response. Albedo comes from the source atlas or the
// exposed layer. GGX uses perceptual roughness and dielectric/metal F0.
const thermalGL=`
vec3 radiant(float K){
 float amber=smoothstep(1030.,2020.,K);
 float white=smoothstep(1960.,5050.,K);
 return smoothstep(690.,1270.,K)*mix(mix(vec3(.94,.042,.003),
   vec3(2.62,.76,.08),amber),vec3(4.,2.8,1.46),white);
}
vec3 microSurface(vec3 albedo,vec3 norm,vec3 eyeDir,vec3 sunDir,float rough,float metal){
 vec3 h=normalize(eyeDir+sunDir+vec3(.00001));
 float nl=max(0.,dot(norm,sunDir)),nv=max(.012,dot(norm,eyeDir));
 float nh=max(0.,dot(norm,h)),vh=clamp(dot(eyeDir,h),0.,1.);
 float a=rough*rough,a2=a*a,b=nh*nh*(a2-1.)+1.;
 float D=a2/(3.141593*b*b+.00001),k=(rough+1.)*(rough+1.)*.125;
 float Gv=nv/(nv*(1.-k)+k),Gl=nl/(nl*(1.-k)+k);
 vec3 F0=mix(vec3(.041),albedo,metal);
 vec3 F=F0+(1.-F0)*pow(1.-vh,5.);
 return albedo*.063+nl*((1.-F)*(1.-metal)*albedo+F*D*Gv*Gl/max(.002,4.*nl*nv));
}`;
