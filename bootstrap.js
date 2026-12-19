// Embedded in both HTML entry points. The recovery UI works before any module arrives.
(()=>{
 const query=new URLSearchParams(location.search),loading=document.querySelector('#loading');
 const label=document.querySelector('#load-status'),detail=document.querySelector('#load-detail');
 const panel=document.querySelector('#error-panel'),message=document.querySelector('#error-message');
 let ready=false,failed=false,stage='连接游戏文件',watchdog,slow,observer,modules=0;
 function stop(){
   clearTimeout(watchdog);clearTimeout(slow);observer?.disconnect();
 }
 function fail(reason){
   if(ready||failed)return;
   stop();failed=true;
   loading.classList.add('hidden');panel.classList.remove('hidden');message.textContent=reason;
   document.body.dataset.boot='error';
 }
 function armTimer(){
   clearTimeout(watchdog);
   watchdog=setTimeout(()=>fail('“'+stage+'”长时间没有进展。如果网络较慢，可以稍等片刻，或选择重新加载。'),45000);
 }
 function progress(text,percent){
   if(ready||failed)return;
   stage=text;label.textContent=text;loading.style.setProperty('--load-progress',percent+'%');
   document.body.dataset.bootStage=text;
   if(percent>=20){observer?.disconnect();clearTimeout(slow);detail.textContent='正在准备球场，请稍候。';}
   armTimer();
 }
 window.addEventListener('court-boot',event=>{
   const info=event.detail;
   if(info.error){fail(info.error);return;}
   if(info.ready){
     ready=true;stop();document.body.dataset.boot='ready';panel.classList.add('hidden');
     loading.classList.add('fade');setTimeout(()=>loading.classList.add('hidden'),350);return;
   }
   if(info.warning){
     detail.textContent=(info.label||'部分细节资源')+'未完成，已使用轻量资源继续启动。';
     document.body.dataset.assetWarning=info.label||'资源';return;
   }
   progress(info.stage,info.percent);
 });
 document.querySelector('#boot-retry').onclick=()=>location.reload();
 document.querySelector('#boot-safe').onclick=()=>{const url=new URL(location.href);url.searchParams.set('safe','1');location.href=url.href;};
 window.addEventListener('error',event=>{if(event.message)fail('启动出错，'+event.message+'。请重新加载。');});
 window.addEventListener('unhandledrejection',event=>fail('启动未完成，'+(event.reason?.message||'资源加载失败')+'。请重试或选择低负载启动。'));
 progress('连接游戏文件',6);
 detail.textContent=query.has('safe')?'低负载启动，减少初次加载。':'第一次进入需要加载球馆与人物，请稍候。';
 slow=setTimeout(()=>{detail.textContent='下载仍在进行，已收到 '+modules+' 个程序文件。';},9000);
 if(typeof PerformanceObserver==='function'){
   observer=new PerformanceObserver(list=>{
     if(ready||failed)return;
     const received=list.getEntries().filter(entry=>/\.m?js(?:\?|$)/.test(entry.name)&&entry.decodedBodySize>0);
     if(!received.length)return;
     modules+=received.length;
     detail.textContent='已收到 '+modules+' 个程序文件，首次打开可能需要一些时间。';
     armTimer();
   });
   try{observer.observe({type:'resource',buffered:true});}catch{observer.disconnect();}
 }
 // Start the mesh now, instead of waiting for the entire game dependency graph.
 // The shared import URL lets the browser evaluate it just once.
 import('./assets/athlete-data.mjs').catch(()=>{});
 import('./game.js').catch(error=>fail('游戏文件未加载完成，'+error.message+'。请检查网络后重试。'));
})();
