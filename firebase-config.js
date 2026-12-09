import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

export const firebaseConfig = {
  apiKey: "AIzaSyC_XTNl6-Igh8O9QIYe10hVtmZ7l009pTs",
  authDomain: "tiktakboost-87b0a.firebaseapp.com",
  projectId: "tiktakboost-87b0a",
  storageBucket: "tiktakboost-87b0a.firebasestorage.app",
  messagingSenderId: "1064407600714",
  appId: "1:1064407600714:web:eab7b1415932955c4020b3",
  measurementId: "G-JNKN2J6TFX"
};

export const firebaseApp = initializeApp(firebaseConfig);
export const firebaseAuth = getAuth(firebaseApp);
export const firestore = getFirestore(firebaseApp);
