"use strict";
// Configure the opaque form ID only. Never put a mailbox or API secret in this file.
const FORM_ID = "xgayylyv";
const byId = id => document.getElementById(id);
const form = byId("contact");
const fields = byId("fields");
const subject = byId("subject");
const language = byId("language");
const message = byId("message");
const button = byId("submit");
const status = byId("status");
const email = byId("email");
function reflectSubject() {
  const wantsLanguage = subject.value === "Demander une langue";
  byId("language-block").hidden = !wantsLanguage;
  language.disabled = !wantsLanguage;
  language.required = wantsLanguage;
  message.required = !wantsLanguage;
  byId("optional-message").hidden = !wantsLanguage;
  const reporting = subject.value === "Faire un signalement";
  byId("report-hint").hidden = !reporting;
  if (reporting) message.setAttribute("aria-describedby", "report-hint");
  else message.removeAttribute("aria-describedby");
}
function reflectReply() {
  const wantsPhone = byId("reply").value === "Téléphone";
  const phone = byId("phone");
  byId("phone-block").hidden = !wantsPhone;
  phone.disabled = !wantsPhone;
  phone.required = wantsPhone;
  if (!wantsPhone) phone.value = "";
}
byId("reply").addEventListener("change", reflectReply);
reflectReply();
subject.addEventListener("change", reflectSubject);
reflectSubject();
form.addEventListener("submit", async event => {
  event.preventDefault();
  if (!/^[a-z0-9]{6,32}$/.test(FORM_ID) || button.disabled) return;
  if (!email.checkValidity() || !email.value.trim()) {
    status.textContent = "Indiquez une adresse e-mail valide avant d’envoyer.";
    email.reportValidity();
    return;
  }
  if ((language.required && !language.value.trim()) ||
      (message.required && !message.value.trim())) {
    status.textContent = language.required ? "Indiquez la langue souhaitée." : "Écrivez un message avant d’envoyer.";
    (language.required ? language : message).focus();
    return;
  }
  button.disabled = true;
  status.textContent = "Envoi en cours…";
  try {
    const response = await fetch(form.action, {
      method: "POST",
      body: new FormData(form),
      headers: {Accept: "application/json"},
      credentials: "omit"
    });
    if (!response.ok) throw Error("Delivery request rejected");
    form.reset();
    reflectSubject();
    reflectReply();
    status.textContent = "Merci, votre message a été transmis.";
  } catch {
    status.textContent = "Impossible de confirmer l’envoi. Votre texte est conservé sur cette page.";
  } finally {
    button.disabled = false;
  }
});
if (/^[a-z0-9]{6,32}$/.test(FORM_ID)) {
  form.action = "https://formspree.io/f/" + FORM_ID;
  fields.disabled = false;
  status.textContent = "";
}

