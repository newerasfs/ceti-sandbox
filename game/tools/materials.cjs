// Pack four CC0 scans, with 64 wrapped border texels on each side so
// hardware trilinear filtering never reads an adjacent material near wrap.
const sharp=require('sharp'),fs=require('fs'),{execFileSync}=require('node:child_process');
const materials=['rocky_terrain_02','coast_sand_01','forest_ground_04','snow_02'];
async function build(){
 const sheets=[Buffer.alloc(2048*2048*4),Buffer.alloc(2048*2048*4)];
 for(const [index,name] of materials.entries()){
   const [base,normal,rough,height]=await Promise.all(['Diffuse','nor_gl','Rough','Displacement'].map(
     map=>sharp('assets/sources/'+name+'_'+map+'.jpg').resize(896,896).toColourspace('srgb').removeAlpha().raw().toBuffer()
   ));
   let sum=[0,0,0,0];
   for(let j=0;j<1024;j++)for(let i=0;i<1024;i++){
     const a=((j+832)%896*896+(i+832)%896)*3;
     const b=(2048*(j+1024*(index>>1))+i+1024*(index%2))*4;
     for(let c=0;c<3;c++){
       sheets[0][b+c]=base[a+c];sheets[1][b+c]=normal[a+c];
       sum[c]+=base[a+c];
     }
     sheets[0][b+3]=rough[a];sheets[1][b+3]=height[a];sum[3]+=height[a];
   }
   console.log(name,sum.map(x=>Math.round(x/1048576)));
 }
 for(const i of [0,1]){
   const file=i?'normal-height':'albedo-rough';
   const image='assets/sources/'+file+'.png';
   await sharp(sheets[i],{raw:{width:2048,height:2048,channels:4}}).png().toFile(image);
   execFileSync(process.env.BASISU||'basisu',['-uastc','-uastc_level','2','-linear','-mipmap','-max_threads','2','-output_file','assets/materials/'+file+'.basis',image]);
 }
}
build().catch(e=>{console.error(e);process.exitCode=1});
