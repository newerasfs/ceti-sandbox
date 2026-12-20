// Bounded strips keep transfer sizes small even on memory-limited phones.
importScripts('terrain-kernel.js');
let kernel,profile;
self.onmessage=({data})=>{
 if(data.lattice){
   kernel=makeTerrainKernel(data.lattice);
   profile=data.profile;
   return;
 }
 const {width,start,rows}=data;
 const {row,grid}=kernel.painter(profile,width,rows);
 for(let i=0;i<rows;i++)row(start+i,i);
 const {paint,data:height}=grid;
 self.postMessage({start,rows,paint,height},[paint.buffer,height.buffer]);
};
