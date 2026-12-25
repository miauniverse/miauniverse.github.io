import { firebaseAuth } from "./firebase-config.js";
import {
  GoogleAuthProvider, signInWithPopup, getRedirectResult,
  signInWithEmailAndPassword, linkWithCredential, sendEmailVerification,
  onAuthStateChanged, reload
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

const $ = id => document.getElementById(id);
const status = message => $("status").textContent = message;
const googleProvider = new GoogleAuthProvider();
const returningToAdam = new URLSearchParams(location.search).get("retour") === "adam";
function completeVerifiedSession() {
  if (!returningToAdam) { location.replace("index.html"); return; }
  $("verify").classList.add("hidden");
  $("legacy-link").classList.add("hidden");
  $("google-signin").classList.add("hidden");
  $("accept-terms").closest("label").classList.add("hidden");
  $("adam-return").classList.remove("hidden");
  status("Connexion Google confirmée. Tu peux retourner à Adam.");
}
let pendingGoogleCredential = null;
let pendingGoogleEmail = "";

function errorMessage(error) {
  switch (error?.code) {
    case "auth/operation-not-allowed":
      return "La connexion Google n’est pas encore activée dans Firebase Authentication.";
    case "auth/unauthorized-domain":
      return "Le site actuel n’est pas autorisé pour la connexion Google. Contacte l’équipe d’Interstelliarc.";
    case "auth/too-many-requests":
      return "Google/Firebase bloque temporairement les tentatives. Attends avant de réessayer.";
    case "auth/network-request-failed":
      return "Connexion réseau impossible. Vérifie Internet puis réessaie.";
    case "auth/popup-blocked":
      return "Chrome a bloqué la fenêtre Google. Ouvre Interstelliarc directement dans Chrome et réessaie avec le bouton Continuer avec Google.";
    case "auth/popup-closed-by-user":
      return "Connexion Google annulée.";
    case "auth/account-exists-with-different-credential":
      return "Cette adresse a déjà un ancien compte. Utilise le formulaire de récupération affiché.";
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "Le mot de passe de l’ancien compte est incorrect.";
    case "auth/credential-already-in-use":
      return "Ce compte Google est déjà lié à un compte Mia différent.";
    default:
      return "Connexion Google impossible pour le moment. Réessaie dans un instant.";
  }
}

function showLegacyRecovery(error) {
  pendingGoogleCredential = GoogleAuthProvider.credentialFromError(error);
  pendingGoogleEmail = error?.customData?.email || "";
  if (!pendingGoogleCredential || !pendingGoogleEmail) {
    status(errorMessage(error));
    return;
  }
  $("legacy-email").value = pendingGoogleEmail;
  $("legacy-link").classList.remove("hidden");
  status("Relie une seule fois ton ancien compte à Google pour conserver l’accès.");
}

async function finishSignIn(user) {
  await reload(user);
  if (firebaseAuth.currentUser !== user) return;
  const claims = (await user.getIdTokenResult()).claims;
  if (claims.email_verified === true) {
    completeVerifiedSession();
    return;
  }
  $("verify").classList.remove("hidden");
  status("Compte Google reconnu. Firebase demande une confirmation supplémentaire pour cette adresse.");
}

async function handleGoogleResult(result) {
  if (!result?.user) return;
  $("legacy-link").classList.add("hidden");
  await finishSignIn(result.user);
}

async function startGoogleSignIn() {
  if (!$("accept-terms").checked) {
    status("Accepte les conditions et la politique de confidentialité pour continuer.");
    return;
  }
  const button = $("google-signin");
  button.disabled = true;
  status("Ouverture de Google…");
  try {
    await handleGoogleResult(await signInWithPopup(firebaseAuth, googleProvider));
  } catch (error) {
    if (error?.code === "auth/account-exists-with-different-credential") {
      showLegacyRecovery(error);
    } else {
      status(errorMessage(error));
    }
  } finally {
    button.disabled = false;
  }
}

$("google-signin").addEventListener("click", startGoogleSignIn);

$("legacy-link").addEventListener("submit", async event => {
  event.preventDefault();
  if (!pendingGoogleCredential) return status("Relance la connexion Google pour récupérer cet ancien compte.");
  const email = $("legacy-email").value.trim();
  const password = $("legacy-password").value;
  status("Association sécurisée des comptes…");
  try {
    const { user } = await signInWithEmailAndPassword(firebaseAuth, email, password);
    try {
      const result = await linkWithCredential(user, pendingGoogleCredential);
      pendingGoogleCredential = null;
      await finishSignIn(result.user);
    } catch (error) {
      if (error?.code === "auth/credential-already-in-use") {
        const { signInWithCredential } = await import("https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js");
        const result = await signInWithCredential(firebaseAuth, pendingGoogleCredential);
        pendingGoogleCredential = null;
        await finishSignIn(result.user);
      } else {
        status(errorMessage(error));
      }
    }
  } catch (error) {
    status(errorMessage(error));
  }
});

$("resend-verification").addEventListener("click", async event => {
  const button = event.currentTarget;
  const user = firebaseAuth.currentUser;
  if (!user) return status("Reconnecte-toi avec Google avant de demander un lien.");
  button.disabled = true;
  try {
    await sendEmailVerification(user, {url: new URL("index.html", location.href).href});
    status("Lien Firebase envoyé. Vérifie aussi les courriers indésirables.");
  } catch (error) {
    status(errorMessage(error));
  } finally {
    button.disabled = false;
  }
});

getRedirectResult(firebaseAuth)
  .then(handleGoogleResult)
  .catch(error => {
    if (error?.code === "auth/account-exists-with-different-credential") showLegacyRecovery(error);
    else status(errorMessage(error));
  });

onAuthStateChanged(firebaseAuth, async user => {
  if (!user) { $("adam-return").classList.add("hidden"); $("google-signin").classList.remove("hidden"); $("accept-terms").closest("label").classList.remove("hidden"); return; }
  try { await reload(user); } catch {}
  if (firebaseAuth.currentUser !== user) return;
  try {
    const result = await user.getIdTokenResult();
    if (firebaseAuth.currentUser !== user) return;
    if (result.claims.email_verified === true) completeVerifiedSession();
    else $("verify").classList.remove("hidden");
  } catch (error) {status(errorMessage(error));}
});
