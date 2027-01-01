'use strict';
(()=>{
 const by=id=>document.getElementById(id),dialog=by('portrait'),frame=by('frame'),canvas=by('gl'),still=by('still'),mic=by('visioMic'),sound=by('callSound'),hang=by('callEnd);
 if(!dialog||!frame||!canvas||!still||!mic||!sound||!hang)return;
 const style=document.createElement('style');style.textContent=`
 #portrait[data-adam-connecting="true"] #avatarLoading{visibility:hidden}
 #portrait.floating-call #frame>#adamCallConnecting{position:absolute;inset:0;display:grid;place-items:center;z-index:1;pointer-events:none;background:radial-gradient(ellipse at 50% 45%,#344b52,#18212b);padding:36px 64px 32px 16px;text-align:center}
 #portrait.floating-call #frame>#adamCallConnecting[hidden],#portrait.floating-call #frame>#adamCallVisualError[hidden]{display:none!important}
 #adamCallConnecting .adam-connecting-body{width:min(100%,240px);display:grid;justify-items:center;gap:8px;color:#eff8f6;font:inherit}
 #adamCallConnecting .adam-connecting-brand{font-weight:750;font-size:clamp(15px,3vw,20px);letter-spacing:.025em}
 #adamCallConnecting .adam-connecting-title{font-size:clamp(13px,2.7vw,16px)}
 #adamCallConnecting .adam-connecting-track{width:min(100%,186px);height:5px;border-radius:12px;background:#ffffff20;overflow:hidden}
 #adamCallConnecting .adam-connecting-track::after{content:'';display:block;width:40%;height:100%;border-radius:12px;background:#94e7d5;animation:adamConnectMotion 1.25s ease-in-out infinite alternate}
 @keyframes adamConnectMotion{from{transform:translateX(-20%)}to{transform:translateX(170%)}}
 #adamCallConnecting button{pointer-events:auto;font:inherit;font-size:12px;min-height:32px;padding:4px 12px;border-radius:10px;background:#273a42;color:#eff8f6;border:1px solid #6b8d91;cursor:pointer}
 #portrait.floating-call #frame>#adamCallVisualError{position:absolute;inset:44px 58px 25px 10px;display:grid;place-items:center;z-index:1;pointer-events:none;text-align:center;font-size:13px;color:#e3f3f0}
 @media(prefers-reduced-motion:reduce){#adamCallConnecting .adam-connecting-track::after{animation:none;transform:translateX(75%)}}
 `;document.head.append(style);
 const panel=document.createElement('div');panel.id='adamCallConnecting';panel.hidden=true;panel.innerHTML='<div class="adam-connecting-body"><strong class="adam-connecting-brand">Interstelliarc</strong><span class="adam-connecting-title" role="status" aria-live="polite"></span><div class="adam-connecting-track" role="progressbar" aria-label="Connexion visio"></div><button type="button">Annuler</button></div>';
 const title=panel.querySelector('.adam-connecting-title'),track=panel.querySelector('.adam-connecting-track'),cancel=panel.querySelector('button);
 const visualError=document.createElement('div');visualError.id='adamCallVisualError';visualError.hidden=true;visualError.setAttribute('role','status');frame.append(panel,visualError);
 const english=()=>window.adamLang?.()==='en';
 function labels(){title.textContent=english()?'Call connecting…':'Appel en cours…';track.setAttribute('aria-label',english()?'Video call connecting':'Connexion visio');cancel.textContent=english()?'Cancel':'Annuler';visualError.textContent=english()?'Image unavailable. Conversation remains available.':'Image indisponible. La conversation reste accessible.';}
 labels();window.addEventListener('adam-language-changed',labels);
 let connecting=false,cueTimer=null,ctx=null,osc=null,generation=0,silent=false,hasSent=false;
 const isReady=()=>((document.documentElement.dataset.adamAvatar!=='3d')&&!!by('adamOrb'))||!canvas.hidden||(!still.hidden&&still.complete&&still.naturalWidth>0);
 const imageFailed=()=>!still.hidden&&!!still.getAttribute('src')&&still.complete&&still.naturalWidth===0;
 function stopTone(){generation++;clearTimeout(cueTimer);cueTimer=null;const active=osc;osc=null;if(active){try{active.stop()}catch{}try{active.disconnect()}catch{}}const old=ctx;ctx=null;if(old)try{old.close()?.catch?.(()=>{})}catch{}}
 function canTone(){return connecting&&dialog.open&&!document.hidden&&!silent&&mic.getAttribute('aria-pressed')==='false'&&sound.getAttribute('aria-pressed')==='false';}
 function scheduleTone(){if(cueTimer!==null||ctx||!canTone())return;const token=generation;cueTimer=setTimeout(()=>{cueTimer=null;if(token!==generation||!canTone())return;playTone(token);},550);}
 async function playTone(token){
  const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio||token!==generation||!canTone())return;
  try{
   const context=ctx=new Audio();if(context.state!=='running')await context.resume();
   if(token!==generation||ctx!==context||!canTone()||context.state!=='running'){if(ctx===context)stopTone();return;}
   const source=context.createOscillator(),gain=context.createGain();osc=source;source.type='sine';source.frequency.value=440;source.connect(gain);gain.connect(context.destination);
   const now=context.currentTime;gain.gain.setValueAtTime(0,now);gain.gain.linearRampToValueAtTime(.025,now+.025);gain.gain.setValueAtTime(.025,now+.18);gain.gain.linearRampToValueAtTime(0,now+.22);
   source.onended=()=>{try{gain.disconnect();source.disconnect()}catch{}if(ctx!==context||generation!==token)return;osc=null;ctx=null;try{context.close()?.catch?.(()=>{})}catch{}if(canTone())cueTimer=setTimeout(()=>{cueTimer=null;playTone(token)},1550);};source.start(now);source.stop(now+.23);
  }catch{if(token===generation)stopTone();}
 }
 function finish(failed=false){connecting=false;stopTone();panel.hidden=true;delete dialog.dataset.adamConnecting;visualError.hidden=!failed;}
 function update(){
  if(!dialog.open){finish();return;}
  if(!connecting){if(isReady())visualError.hidden=true;return;}
  if(isReady()){finish();return;}
  if(imageFailed()){finish(true);return;}
  if(!canTone())stopTone();else scheduleTone();
 }
 function opened(){
  if(!dialog.open||!dialog.classList.contains('floating-call')){finish();return;}
  visualError.hidden=true;if(isReady())return;
  connecting=true;silent=hasSent;dialog.dataset.adamConnecting='true';panel.hidden=false;labels();update();
 }
 new MutationObserver(records=>{if(records.some(x=>x.target===dialog&&x.attributeName==='open'))opened();else update();}).observe(dialog,{attributes:true,attributeFilter:['open']});
 const watch=new MutationObserver(update);watch.observe(canvas,{attributes:true,attributeFilter:['hidden']});watch.observe(still,{attributes:true,attributeFilter:['hidden','src']});watch.observe(mic,{attributes:true,attributeFilter:['aria-pressed']});watch.observe(sound,{attributes:true,attributeFilter:['aria-pressed']});
 still.addEventListener('load',update);still.addEventListener('error',()=>{if(connecting&&dialog.open&&!still.hidden&&!isReady())finish(true);});
 // Stop synchronously before the existing microphone/send handlers run. Do not intercept or modify them.
 document.addEventListener('click',event=>{const target=event.target?.closest?.('#visioMic,#callSound,#visioSend,#send,#dictate,#replayAccueil,#replayPiper,#callEnd,#closePortrait');if(!target)return;if(['visioSend','send','replayAccueil','replayPiper','dictate'].includes(target.id))hasSent=true;if(connecting){silent=true;stopTone();}},true);
 document.addEventListener('keydown',event=>{if(event.key==='Enter'&&event.target?.closest?.('#draft,#visioDraft')&&!event.shiftKey){hasSent=true;if(connecting){silent=true;stopTone();}}},true);
 cancel.addEventListener('click',()=>{stopTone();if(dialog.open)hang.click();});
 dialog.addEventListener('close',()=>finish());dialog.addEventListener('cancel',()=>{silent=true;stopTone();});
 document.addEventListener('visibilitychange',()=>{if(document.hidden){silent=true;stopTone();}});
 window.addEventListener('pagehide',()=>finish());
 // Expose call control for the dialogue layer: allow PCM streaming only during an active, unmuted call.
 window.adamCall={
  allowAudio(callTicket){return connecting&&dialog.open&&!document.hidden&&sound.getAttribute('aria-pressed')==='false';},
  stopFirstCue(callTicket){silent=true;stopTone();}
 };
})();