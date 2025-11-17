import 'react-native-get-random-values';
import 'react-native-url-polyfill/auto'; 
// src/config/firebase.js
import { initializeApp, getApps } from 'firebase/app';
import {
  initializeAuth,
  getReactNativePersistence,
  getAuth,
} from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import AsyncStorage from '@react-native-async-storage/async-storage';

const firebaseConfig = {
  apiKey: 'AIzaSyBQjeLn-2WT7_a0g-hYAXcy5_BfmVQsvOQ',
  authDomain: 'binwise-91c87.firebaseapp.com',
  projectId: 'binwise-91c87',
  storageBucket: 'binwise-91c87.firebasestorage.app',
  messagingSenderId: '504453340034',
  appId: '1:504453340034:android:c5d30cc11a9d803d610d9b',
};

let app;
let auth;
let db;

// Fix for React Native URL compatibility
if (typeof global.URL === 'undefined') {
  global.URL = require('react-native-url-polyfill/auto');
}

if (getApps().length === 0) {
  app = initializeApp(firebaseConfig);
  auth = initializeAuth(app, {
    persistence: getReactNativePersistence(AsyncStorage),
  });
  db = getFirestore(app);
} else {
  app = getApps()[0];
  auth = getAuth(app);
  db = getFirestore(app);
}

export { auth, db };
export default app;
