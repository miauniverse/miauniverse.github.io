'use strict';
// The 3D bust is heavy (poids.js ~3.5 MB + ~36 MB of bust data). It is NOT
// removed: it loads in the background once the voice path is ready and Adam
// is not speaking, so voice + 3D combine without the 3D delaying the first word.
// A manual click on "Charger la vue 3D" loads it immediately.
(()=>{const d=document.getElementById('portrait'),load=document.getElementById('load3d');
 let loading=null,started=false;
 function script(src){return new Promise((resolve,reject)=>{
  const s=document.createElement('script');s.src=src;s.onload=resolve;s.onerror=reject;document.head.append(s)})}
 function ensure3D(){if(started)return Promise.resolve(true);
  if(!loading)loading=(async()=>{try{
    await script('poids.js');await script('levres.js');await script('vision.js');
    started=true;return true;
   }catch{loading=null;return false}})();
  return loading}
 async function open3D(){if(load.disabled||load.hidden)return;
  if(await ensure3D()&&!load.disabled&&!load.hidden)load.click()}
 // Manual request: load now.
 load.addEventListener('click',()=>{if(!started)open3D()});
 // Automatic: only when idle and Adam is not busy speaking/answering.
 function schedule(){if(!d.open||started)return;
  const idle=window.requestIdleCallback||(fn=>setTimeout(fn,1200));
  idle(()=>{if(!d.open||started)return;
   if(window.adamBusy){setTimeout(schedule,2000);return}
   open3D()},{timeout:4000})}
 new MutationObserver(()=>{if(d.open)setTimeout(schedule,2500)}).observe(d,{attributes:true,attributeFilter:['open']});
})();
