import { initializeApp, getApp, getApps } from 'firebase/app';

import {
  initializeAuth,
  getAuth
} from 'firebase/auth';

import {
  getReactNativePersistence
} from 'firebase/auth';

import ReactNativeAsyncStorage from
  '@react-native-async-storage/async-storage';

import {
  getDatabase
} from 'firebase/database';

import {
  getStorage
} from 'firebase/storage';

// FIREBASE CONFIGURATION
const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_PROJECT_ID.firebaseapp.com",
  databaseURL: "https://YOUR_PROJECT_ID-default-rtdb.firebaseio.com",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_STORAGE_BUCKET",
  messagingSenderId: "YOUR_MESSAGING_SENDER_ID",
  appId: "YOUR_APP_ID"
};

// INITIALIZE FIREBASE
const app = getApps().length
  ? getApp()
  : initializeApp(firebaseConfig);

// AUTHENTICATION
let auth;

try {
  auth = initializeAuth(app, {
    persistence: getReactNativePersistence(
      ReactNativeAsyncStorage
    )
  });
} catch (error) {
  auth = getAuth(app);
}

// REALTIME DATABASE
const database = getDatabase(app);

// FIREBASE STORAGE
const storage = getStorage(app);

// EXPORT
export {
  app,
  auth,
  database,
  storage
};
