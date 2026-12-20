// Node-only fallback. A cache miss must never start an installation.
const os=require('os'),path=require('path'),fs=require('fs'),net=require('net'),http=require('http');
const {spawn}=require('child_process');
process.chdir(__dirname);
const win=process.platform==='win32';
function openGame(port){
 const url='http://127.0.0.1:'+port+'/index.html';
 console.log('Игра запущена, не закрывайте это окно');
 console.log('На компьютере —',url);
 for(const rows of Object.values(os.networkInterfaces()))for(const ip of rows||[])
   if(!ip.internal&&String(ip.family).includes('4'))console.log('На телефоне в той же сети Wi-Fi — http://'+ip.address+':'+port+'/index.html');
 console.log('Для остановки нажмите Ctrl+C.');
 const args=win?['cmd.exe','/d','/c','start','',url]:[process.platform==='darwin'?'open':'xdg-open',url];
 spawn(args[0],args.slice(1),{stdio:'ignore'}).on('error',()=>console.log('Откройте адрес в браузере вручную.'));
}
function builtIn(){
 const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.txt':'text/plain; charset=utf-8','.ttf':'font/ttf','.svg':'image/svg+xml','.jpg':'image/jpeg','.png':'image/png'};
 const app=http.createServer((req,res)=>{
   try{
     if(!['GET','HEAD'].includes(req.method))throw Error();
     const page=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
     const file=fs.realpathSync(path.resolve(__dirname,'.'+(page==='/'?'/index.html':page)));
     if(!file.startsWith(__dirname+path.sep)||!fs.statSync(file).isFile())throw Error();
     res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');
     if(req.method==='HEAD')return res.end();
     fs.createReadStream(file).on('error',()=>res.end()).pipe(res);
   }catch{res.writeHead(404);res.end()}
 });
 app.listen(0,'0.0.0.0',()=>openGame(app.address().port));
}
const probe=net.createServer();
probe.listen(0,'0.0.0.0',()=>{
 const port=probe.address().port;
 probe.close(()=>{
   const proc=spawn('npx',['--offline','--no-install','http-server','.', '-a','0.0.0.0','-p',String(port),'-c-1','-d','false'],{shell:win,stdio:'ignore'});
   let done=false;
   const fallback=()=>{if(!done){done=true;builtIn()}};
   proc.once('error',fallback);proc.once('exit',fallback);
   let count=0;
   function ready(){
    if(done)return;
    const c=net.connect(port,'127.0.0.1',()=>{c.end();if(!done){done=true;openGame(port)}});
    c.on('error',()=>{if(++count<60)setTimeout(ready,100);else{proc.kill();fallback()}});
   }
   setTimeout(ready,200);
 });
});
