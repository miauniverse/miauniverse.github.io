import { firebaseAuth, firestore } from "./firebase-config.js";
import {
  createUserWithEmailAndPassword, sendEmailVerification,
  signInWithEmailAndPassword, sendPasswordResetEmail,
  signOut, onAuthStateChanged, reload, updateProfile
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { doc, getDoc, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const $ = id => document.getElementById(id);
const signup = $("signup"), login = $("login"), verify = $("verify");
const status = message => $("status").textContent = message;
function show(which) {
  signup.classList.toggle("hidden", which !== "signup");
  login.classList.toggle("hidden", which !== "login");
  verify.classList.toggle("hidden", which !== "verify");
}
$("show-signup").onclick = () => show("signup");
$("show-login").onclick = () => show("login");

async function saveProfile(user, data) {
  const ref = doc(firestore, "users", user.uid);
  const old = await getDoc(ref);
  if (!old.exists()) {
    await setDoc(ref, {
      firstName: data.firstName,
      lastName: data.lastName,
      country: data.country,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
  }
}

signup.addEventListener("submit", async event => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(signup));
  const firstName = String(data.firstName||"").trim();
  const lastName = String(data.lastName||"").trim();
  const country = String(data.country||"").trim();
  const email = String(data.email||"").trim();
  try {
    status("Création du compte…");
    const credential = await createUserWithEmailAndPassword(firebaseAuth, email, data.password);
    await updateProfile(credential.user, {displayName: firstName + " " + lastName});
    await saveProfile(credential.user, {firstName,lastName,country});
    await sendEmailVerification(credential.user, {url: location.origin + "/index.html"});
    show("verify");
    status("Compte créé. Confirme ton adresse pour débloquer Mia.");
  } catch (error) {
    status(error?.code === "auth/email-already-in-use" ? "Cette adresse possède déjà un compte. Connecte-toi." : "Création impossible. Vérifie les champs et réessaie.");
  }
});

login.addEventListener("submit", async event => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(login));
  try {
    status("Connexion…");
    const credential = await signInWithEmailAndPassword(firebaseAuth, String(data.email||"").trim(), data.password);
    await reload(credential.user);
    if (!credential.user.emailVerified) {
      await sendEmailVerification(credential.user, {url: location.origin + "/index.html"});
      show("verify");
      status("Adresse non confirmée. Un nouveau lien vient d’être envoyé.");
      return;
    }
    location.href = "index.html";
  } catch {
    status("Adresse e-mail ou mot de passe invalide.");
  }
});

$("reset-password").onclick = async () => {
  const email = login.elements.email.value.trim();
  if (!email) return status("Saisis ton adresse e-mail pour recevoir un lien.");
  try {
    await sendPasswordResetEmail(firebaseAuth, email);
    status("Si un compte correspond à cette adresse, un lien de réinitialisation a été envoyé.");
  } catch {
    status("Envoi impossible pour le moment. Réessaie plus tard.");
  }
};
$("check-verified").onclick = async () => {
  const user = firebaseAuth.currentUser;
  if (!user) return show("login");
  await reload(user);
  if (user.emailVerified) location.href = "index.html";
  else status("L’adresse n’est pas encore confirmée. Ouvre le lien reçu par e-mail.");
};
$("resend-verification").onclick = async () => {
  try { await sendEmailVerification(firebaseAuth.currentUser, {url: location.origin + "/index.html"}); status("Lien renvoyé."); }
  catch { status("Impossible de renvoyer le lien pour le moment."); }
};
$("verify-signout").onclick = async () => { await signOut(firebaseAuth); show("login"); status(""); };

onAuthStateChanged(firebaseAuth, async user => {
  if (!user) return;
  await reload(user);
  if (user.emailVerified) { location.href = "index.html"; return; }
  show("verify");
});
