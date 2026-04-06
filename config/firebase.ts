// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import {
  browserLocalPersistence,
  getAuth,
  getReactNativePersistence,
  initializeAuth,
  setPersistence,
} from "firebase/auth";
import { getFirestore } from "firebase/firestore";

// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyAxgmr930lC8IKccaK3Y77-Qz_KFON8wWY",
  authDomain: "expense-tracker-app-1d498.firebaseapp.com",
  projectId: "expense-tracker-app-1d498",
  storageBucket: "expense-tracker-app-1d498.firebasestorage.app",
  messagingSenderId: "544666023196",
  appId: "1:544666023196:web:436eab01f5ff30adf776d9",
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// auth
export const auth =
  Platform.OS === "web"
    ? getAuth(app)
    : initializeAuth(app, {
        persistence: getReactNativePersistence(AsyncStorage),
      });

// On web, use local persistence; on native we keep default (in-memory).
if (Platform.OS === "web") {
  setPersistence(auth, browserLocalPersistence).catch(() => {
    // Best-effort; don't block app startup if persistence isn't available.
  });
}

// db
export const firestore = getFirestore(app);
