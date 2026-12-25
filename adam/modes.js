'use strict';
(()=>{
const el=id=>document.getElementById(id),cam=el('camera'),preview=el('preview'),allow=el('consentCamera'),start=el('startCamera');
let epoch=0,stream,timer;
function closeStream(s){for(const tr of s?.getTracks()||[])tr.stop()}
function stop(message='Caméra arrêtée'){
 ++epoch;clearTimeout(timer);const old=stream;stream=null;
 closeStream(old);preview.srcObject=null;preview.hidden=true;allow.checked=false;allow.disabled=false;start.disabled=true;
 el('cameraStatus').textContent=message;
}
el('openCamera').onclick=()=>{stop();el('visioNotice').hidden=false;const d=el('portrait');d.classList.add('large');if(!d.open)d.showModal();};
allow.onchange=()=>start.disabled=!allow.checked;
start.onclick=async()=>{
 if(!cam.open||!allow.checked||start.disabled||document.hidden)return;
 const id=++epoch;allow.disabled=start.disabled=true;
 el('cameraStatus').textContent='Autorisation en attente…';
 timer=setTimeout(()=>stop('Délai dépassé · caméra fermée'),20000);
 try{
 const s=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user'},audio:false});
 if(id!==epoch||!cam.open||document.hidden){closeStream(s);return}
 stream=s;for(const tr of s.getTracks())tr.onended=()=>{if(id===epoch)stop('Caméra déconnectée')};
 preview.srcObject=s;preview.hidden=false;await preview.play();
 if(id!==epoch)return;
 clearTimeout(timer);timer=setTimeout(()=>stop('Fin des deux minutes de prévisualisation'),120000);
 el('cameraStatus').textContent='Caméra locale · sans micro ni correspondant';
 }catch{if(id===epoch)stop('Caméra indisponible ou refusée')}
};
el('stopCamera').onclick=()=>stop();
el('exitCamera').onclick=()=>{stop();cam.close()};
cam.addEventListener('close',()=>stop());cam.addEventListener('cancel',()=>stop());
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
globalThis.addEventListener('pagehide',()=>stop());
el('big').onclick=()=>{
 const d=el('portrait');d.classList.add('large');d.showModal();
 if(!el('load3d').disabled&&!el('load3d').hidden)el('load3d').click();
};
el('portrait').addEventListener('close',()=>{el('portrait').classList.remove('large');el('visioNotice').hidden=true});
})();
