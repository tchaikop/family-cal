import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyBuSP8JjGD9Njx2X90Ixx9r2QCIr9cKAeU",
  authDomain: "tchaikop-geunhee-cal.firebaseapp.com",
  projectId: "tchaikop-geunhee-cal",
  storageBucket: "tchaikop-geunhee-cal.firebasestorage.app",
  messagingSenderId: "6074563209",
  appId: "1:6074563209:web:4f503a56b2407d52c1a458",
  measurementId: "G-DV42EGJ46J"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
