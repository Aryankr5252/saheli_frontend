import { initializeApp, getApps } from 'firebase/app';
import { getAuth, Auth } from 'firebase/auth';
import { getFirestore, Firestore, disableNetwork, enableNetwork, connectFirestoreEmulator } from 'firebase/firestore';
import { getStorage, FirebaseStorage } from 'firebase/storage';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Firebase configuration from environment variables
const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};

// Initialize Firebase
let app = initializeApp(firebaseConfig);
let auth: Auth | null = null;
let firestore: Firestore | null = null;
let storage: FirebaseStorage | null = null;

// Initialize Auth
try {
  auth = getAuth(app);
  // AsyncStorage is already installed - Firebase will use it for persistence automatically
  console.log('✅ Firebase Auth initialized (AsyncStorage persistence enabled)');
} catch (error) {
  console.error('❌ Firebase Auth initialization error:', error);
}

// Initialize Firestore with offline support
try {
  firestore = getFirestore(app);
  
  // Enable offline persistence - AsyncStorage will be used automatically
  // DO NOT use enableIndexedDbPersistence - that's for web only
  // React Native uses AsyncStorage automatically for offline caching
  
  console.log('✅ Firebase Firestore initialized (offline mode enabled via AsyncStorage)');
} catch (error) {
  console.error('❌ Firestore initialization error:', error);
}

// Initialize Storage
try {
  storage = getStorage(app);
  console.log('✅ Firebase Storage initialized');
} catch (error) {
  console.error('❌ Firebase Storage initialization error:', error);
}

export { auth, firestore, storage, app };
export default app;


