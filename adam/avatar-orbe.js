'use strict';
(()=>{
 const by=id=>document.getElementById(id),dialog=by('portrait'),orb=by('adamOrb'),mic=by('visioMic'),status=by('visioStatus');
 if(!dialog||!orb||!mic||!status)return;
 if(document.documentElement.dataset.adamAvatar==='3d'){
  // The original assets remain untouched and are requested only in the explicit legacy mode.
  const preview=by('videoBust')?.querySelector('img[data-src]');if(preview)preview.src=preview.dataset.src;
  const load=src=>new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=src;s.onload=resolve;s.onerror=reject;document.head.append(s)});
  (async()=>{try{await load('levres.js');await load('vision.js?v=20261227-lazy-v2');await load('accueil-avatar.js?v=appel-integre-prive-3');const b=by('load3d');if(dialog.open&&b&&!b.hidden&&!b.disabled)b.click();}catch{const still=by('still');if(still){still.src='portrait.png';still.hidden=false;}if(by('avatarLoading'))by('avatarLoading').hidden=true;}})();
  return;
 }
 const label=orb.querySelector('.adam-orb-state');let level=0,voice=false,reset=null,current='';
 const english=()=>window.adamLang?.()==='en';
 function listening(){return mic.getAttribute('aria-pressed')==='true'&&/^Je t[’']écoute|^I(?:’|')m listening/i.test(status.textContent.trim());}
 function render(force=false){
  const next=dialog.open?(voice?'speaking':listening()?'listening':'idle'):'idle';
  if(next!==current||force){current=next;orb.dataset.state=next;dialog.dataset.orbState=next;label.textContent=next==='speaking'?(english()?'Adam is speaking':'Adam parle'):next==='listening'?(english()?'Listening':'À l’écoute'):'';}
 }
 function amplitude(value){
  if(!dialog.open)return;
  const next=Number.isFinite(value)?Math.min(1,Math.max(0,value)):0;
  if(Math.abs(next-level)>.005||next===0&&level!==0){level=next;orb.style.setProperty('--orb-voice',String(next));}
  if(next>.015){clearTimeout(reset);reset=null;voice=true;render();}
  else if(voice&&reset===null){reset=setTimeout(()=>{reset=null;voice=false;render()},180);}
 }
 window.adamPCM?.attach(amplitude);
 const changes=new MutationObserver(()=>render());changes.observe(mic,{attributes:true,attributeFilter:['aria-pressed']});changes.observe(status,{childList:true,characterData:true,subtree:true});
 new MutationObserver(()=>{if(!dialog.open){clearTimeout(reset);reset=null;voice=false;level=0;orb.style.setProperty('--orb-voice','0');}render();}).observe(dialog,{attributes:true,attributeFilter:['open']});
 window.addEventListener('adam-language-changed',()=>render(true));window.addEventListener('pagehide',()=>{clearTimeout(reset);reset=null;voice=false;level=0;orb.style.setProperty('--orb-voice','0');render();});render(true);
})();
