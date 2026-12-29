import {firebaseAuth} from '../firebase-config.js';
import {onIdTokenChanged} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
const KNOWN='adamWelcomeKnownAccountV1', PREVIEW=new URLSearchParams(location.search).get('accueil')==='essai';
let closeIntro=null, firstAuthResult=false, authReady=false;
function showWelcome(force=false){
  const IDS={fr:'g-_1Pqxr-f4',en:'MkleoDcLH24'};
  const STORAGE='adamWelcomeNativeCompletedV1';
  try{if(!force&&!PREVIEW&&localStorage.getItem(STORAGE))return;}catch{}
  if(document.getElementById('adamWelcomeVideo'))return;
  let lang=window.adamLang?.()==='en'?'en':'fr',player=null,iframe=null,generation=0,closed=false,muted=true;
  const tr=(fr,en)=>lang==='en'?en:fr;
  const panel=document.createElement('aside');panel.id='adamWelcomeVideo';panel.setAttribute('aria-label','Vidéo de bienvenue');
  panel.style.cssText='position:fixed;right:12px;bottom:clamp(112px,17vh,164px);width:min(384px,calc(100vw - 24px),86vw);max-height:calc(100dvh - 140px);overflow:auto;box-sizing:border-box;z-index:11;background:#17232d;color:#eef8f7;border:1px solid #68c9b9;border-radius:14px;padding:10px;box-shadow:0 12px 30px #0008;font:14px/1.35 system-ui,sans-serif;';
  const bar=document.createElement('div');bar.style.cssText='display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:6px;';
  const title=document.createElement('strong');title.style.cssText='font-size:15px;';
  const close=button('close');close.textContent='×';close.style.cssText+=';font-size:24px;padding:0 8px;min-width:40px';
  const info=document.createElement('p');info.style.cssText='margin:5px 0 8px;color:#c5d5d9;';
  const area=document.createElement('div');area.style.cssText='width:100%;aspect-ratio:16/9;min-height:200px;background:#0b141a;border-radius:8px;overflow:hidden;display:grid;place-items:center;';
  const play=button('play');play.style.cssText+=';padding:12px 18px;background:#8ce5cd;color:#102721;font-weight:700;box-shadow:0 3px 14px #000b;';
  const actions=document.createElement('div');actions.style.cssText='display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;';
  const mute=button('mute'),signup=button('signup');mute.disabled=true;
  const note=document.createElement('div');note.setAttribute('role','status');note.style.cssText='font-size:12px;color:#c5d5d9;';
  const watch=document.createElement('a');watch.target='_blank';watch.rel='noopener noreferrer';watch.style.cssText='font-size:12px;color:#94e7d5;display:inline-block;margin-top:5px;';
  bar.append(title,close);area.append(play);actions.append(mute,signup);panel.append(bar,info,area,actions,note,watch);
  function button(action){const b=document.createElement('button');b.type='button';b.dataset.introAction=action;b.style.cssText='border:1px solid #486671;border-radius:8px;background:#23343f;color:#fff;padding:6px 9px;min-height:36px;font:inherit;cursor:pointer;';return b;}
  function localize(){panel.setAttribute('aria-label',tr('Vidéo de bienvenue','Welcome video'));title.textContent=tr('Découvrez Adam','Meet Adam');info.textContent=tr('Inscription gratuite · vidéo courte','Free sign-up · short video');close.setAttribute('aria-label',tr('Fermer la vidéo','Close video'));play.textContent=tr('▶ Lire la vidéo','▶ Play video');mute.textContent=muted?tr('Activer le son','Unmute'):tr('Couper le son','Mute');signup.textContent=tr('Inscription gratuite','Free sign-up');watch.textContent=tr('Voir sur YouTube','Watch on YouTube');watch.href=`https://www.youtube.com/watch?v=${IDS[lang]}`;if(!iframe){area.style.backgroundImage=`linear-gradient(#07121955,#07121955),url(accueil-video-${lang}.webp)`;area.style.backgroundSize='cover';area.style.backgroundPosition='center';}}
  function stopPlayer(){generation++;try{player?.pause();player?.removeAttribute('src');player?.load();}catch{}player=null;iframe?.remove();iframe=null;muted=true;mute.disabled=true;play.disabled=false;area.replaceChildren(play);note.textContent='';}
  function finish(remember=true){if(closed)return;closed=true;stopPlayer();window.removeEventListener('adam-language-changed',languageChanged);document.removeEventListener('keydown',escape);window.removeEventListener('pagehide',pageLeaving);panel.remove();try{if(remember===true&&!PREVIEW)localStorage.setItem(STORAGE,'1')}catch{}}
  function pageLeaving(){finish(false);}
  function escape(e){if(e.key==='Escape')finish();}
  function languageChanged(){const next=window.adamLang?.()==='en'?'en':'fr';if(next===lang)return;stopPlayer();lang=next;localize();play.onclick();}
  close.onclick=()=>finish();
  signup.onclick=()=>{finish();document.getElementById('secureAccountPanel')?.scrollIntoView({block:'start'});const signin=[...document.querySelectorAll('#secureAccountPanel button')].find(b=>!b.hidden&&b.textContent.includes('Connexion Google'));signin?.focus();};
  mute.onclick=()=>{if(!player||closed)return;muted=!muted;try{player.muted=muted;localize()}catch{}};
  play.onclick=()=>{if(closed)return;stopPlayer();const mine=++generation;note.textContent=tr('Chargement de la vidéo…','Loading video…');const v=document.createElement('video');player=v;iframe=v;v.muted=true;v.defaultMuted=true;v.autoplay=true;v.playsInline=true;v.controls=true;v.preload='metadata';v.poster=`accueil-video-${lang}.webp`;v.src=`accueil-sec-${lang}.mp4`;v.setAttribute('aria-label',title.textContent);v.style.cssText='width:100%;height:100%;min-height:200px;display:block;background:#0b141a;';area.replaceChildren(v);mute.disabled=false;const current=()=>!closed&&mine===generation;v.addEventListener('playing',()=>{if(current())note.textContent=''});v.addEventListener('volumechange',()=>{if(current()){muted=v.muted;localize()}});v.addEventListener('ended',()=>{if(current())finish()});v.addEventListener('error',()=>{if(current()){note.textContent=tr('Vidéo indisponible. Voir sur YouTube.','Video unavailable. Watch on YouTube.');mute.disabled=true;}});v.play().catch(()=>{if(current())note.textContent=tr('Appuyez sur Lecture pour démarrer.','Press Play to start.')});};
  // Autoplay muted on first visit. Browser may require interaction to enable sound.
  localize();document.body.append(panel);
  window.addEventListener('adam-language-changed',languageChanged);document.addEventListener('keydown',escape);window.addEventListener('pagehide',pageLeaving,{once:true});play.onclick();
  // Close the guide when the visitor starts Google sign-in or opens a call.
  document.addEventListener('click',e=>{if(closed||panel.contains(e.target))return;const el=e.target.closest('button,a');if(el&&(el.closest('#secureAccountPanel')||['call','openCamera','dictate','send'].includes(el.id)))finish()},{capture:true});
  return ()=>finish(false);
}
// Never show or load YouTube until Firebase has resolved the initial auth state.
onIdTokenChanged(firebaseAuth,user=>{
  authReady=true;
  if(user){try{localStorage.setItem(KNOWN,'1')}catch{};closeIntro?.();closeIntro=null;firstAuthResult=true;return;}
  if(firstAuthResult)return;firstAuthResult=true;
  try{if(!PREVIEW&&localStorage.getItem(KNOWN))return;}catch{}
  closeIntro=showWelcome()||null;
},()=>{authReady=false;firstAuthResult=true;closeIntro?.();closeIntro=null;});
// An explicit language selection can replay the correct guide; never on an authenticated account.
document.getElementById('langSwitch')?.addEventListener('click',e=>{
  if(!e.target.closest('button[data-lang]')||!authReady||firebaseAuth.currentUser)return;
  if(document.getElementById('adamWelcomeVideo'))return; // active guide already follows adam-language-changed
  closeIntro=showWelcome(true)||null;
});
