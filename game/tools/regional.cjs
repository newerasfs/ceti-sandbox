const sharp=require('sharp');
(async()=>{
 const n=2048, data=Buffer.alloc(n*n*4);
 for(const [k,file] of ['aerial_rocks_02_Diffuse','aerial_rocks_02_Displacement','aerial_grass_rock_Diffuse','aerial_grass_rock_Displacement'].entries()){
   const input=await sharp('assets/sources/'+file+'.jpg').resize(n,n).greyscale().raw().toBuffer();
   let avg=0;
   for(let i=0;i<n*n;i++){data[i*4+k]=input[i];avg+=input[i]}
   console.log(file,avg/(n*n*255));
 }
 await sharp(data,{raw:{width:n,height:n,channels:4}}).png().toFile('assets/sources/outcrop.png');
 require('node:child_process').execFileSync(process.env.BASISU||'basisu',['-uastc','-uastc_level','2','-linear','-mipmap','-max_threads','2','-output_file','assets/materials/outcrop.basis','assets/sources/outcrop.png']);
})().catch(error=>{console.error(error);process.exitCode=1});
