import { firebaseAuth } from "./firebase-config.js";
import { onIdTokenChanged, signOut } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

const header = document.querySelector("header.site-header");
if (header) {
  const loginLink = document.createElement("a");
  loginLink.id = "mia-account-login";
  loginLink.href = "compte.html";
  loginLink.textContent = "Connexion / inscription";
  loginLink.title = "Accès facultatif au compte Google";
  header.append(loginLink);

  const signoutButton = document.createElement("button");
  signoutButton.id = "mia-account-signout";
  signoutButton.type = "button";
  signoutButton.setAttribute("aria-label", "Se déconnecter");
  signoutButton.title = "Se déconnecter";
  signoutButton.innerHTML = '<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10 17l5-5-5-5m5 5H3m10-8h6a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-6"/></svg>';
  signoutButton.hidden = true;
  signoutButton.onclick = async () => { await signOut(firebaseAuth); };
  header.append(signoutButton);

  let sessionRevision = 0;
  let grantedUid = null;
  window.miaFirebaseIdToken = "";

  onIdTokenChanged(firebaseAuth, async user => {
    const revision = ++sessionRevision;
    const current = () => revision === sessionRevision && firebaseAuth.currentUser === user;

    if (!user) {
      grantedUid = null;
      window.miaFirebaseIdToken = "";
      loginLink.hidden = false;
      loginLink.textContent = "Connexion / inscription";
      signoutButton.hidden = true;
      window.dispatchEvent(new CustomEvent("mia-auth-ready", {detail:{user:null}}));
      return;
    }

    try {
      const result = await user.getIdTokenResult();
      if (!current()) return;
      if (result.claims.email_verified !== true) {
        grantedUid = null;
        window.miaFirebaseIdToken = "";
        loginLink.hidden = false;
        loginLink.textContent = "Terminer la connexion";
        loginLink.title = "Vérifie ton adresse pour utiliser la voix personnalisée de Marc.";
        signoutButton.hidden = true;
        window.dispatchEvent(new CustomEvent("mia-auth-ready", {detail:{user:null}}));
        return;
      }

      grantedUid = user.uid;
      window.miaFirebaseIdToken = result.token;
      loginLink.hidden = true;
      signoutButton.hidden = false;
      window.dispatchEvent(new CustomEvent("mia-auth-ready", {
        detail:{user:{uid:user.uid, email:user.email}}
      }));
    } catch {
      if (!current()) return;
      grantedUid = null;
      window.miaFirebaseIdToken = "";
      loginLink.hidden = false;
      loginLink.textContent = "Connexion / inscription";
      loginLink.title = "Accès facultatif au compte Google";
      signoutButton.hidden = true;
      window.dispatchEvent(new CustomEvent("mia-auth-ready", {detail:{user:null}}));
    }
  });
}
