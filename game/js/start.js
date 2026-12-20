let cetiLock;
async function screenAwake(){
 if(!navigator.wakeLock||document.hidden||document.body.classList.contains('opening')||cetiLock&&!cetiLock.released)return;
 try{cetiLock=await navigator.wakeLock.request('screen')}catch{}
}
document.addEventListener('visibilitychange',screenAwake);
if(location.protocol!=='file:'){
 const message=document.getElementById('startup');
 message.textContent='Загрузка…';
 fetch('interface.html').then(r=>{
   if(!r.ok)throw Error(r.status);
   return r.text();
 }).then(html=>{
   message.insertAdjacentHTML('beforebegin',html);
   const main=document.createElement('script');
   main.src='js/main.js';main.onload=()=>message.remove();
   main.onerror=()=>message.textContent='Не удалось загрузить игру. Проверьте содержимое папки.';
   document.body.append(main);
 }).catch(()=>message.textContent='Не удалось открыть интерфейс. Распакуйте архив целиком.');
 if('serviceWorker' in navigator&&isSecureContext)navigator.serviceWorker.register('./sw.js').catch(console.warn);
}
