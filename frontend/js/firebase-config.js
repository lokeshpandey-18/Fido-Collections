import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyDPdm53B7q9bm2eRqWqWNt39aMSuEvCuB0",
  authDomain: "fido-collections.firebaseapp.com",
  projectId: "fido-collections",
  storageBucket: "fido-collections.firebasestorage.app",
  messagingSenderId: "507511258134",
  appId: "1:507511258134:web:8798af85ae5a2212810937"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

export { db };