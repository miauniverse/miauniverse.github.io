'use strict';
(()=>{
 const by=id=>document.getElementById(id),dialog=by('portrait'),orb=by('adamOrb'),mic=by('visioMic'),status=by('visioStatus');
 if(!dialog||!orb||!mic||!status)return;
 // Orb-only public interface: former 3D source assets are archived privately.
 const label=orb.querySelector('.adam-orb-state');let level=0,voice=false,reset=null,current='',currentLabel='';
 const english=()=>window.adamLang?.()==='en';
 function listening(){return mic.getAttribute('aria-pressed')==='true'&&/^Je t[’']écoute|^I(?:’|')m listening/i.test(status.textContent.trim());}
 function render(force=false){
  const next=dialog.open?(voice?'speaking':listening()?'listening':'idle'):'idle';
  const newLabel=next==='speaking'?(english()?'Adam is speaking':'Adam parle'):next==='listening'?(english()?(status.textContent.includes('(filtered input)')?'Listening · filtered':'Listening'):'À l’écoute'):'';if(next!==current||force||newLabel!==currentLabel){current=next;currentLabel=newLabel;orb.dataset.state=next;dialog.dataset.orbState=next;label.textContent=newLabel;}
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
