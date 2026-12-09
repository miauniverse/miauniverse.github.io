import { firebaseAuth, firestore } from "./firebase-config.js";
import {
  deleteDoc, doc, getDoc, serverTimestamp, setDoc
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const memoryRef = () => {
  const user = firebaseAuth.currentUser;
  if (!user || !user.emailVerified) throw new Error("Compte confirmé requis.");
  return doc(firestore, "users", user.uid, "memory", "conversation");
};

export async function loadConversation() {
  const snapshot = await getDoc(memoryRef());
  if (!snapshot.exists()) return [];
  try {
    const turns = JSON.parse(snapshot.data().text || "[]");
    if (!Array.isArray(turns)) return [];
    return turns
      .filter(item => item && ["user", "assistant"].includes(item.role) && typeof item.content === "string")
      .slice(-20);
  } catch {
    return [];
  }
}

export async function saveConversation(turns) {
  const ref = memoryRef();
  const bounded = (Array.isArray(turns) ? turns : [])
    .filter(item => item && ["user", "assistant"].includes(item.role) && typeof item.content === "string")
    .slice(-20)
    .map(item => ({role:item.role, content:item.content.slice(0,8000)}));
  const text = JSON.stringify(bounded);
  if (text.length > 180000) throw new Error("L’historique dépasse la limite autorisée.");
  const existing = await getDoc(ref);
  const data = {text, updatedAt:serverTimestamp()};
  if (!existing.exists()) data.createdAt = serverTimestamp();
  await setDoc(ref, data, {merge:true});
}

export async function clearConversation() {
  await deleteDoc(memoryRef());
}
