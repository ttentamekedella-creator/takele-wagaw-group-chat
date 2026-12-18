import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getDatabase } from 'firebase/database';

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

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const database = getDatabase(app);
