
import { initializeApp } from "firebase/app";
import {getAuth, GoogleAuthProvider} from "firebase/auth"
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_APIKEY,
  authDomain: "interviewiq-3c5cc.firebaseapp.com",
  projectId: "interviewiq-3c5cc",
  storageBucket: "interviewiq-3c5cc.firebasestorage.app",
  messagingSenderId: "758139826789",
  appId: "1:758139826789:web:c55d12861946e58a7f0c8c"
};

const app = initializeApp(firebaseConfig);

const auth = getAuth(app)

const provider = new GoogleAuthProvider()

export {auth, provider}