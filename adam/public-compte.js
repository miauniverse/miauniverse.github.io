import {firebaseAuth} from '../firebase-config.js';
import {onIdTokenChanged,signOut} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
const link=document.getElementById('adamCompte'),button=document.createElement('button');button.type='button';button.className='border';button.hidden=true;button.textContent='Déconnexion';link.after(button);button.onclick=async()=>{try{await signOut(firebaseAuth)}catch{button.textContent='Réessayer la déconnexion'}};onIdTokenChanged(firebaseAuth,user=>{button.hidden=!user;link.textContent=user?'Mon compte':'Connexion / inscription'});
