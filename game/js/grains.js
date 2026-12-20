// One streamed draw call. A packet is a collection of grains, never a mesh
// scaled to its equivalent bulk radius. Jitter is fixed in material space.
let grainBatch;
function makeGrainBatch(){
  const geo=new T.BufferGeometry(),attributes=[];
  for(const [name,width] of [['position',3],['pigment',3],['properties',4]]){
    const a=new T.BufferAttribute(new Float32Array(FRACTURE.grains*width),width);
    attributes.push(a);geo.setAttribute(name,a.setUsage(T.DynamicDrawUsage));
  }
  const light={value:V3()};
  const material=spaceMaterial({uniforms:{light},transparent:true,depthWrite:false,
    vertexShader:`
      attribute vec3 pigment;
      attribute vec4 properties;
      varying vec3 base;
      varying vec4 grain;
      void main(){
        gl_Position=projectionMatrix*vec4(position,1.);
        gl_PointSize=properties.y;
        base=pigment;grain=properties;
      }`,
    fragmentShader:`
      ${thermalGL}
      uniform vec3 light;
      varying vec3 base;
      varying vec4 grain;
      void main(){
        vec2 uv=(gl_PointCoord-.5)*vec2(2.,-2.);
        float d=dot(uv,uv);
        if(d>1.)discard;
        float K=grain.x;
        float melt=smoothstep(1210.,1860.,K);
        float roughness=clamp(.87-.43*melt-.17*grain.z,.2,.96);
        vec3 N=vec3(uv,sqrt(max(0.,1.-d)));
        vec3 c=microSurface(base,N,vec3(0.,0.,1.),light,roughness,grain.z*.73);
        float core=1.-smoothstep(.04,.67,d);
        vec3 glow=radiant(K)*(.47+.57*core);
        float halo=exp(-3.9*d)*(1.-smoothstep(.72,1.,d));
        gl_FragColor=vec4(c+glow,grain.w*mix(core,halo,melt*.86));
      }`});
  const object=new T.Points(geo,material);object.frustumCulled=false;object.renderOrder=3;S.add(object);
  return {object,geo,attributes,light,p:attributes[0].array,rgb:attributes[1].array,
    props:attributes[2].array,x:V3(),jitter:V3(),v:V3(),count:0};
}
function drawMicroField(){
  const a=grainBatch??=makeGrainBatch(),q=ringDraw;
  if(q.star)a.light.value.copy(q.star.pos).sub(C.position).normalize().applyMatrix3(q.view);
  else a.light.value.set(.55,.48,.68).normalize();
  const budget=Math.floor(FRACTURE.grains*q.quality),N=nd+FRG.used;
  let count=0,left=N;
  for(const f of packetPools)for(let i=0;i<f.count;i++){
    left--;
    if(f.seeded[i]||f.dust&&!f.origin[i]||f.owner[i]?.pgxRing?.suspended)continue;
    if(f.state[i]!==CELL.ACTIVE)resolveMember(f,i);
    const k=3*i,x=a.x.fromArray(f.p,k).sub(C.position).applyMatrix3(q.view);
    const r=f.r[i],id=f.id[i],T=f.T[i],hot=sstep(700,1900,T);
    if(x.z>=0||!ringInView(x,3*r))continue;
    const px=r*q.focal/Math.max(C.near,-x.z);
    const host=f.owner[i]||f.source[i];
    const v=a.v.fromArray(f.v,k);if(host)v.sub(host.vel);
    const flight=host?Math.min(host.vr*2,v.length()*f.age[i]):r*3;
    // Unresolved velocity dispersion grows ballistically, then saturates.
    // Once cold and orbiting the distribution contracts to the packet.
    const sigma=f.owner[i]?0:Math.min(r*5,flight*.068)*hot;
    const spread=(f.dust?1.52:1.04)*r+sigma;
    const n=Math.min(budget-count-left,Math.ceil(1+Math.min(MOB?36:68,(px*2.35+hot*19)*q.quality)));
    const metal=f.type[i]===MAT.METAL?1:f.cm[k+1]*.45;
    const opacity=f.owner[i]?.pgxRing?.measured?1-.92*f.owner[i].pgxRing.formation.x*(1-hot):1;
    v.applyMatrix3(q.view).normalize();
    for(let j=0;j<n;j++){
      const b=3*count,d=4*count,seed=5*j;
      const z=ringRandom(id,seed+1)*2-1,theta=ringRandom(id,seed+2)*pgTau;
      const u=ringRandom(id,seed+3),w=Math.sqrt(1-z*z),offset=j?spread*Math.sqrt(u):0;
      const l=a.jitter.set(w*Math.cos(theta),z,w*Math.sin(theta));
      l.addScaledVector(v,1.46*l.dot(v)).multiplyScalar(offset).add(x).toArray(a.p,b);
      const shade=.68+.45*u;
      if(f.origin[i])for(let c=0;c<3;c++)a.rgb[b+c]=shade*f.rgb[k+c];
      else a.rgb[b]=a.rgb[b+1]=a.rgb[b+2]=.34*shade;
      const exposure=ringRandom(id,seed+4);
      a.props[d]=Math.min(T*(.63+.42*exposure),970+2450*exposure);
      a.props[d+1]=q.dpr*pgClamp(.84+.13*px+hot*(.24+.88*exposure),1.1,3.55);
      a.props[d+2]=metal;
      a.props[d+3]=opacity*(.41+.38*u)*pgClamp(px*1.6+.15+hot*.22);
      count++;
    }
  }
  a.object.visible=count>0;a.count=count;a.geo.setDrawRange(0,count);
  for(const attr of a.attributes)uploadPackets(attr,count);
}
