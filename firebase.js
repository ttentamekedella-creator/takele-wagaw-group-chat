import { initializeApp, getApp, getApps } from 'firebase/app';

import {
  initializeAuth,
  getAuth,
  getReactNativePersistence
} from 'firebase/auth';

import AsyncStorage from '@react-native-async-storage/async-storage';

import { getDatabase } from 'firebase/database';
import { getStorage } from 'firebase/storage';

const firebaseConfig = {
  apiKey: "AIzaSyCW80r-P0kpWQC87f-tYpTr0jfvL9hdSSU",
  authDomain: "takele-wagaw-group-chat-a221d.firebaseapp.com",
  databaseURL: "https://takele-wagaw-group-chat-a221d-default-rtdb.firebaseio.com",
  projectId: "takele-wagaw-group-chat-a221d",
  storageBucket: "takele-wagaw-group-chat-a221d.firebasestorage.app",
  messagingSenderId: "719216216240",
  appId: "1:719216216240:web:21aab161d3628be47c9375",
  measurementId: "G-8JR22CS1D7"
};

const app = getApps().length
  ? getApp()
  : initializeApp(firebaseConfig);

let auth;

try {
  auth = initializeAuth(app, {
    persistence: getReactNativePersistence(AsyncStorage)
  });
} catch (error) {
  auth = getAuth(app);
}

const database = getDatabase(app);
const storage = getStorage(app);

export { app, auth, database, storage };
