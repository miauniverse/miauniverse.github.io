import { firebaseAuth } from "./firebase-config.js";
import { onIdTokenChanged, signOut } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { loadConversation, saveConversation, clearConversation } from "./firebase-memory.js";

const main = document.querySelector("main");
const overlay = document.createElement("section");
overlay.setAttribute("role","dialog");
overlay.setAttribute("aria-modal","true");
overlay.setAttribute("aria-labelledby","mia-gate-title");
overlay.style.cssText="position:fixed;inset:0;z-index:10000;display:grid;place-items:center;padding:18px;background:#090c14;color:#f7f6fc;font:16px system-ui,sans-serif;overflow:auto";
overlay.innerHTML=`
 <div style="width:min(100%,620px);padding:clamp(22px,5vw,40px);border:1px solid #5b4b79;border-radius:22px;background:#15131f;box-shadow:0 20px 70px #0009">
  <p style="color:#cfadff;font-weight:700;letter-spacing:.08em">MIA UNIVERSE</p>
  <h1 id="mia-gate-title">Bonjour, je suis Mia.</h1>
  <p>Je peux répondre à des questions, aider à écrire et programmer, et rechercher des informations. Pour utiliser ces services, crée un compte ou connecte-toi.</p>
  <details style="margin:18px 0"><summary style="cursor:pointer">Que se passe-t-il après l’inscription ?</summary><p>Tu confirmes ton adresse e-mail. Ton profil et ton historique sont enregistrés dans ton espace Firestore privé associé à ton compte.</p></details>
  <details style="margin:18px 0"><summary style="cursor:pointer">Comment créer un compte ?</summary><p>Choisis « Créer un compte », indique ton nom, prénom, pays, e-mail et mot de passe, puis confirme ton adresse.</p></details>
  <p id="mia-gate-status" role="status" aria-live="polite"></p>
  <p><a href="compte.html" style="display:inline-block;padding:12px 18px;border-radius:10px;background:#c9a7ff;color:#160c28;font-weight:700;text-decoration:none">Créer un compte / se connecter</a></p>
  <p><a href="conditions.html" style="color:#d8baff">Conditions</a> · <a href="confidentialite.html" style="color:#d8baff">Confidentialité</a></p>
 </div>`;
document.body.append(overlay);
if (main) { main.inert=true; main.setAttribute("aria-hidden","true"); }

const accountButton=document.createElement("button");
accountButton.type="button";
accountButton.style.cssText="position:fixed;z-index:10001;right:14px;top:14px;padding:10px 14px;border:1px solid #9178b5;border-radius:12px;background:#181421;color:#fff";
accountButton.hidden=true;
accountButton.onclick=async()=>{ await signOut(firebaseAuth); };
document.body.append(accountButton);

window.miaFirebaseMemory={loadConversation,saveConversation,clearConversation};
window.miaFirebaseIdToken="";
onIdTokenChanged(firebaseAuth,async user=>{
  if(!user){ window.miaFirebaseIdToken=""; overlay.hidden=false; if(main){main.inert=true;main.setAttribute("aria-hidden","true");} accountButton.hidden=true; window.dispatchEvent(new CustomEvent("mia-auth-ready",{detail:{user:null}})); return; }
  try { await user.reload(); } catch {}
  if(!user.emailVerified){
    window.miaFirebaseIdToken="";
    overlay.hidden=false;
    overlay.querySelector("#mia-gate-status").textContent="Confirme ton adresse e-mail pour utiliser les services de Mia.";
    if(main){main.inert=true;main.setAttribute("aria-hidden","true");}
    accountButton.hidden=true;
    window.dispatchEvent(new CustomEvent("mia-auth-ready",{detail:{user:null}}));
    return;
  }
  window.miaFirebaseIdToken=await user.getIdToken();
  overlay.hidden=true;
  if(main){main.inert=false;main.removeAttribute("aria-hidden");}
  accountButton.textContent=(user.displayName||user.email||"Mon compte")+" · Déconnexion";
  accountButton.hidden=false;
  window.dispatchEvent(new CustomEvent("mia-auth-ready",{detail:{user:{uid:user.uid,email:user.email}}}));
});
