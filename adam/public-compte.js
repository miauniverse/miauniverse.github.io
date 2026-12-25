import {firebaseAuth} from '../firebase-config.js';
import {onIdTokenChanged,signOut} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
const link=document.getElementById('adamCompte'),button=document.createElement('button');button.type='button';button.className='border';button.hidden=true;button.textContent='Déconnexion';link.after(button);
let revision=0;
function reset(label='Connexion / inscription'){link.textContent=label;link.href='../compte.html?retour=adam';button.hidden=true;}
button.onclick=async()=>{try{await signOut(firebaseAuth)}catch{button.textContent='Réessayer la déconnexion'}};
link.textContent='Vérification de la connexion…';
onIdTokenChanged(firebaseAuth,async user=>{
 const current=++revision;if(!user){reset();return;}
 try{const result=await user.getIdTokenResult();if(current!==revision||firebaseAuth.currentUser!==user)return;
 if(result.claims.email_verified!==true){reset('Terminer la connexion');return;}
 link.textContent='Connecté';link.removeAttribute('href');button.hidden=false;button.textContent='Déconnexion';
 }catch{if(current===revision)reset('Connexion à vérifier');}
},()=>{++revision;reset('Connexion indisponible — réessayer')});
