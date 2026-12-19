import { initializeApp, getApp, getApps } from 'firebase/app';

import {
  initializeAuth,
  getAuth,
  getReactNativePersistence
} from 'firebase/auth';

import AsyncStorage from '@react-native-async-storage/async-storage';

import { getDatabase } from 'firebase/database';

import { getStorage } from 'firebase/storage';

// የFirebase Console ከራስህ Project Settings የምታገኘውን መረጃ አስገባ
const firebaseConfig = {
  apiKey: 'YOUR_API_KEY',
  authDomain: 'a221d.firebaseapp.com',
  databaseURL: 'https://a221d-default-rtdb.firebaseio.com',
  projectId: 'a221d',
  storageBucket: 'YOUR_STORAGE_BUCKET',
  messagingSenderId: 'YOUR_MESSAGING_SENDER_ID',
  appId: 'YOUR_APP_ID'
};

// Initialize Firebase
const app = getApps().length
  ? getApp()
  : initializeApp(firebaseConfig);

// Initialize Authentication
let auth;

try {
  auth = initializeAuth(app, {
    persistence: getReactNativePersistence(AsyncStorage)
  });
} catch (error) {
  auth = getAuth(app);
}

// Initialize Database and Storage
const database = getDatabase(app);
const storage = getStorage(app);

export {
  app,
  auth,
  database,
  storage
};
