'use strict';
(()=>{
 const by=id=>document.getElementById(id);let rec=null,context=null,node=null;
 function stopAudio(){if(node){try{node.stop()}catch{}node=null;}}
 async function fallback(){const frames=window.adamPublicAudio;if(!frames?.length)return;try{stopAudio();context ||= new AudioContext();await context.resume();const pcm=lirePCM(frames),b=context.createBuffer(1,pcm.length,22050);b.copyToChannel(pcm,0);node=context.createBufferSource();node.buffer=b;node.connect(context.destination);node.start();}catch{by('notice').textContent='Appuyez sur Écouter la réponse Piper pour relancer la lecture.';}}
 if(!window.adamJouerPCM)window.adamJouerPCM=fallback;
 for(const id of ['replayPiper','replayAccueil'])by(id).onclick=()=>window.adamJouerPCM?.();
 const R=window.SpeechRecognition||window.webkitSpeechRecognition;const mic=by('visioMic');
 if(!R){mic.disabled=true;mic.title='Reconnaissance vocale non disponible sur ce navigateur';}
 function stopMic(){const old=rec;rec=null;if(old)try{old.abort()}catch{}mic.textContent='Micro (facultatif)';}
 mic.onclick=()=>{if(rec){stopMic();return}if(!R)return;try{const current=rec=new R();current.lang='fr-FR';current.continuous=false;current.interimResults=false;current.onresult=e=>{if(rec===current)by('visioDraft').value=String(e.results[0][0].transcript).slice(0,200)};current.onerror=()=>{by('visioStatus').textContent='Micro indisponible ou refusé.';stopMic()};current.onend=()=>{if(rec===current)stopMic()};by('visioStatus').textContent='Reconnaissance vocale du navigateur ; vérifiez le texte avant de l’envoyer.';mic.textContent='Arrêter le micro';current.start()}catch{stopMic()}};
 by('portrait').addEventListener('close',()=>{stopMic();stopAudio()});window.addEventListener('pagehide',()=>{stopMic();stopAudio()});document.addEventListener('visibilitychange',()=>{if(document.hidden){stopMic();stopAudio()}});
})();
