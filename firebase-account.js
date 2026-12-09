import { firebaseAuth } from "./firebase-config.js";
import {
  createUserWithEmailAndPassword, sendEmailVerification,
  signInWithEmailAndPassword, sendPasswordResetEmail,
  signOut, onAuthStateChanged, reload
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

const $ = id => document.getElementById(id);
const signup = $("signup"), login = $("login"), verify = $("verify");
const status = message => $("status").textContent = message;
function show(which) {
  signup.classList.toggle("hidden", which !== "signup");
  login.classList.toggle("hidden", which !== "login");
  verify.classList.toggle("hidden", which !== "verify");
}
function errorMessage(error, action = "email") {
  switch (error?.code) {
    case "auth/unauthorized-continue-uri":
    case "auth/invalid-continue-uri":
      return "Firebase refuse l’adresse de retour. Dans Firebase Console, ajoute miauniverse.github.io aux domaines autorisés, puis réessaie.";
    case "auth/unauthorized-domain":
      return "Ce site n’est pas autorisé dans Firebase. Ajoute miauniverse.github.io dans Authentication > Paramètres > Domaines autorisés.";
    case "auth/too-many-requests":
      return "Trop de tentatives. Attends un peu avant de réessayer.";
    case "auth/network-request-failed":
      return "Connexion réseau impossible. Vérifie Internet puis réessaie.";
    case "auth/operation-not-allowed":
      return "La connexion par e-mail est désactivée dans Firebase Authentication.";
    case "auth/invalid-email":
      return "Cette adresse e-mail n’est pas valide.";
    case "auth/weak-password":
      return "Choisis un mot de passe plus long.";
    case "auth/email-already-in-use":
      return "Cette adresse possède déjà un compte. Connecte-toi.";
    case "auth/invalid-credential":
    case "auth/user-not-found":
    case "auth/wrong-password":
      return "Adresse e-mail ou mot de passe invalide.";
    default:
      return action === "verification"
        ? "Firebase n’a pas pu envoyer le lien. Vérifie les domaines autorisés et réessaie."
        : "Une erreur est survenue. Réessaie dans un instant.";
  }
}
async function sendVerification(user) {
  const settings = { url: new URL("index.html", location.href).href };
  try {
    await sendEmailVerification(user, settings);
    return "Lien de confirmation envoyé. Vérifie aussi les courriers indésirables.";
  } catch (error) {
    // A GitHub Pages host may be missing from Firebase's authorized domains.
    // Retry without a continue URL so Firebase's standard action page can handle the link.
    if (["auth/unauthorized-continue-uri", "auth/invalid-continue-uri"].includes(error?.code)) {
      await sendEmailVerification(user);
      return "Lien envoyé via la page de confirmation Firebase. Après validation, reviens sur Mia Universe et vérifie ton adresse.";
    }
    throw error;
  }
}
$("show-signup").onclick = () => show("signup");
$("show-login").onclick = () => show("login");

signup.addEventListener("submit", async event => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(signup));
  const email = String(data.email || "").trim();
  status("Création du compte…");
  try {
    const credential = await createUserWithEmailAndPassword(firebaseAuth, email, data.password);
    show("verify");
    status("Compte créé. Envoi du lien de confirmation…");
    try {
      status(await sendVerification(credential.user));
    } catch (error) {
      status("Compte créé, mais le lien n’a pas été envoyé. " + errorMessage(error, "verification"));
    }
  } catch (error) {
    status(errorMessage(error, "signup"));
  }
});

login.addEventListener("submit", async event => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(login));
  status("Connexion…");
  let user;
  try {
    const credential = await signInWithEmailAndPassword(firebaseAuth, String(data.email || "").trim(), data.password);
    user = credential.user;
  } catch (error) {
    status(errorMessage(error, "login"));
    return;
  }
  try {
    await reload(user);
    if (user.emailVerified) {
      location.href = "index.html";
      return;
    }
    show("verify");
    status("Adresse non confirmée. Envoi d’un nouveau lien…");
    status(await sendVerification(user));
  } catch (error) {
    status(errorMessage(error, "verification"));
  }
});

$("reset-password").onclick = async () => {
  const email = login.elements.email.value.trim();
  if (!email) return status("Saisis ton adresse e-mail pour recevoir un lien.");
  try {
    await sendPasswordResetEmail(firebaseAuth, email);
    status("Si un compte correspond à cette adresse, un lien de réinitialisation a été envoyé.");
  } catch (error) {
    status(errorMessage(error));
  }
};
$("check-verified").onclick = async () => {
  const user = firebaseAuth.currentUser;
  if (!user) return show("login");
  try {
    await reload(user);
    if (user.emailVerified) location.href = "index.html";
    else status("L’adresse n’est pas encore confirmée. Ouvre le lien reçu, puis réessaie.");
  } catch (error) {
    status(errorMessage(error));
  }
};
$("resend-verification").onclick = async event => {
  const button = event.currentTarget;
  const user = firebaseAuth.currentUser;
  if (!user) {
    show("login");
    status("Reconnecte-toi pour renvoyer le lien de confirmation.");
    return;
  }
  button.disabled = true;
  status("Envoi du lien…");
  try {
    status(await sendVerification(user));
  } catch (error) {
    status(errorMessage(error, "verification"));
  } finally {
    button.disabled = false;
  }
};
$("verify-signout").onclick = async () => {
  await signOut(firebaseAuth);
  show("login");
  status("");
};

onAuthStateChanged(firebaseAuth, async user => {
  if (!user) return;
  try {
    await reload(user);
    if (user.emailVerified) {
      location.href = "index.html";
      return;
    }
    show("verify");
  } catch (error) {
    status(errorMessage(error));
  }
});
