import { firebaseAuth } from "./firebase-config.js";
import { onIdTokenChanged, signOut } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

const main = document.querySelector("main");
const overlay = document.createElement("section");
overlay.setAttribute("role","dialog");
overlay.setAttribute("aria-modal","true");
overlay.setAttribute("aria-labelledby","mia-gate-title");
overlay.style.cssText="position:fixed;inset:0;z-index:10000;display:grid;place-items:center;padding:18px;background:#090c14;color:#f7f6fc;font:16px system-ui,sans-serif;overflow:auto";
overlay.innerHTML=`
 <div style="width:min(100%,620px);padding:clamp(22px,5vw,40px);border:1px solid #5b4b79;border-radius:22px;background:#15131f;box-shadow:0 20px 70px #0009">
  <p style="color:#cfadff;font-weight:700;letter-spacing:.08em">Interstelliarc</p>
  <h1 id="mia-gate-title">Bonjour, je suis Marc 2.0.</h1>
  <p>Je peux répondre à des questions, aider à écrire et programmer, et rechercher des informations. Pour utiliser ces services, crée un compte Google ou connecte-toi avec le même compte.</p>
  <details style="margin:18px 0"><summary style="cursor:pointer">Que se passe-t-il après l’inscription ?</summary><p>Google confirme ton adresse pour déverrouiller la voix privée de Marc. Cette version ne conserve pas encore un historique en ligne.</p></details>
  <details style="margin:18px 0"><summary style="cursor:pointer">Comment créer un compte ?</summary><p>Choisis « Continuer avec Google » et autorise Interstelliarc à utiliser ton compte Google.</p></details>
  <p id="mia-gate-status" role="status" aria-live="polite"></p>
  <p><a href="compte.html" style="display:inline-block;padding:12px 18px;border-radius:10px;background:#c9a7ff;color:#160c28;font-weight:700;text-decoration:none">Continuer avec Google</a></p>
  <p><a href="conditions.html" style="color:#d8baff">Conditions</a> · <a href="confidentialite.html" style="color:#d8baff">Confidentialité</a></p>
 </div>`;
document.body.append(overlay);
function setGateVisible(visible){ overlay.hidden=!visible; overlay.style.display=visible?"grid":"none"; }
if (main) { main.inert=true; main.setAttribute("aria-hidden","true"); }

const accountButton=document.createElement("button");
accountButton.id="mia-account-signout";
accountButton.type="button";
accountButton.setAttribute("aria-label","Se déconnecter");
accountButton.title="Se déconnecter";
accountButton.innerHTML='<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10 17l5-5-5-5m5 5H3m10-8h6a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-6"/></svg>';
accountButton.hidden=true;
accountButton.onclick=async()=>{ await signOut(firebaseAuth); };
(document.querySelector("header.site-header")||document.body).append(accountButton);

const gateStatus=overlay.querySelector("#mia-gate-status");
function setConversationAccess(allowed){
 setGateVisible(!allowed);
 if(main){
  main.inert=!allowed;
  if(allowed)main.removeAttribute("aria-hidden");else main.setAttribute("aria-hidden","true");
 }
 accountButton.hidden=!allowed;
}
let sessionRevision=0;
let grantedUid=null;
window.miaFirebaseIdToken="";
gateStatus.textContent="Vérification de ta connexion…";
onIdTokenChanged(firebaseAuth,async user=>{
 const revision=++sessionRevision;
 const current=()=>revision===sessionRevision&&firebaseAuth.currentUser===user;
 function locked(message){
  grantedUid=null;
  window.miaFirebaseIdToken="";
  setConversationAccess(false);
  gateStatus.textContent=message;
  window.dispatchEvent(new CustomEvent("mia-auth-ready",{detail:{user:null}}));
 }
 if(!user){if(current())locked("Aucune session Google n’a été retrouvée sur cette page.");return;}
 if(grantedUid!==user.uid)locked("Vérification de ta connexion…");
 try{
  const result=await user.getIdTokenResult();
  if(!current())return;
  if(result.claims.email_verified!==true){
    locked("Connexion reconnue, mais ton adresse e-mail n’est pas encore vérifiée.");
    return;
  }
  grantedUid=user.uid;
  window.miaFirebaseIdToken=result.token;
  setConversationAccess(true);
  gateStatus.textContent="";
  window.dispatchEvent(new CustomEvent("mia-auth-ready",{detail:{user:{uid:user.uid,email:user.email}}}));
 }catch(error){
  if(current())locked(error?.code==="auth/network-request-failed"?"La vérification Google n’a pas pu joindre le réseau. Réessaie.":"Google n’a pas pu vérifier cette session. Reconnecte-toi depuis la page Compte.");
 }
});
