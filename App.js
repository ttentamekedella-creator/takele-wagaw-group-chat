import React, { useEffect, useState, useRef } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, FlatList,
  StyleSheet, Alert, SafeAreaView, StatusBar,
  KeyboardAvoidingView, Platform, ActivityIndicator,
  Image, Keyboard
} from 'react-native';

import * as ImagePicker from 'expo-image-picker';

import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth, onAuthStateChanged, createUserWithEmailAndPassword,
  signInWithEmailAndPassword, signOut
} from 'firebase/auth';
import {
  getDatabase, ref, push, set, onValue, query, limitToLast
} from 'firebase/database';

// FIREBASE CONFIG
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

const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getDatabase(app);

const ADMIN_EMAIL = 'ttentamekedella@gmail.com';

// ImgBB API KEY: ከImgBB የምታገኘውን API Key እዚህ አስገባ
const IMGBB_API_KEY = 'YOUR_IMGBB_API_KEY';

export default function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [registerMode, setRegisterMode] = useState(false);
  const [message, setMessage] = useState('');
  const [messages, setMessages] = useState([]);
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const flatListRef = useRef(null);

  const isAdmin = user?.email?.toLowerCase() === ADMIN_EMAIL;

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, currentUser => {
      setUser(currentUser);
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!user) {
      setMessages([]);
      return;
    }

    const messagesQuery = query(
      ref(db, 'messages'),
      limitToLast(200)
    );

    const unsubscribe = onValue(messagesQuery, snapshot => {
      const data = snapshot.val();
      if (!data) {
        setMessages([]);
        return;
      }

      const list = Object.entries(data).map(([id, value]) => ({
        id,
        ...value
      }));

      list.sort((a, b) => (a.time || 0) - (b.time || 0));
      setMessages(list);
    }, error => {
      Alert.alert('Error', error.message);
    });

    return unsubscribe;
  }, [user]);

  const loginOrRegister = async () => {
    if (!email.trim() || !password.trim()) {
      Alert.alert('ማስጠንቀቂያ', 'Email እና Password አስገባ።');
      return;
    }

    if (registerMode && !name.trim()) {
      Alert.alert('ማስጠንቀቂያ', 'ስምህን አስገባ።');
      return;
    }

    try {
      setLoading(true);

      if (registerMode) {
        const result = await createUserWithEmailAndPassword(
          auth, email.trim(), password
        );

        await set(ref(db, 'users/' + result.user.uid), {
          name: name.trim(),
          email: email.trim().toLowerCase(),
          joinedAt: Date.now()
        });
      } else {
        await signInWithEmailAndPassword(
          auth, email.trim(), password
        );
      }
    } catch (error) {
      Alert.alert('Login Error', error.message);
    } finally {
      setLoading(false);
    }
  };

  const sendMessage = async (imageUrl = '') => {
    if (!message.trim() && !imageUrl) return;
    if (!user) return;

    try {
      setSending(true);

      const newMessage = push(ref(db, 'messages'));

      await set(newMessage, {
        uid: user.uid,
        email: user.email,
        name: name.trim() || user.email.split('@')[0],
        text: message.trim(),
        image: imageUrl,
        time: Date.now()
      });

      setMessage('');
      Keyboard.dismiss();
    } catch (error) {
      Alert.alert('Message Error', error.message);
    } finally {
      setSending(false);
    }
  };

  const uploadImage = async (asset) => {
    if (IMGBB_API_KEY === 'YOUR_IMGBB_API_KEY') {
      Alert.alert(
        'ImgBB API Key',
        'የImgBB API Key አልገባም። በApp.js ውስጥ YOUR_IMGBB_API_KEY በሚለው ቦታ ቁልፉን አስገባ።'
      );
      return;
    }

    try {
      setUploading(true);

      let base64 = asset.base64;

      if (!base64) {
        Alert.alert('Error', 'ፎቶውን ማንበብ አልተቻለም።');
        return;
      }

      const formData = new FormData();
      formData.append('key', IMGBB_API_KEY);
      formData.append('image', base64);

      const response = await fetch('https://api.imgbb.com/1/upload', {
        method: 'POST',
        body: formData
      });

      const result = await response.json();

      if (!result.success || !result.data?.url) {
        throw new Error(result.error?.message || 'Photo upload failed');
      }

      await sendMessage(result.data.url);
    } catch (error) {
      Alert.alert('Photo Error', error.message);
    } finally {
      setUploading(false);
    }
  };

  const choosePhoto = async (camera = false) => {
    try {
      const permission = camera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        Alert.alert('Permission', 'የፎቶ ፈቃድ ያስፈልጋል።');
        return;
      }

      const options = {
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        quality: 0.7,
        base64: true
      };

      const result = camera
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);

      if (!result.canceled && result.assets?.length) {
        await uploadImage(result.assets[0]);
      }
    } catch (error) {
      Alert.alert('Photo Error', error.message);
    }
  };

  const formatTime = (time) => {
    if (!time) return '';
    return new Date(time).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const renderMessage = ({ item }) => {
    const mine = item.uid === user?.uid;
    const adminMessage =
      item.email?.toLowerCase() === ADMIN_EMAIL;

    return (
      <View style={[
        styles.messageRow,
        mine ? styles.myRow : styles.otherRow
      ]}>
        <View style={[
          styles.messageBubble,
          mine ? styles.myBubble : styles.otherBubble
        ]}>
          <View style={styles.nameRow}>
            <Text style={[
              styles.senderName,
              mine && styles.mySenderName
            ]}>
              {item.name || 'User'}
            </Text>

            {adminMessage && (
              <Text style={styles.adminTag}>ADMIN</Text>
            )}
          </View>

          {!!item.text && (
            <Text style={[
              styles.messageText,
              mine && styles.myMessageText
            ]}>
              {item.text}
            </Text>
          )}

          {!!item.image && (
            <Image
              source={{ uri: item.image }}
              style={styles.photo}
              resizeMode="cover"
            />
          )}

          <Text style={[
            styles.timeText,
            mine && styles.myTimeText
          ]}>
            {formatTime(item.time)}
          </Text>
        </View>
      </View>
    );
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#1261A0" />
        <Text style={styles.loadingText}>Loading...</Text>
      </View>
    );
  }

  if (!user) {
    return (
      <SafeAreaView style={styles.loginScreen}>
        <StatusBar backgroundColor="#07518B" barStyle="light-content" />

        <View style={styles.loginHeader}>
          <Text style={styles.logo}>TW</Text>
          <Text style={styles.appTitle}>Takele Wagaw</Text>
          <Text style={styles.appSubtitle}>GROUP CHAT</Text>
          <Text style={styles.welcome}>
            እንኳን ወደ ቡድናችን በደህና መጡ
          </Text>
        </View>

        <View style={styles.loginCard}>
          <Text style={styles.loginTitle}>
            {registerMode ? 'Create Account' : 'Welcome Back'}
          </Text>

          {registerMode && (
            <TextInput
              style={styles.input}
              placeholder="Full Name"
              value={name}
              onChangeText={setName}
              autoCapitalize="words"
            />
          )}

          <TextInput
            style={styles.input}
            placeholder="Email Address"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
          />

          <TextInput
            style={styles.input}
            placeholder="Password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
          />

          <TouchableOpacity
            style={styles.primaryButton}
            onPress={loginOrRegister}
          >
            <Text style={styles.buttonText}>
              {registerMode ? 'REGISTER' : 'LOGIN'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setRegisterMode(!registerMode)}
            style={styles.switchButton}
          >
            <Text style={styles.switchText}>
              {registerMode
                ? 'Already have an account? Login'
                : "Don't have an account? Register"}
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar backgroundColor="#07518B" barStyle="light-content" />

      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>Takele Wagaw</Text>
          <Text style={styles.headerSubtitle}>
            GROUP CHAT • Online Community
          </Text>
        </View>

        <TouchableOpacity
          style={styles.logoutButton}
          onPress={() => signOut(auth)}
        >
          <Text style={styles.logoutText}>Logout</Text>
        </TouchableOpacity>
      </View>

      {isAdmin && (
        <View style={styles.adminBanner}>
          <Text style={styles.adminBannerText}>
            ★ ADMIN ACCOUNT — Takele Wagaw
          </Text>
        </View>
      )}

      <FlatList
        ref={flatListRef}
        data={messages}
        keyExtractor={item => item.id}
        renderItem={renderMessage}
        contentContainerStyle={styles.messagesList}
        onContentSizeChange={() =>
          flatListRef.current?.scrollToEnd({ animated: true })
        }
        ListEmptyComponent={
          <Text style={styles.emptyText}>
            እንኳን ወደ ቡድናችን በደህና መጡ። የመጀመሪያ መልዕክት ይላኩ!
          </Text>
        }
      />

      {(sending || uploading) && (
        <View style={styles.uploading}>
          <ActivityIndicator color="#1261A0" />
          <Text style={styles.uploadingText}>
            {uploading ? 'Photo uploading...' : 'Sending...'}
          </Text>
        </View>
      )}

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 85 : 0}
      >
        <View style={styles.composer}>
          <TouchableOpacity
            style={styles.photoButton}
            onPress={() => choosePhoto(true)}
          >
            <Text style={styles.photoButtonText}>📷</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.photoButton}
            onPress={() => choosePhoto(false)}
          >
            <Text style={styles.photoButtonText}>🖼️</Text>
          </TouchableOpacity>

          <TextInput
            style={styles.messageInput}
            placeholder="Write a message..."
            value={message}
            onChangeText={setMessage}
            multiline
            maxLength={2000}
          />

          <TouchableOpacity
            style={styles.sendButton}
            onPress={() => sendMessage()}
            disabled={sending || uploading}
          >
            <Text style={styles.sendText}>➤</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F1F5F9'
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F1F5F9'
  },
  loadingText: {
    marginTop: 10,
    color: '#1261A0'
  },
  loginScreen: {
    flex: 1,
    backgroundColor: '#07518B',
    justifyContent: 'center',
    padding: 20
  },
  loginHeader: {
    alignItems: 'center',
    marginBottom: 25
  },
  logo: {
    width: 75,
    height: 75,
    borderRadius: 40,
    backgroundColor: '#FFFFFF',
    color: '#07518B',
    textAlign: 'center',
    textAlignVertical: 'center',
    fontSize: 27,
    fontWeight: 'bold',
    overflow: 'hidden',
    paddingTop: 17
  },
  appTitle: {
    color: '#FFFFFF',
    fontSize: 25,
    fontWeight: 'bold',
    marginTop: 12
  },
  appSubtitle: {
    color: '#DCEEFF',
    fontSize: 14,
    letterSpacing: 4,
    marginTop: 3
  },
  welcome: {
    color: '#FFFFFF',
    fontSize: 15,
    marginTop: 15
  },
  loginCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 20
  },
  loginTitle: {
    color: '#07518B',
    fontSize: 23,
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 20
  },
  input: {
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#D5E0EA',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 13,
    marginBottom: 13,
    fontSize: 15
  },
  primaryButton: {
    backgroundColor: '#07518B',
    borderRadius: 10,
    padding: 15,
    alignItems: 'center',
    marginTop: 5
  },
  buttonText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 16
  },
  switchButton: {
    padding: 15,
    alignItems: 'center'
  },
  switchText: {
    color: '#07518B',
    fontWeight: '600'
  },
  header: {
    backgroundColor: '#07518B',
    paddingHorizontal: 15,
    paddingVertical: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  headerTitle: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: 'bold'
  },
  headerSubtitle: {
    color: '#DCEEFF',
    fontSize: 11,
    marginTop: 3
  },
  logoutButton: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 8
  },
  logoutText: {
    color: '#07518B',
    fontWeight: 'bold'
  },
  adminBanner: {
    backgroundColor: '#DCEEFF',
    padding: 8,
    alignItems: 'center'
  },
  adminBannerText: {
    color: '#07518B',
    fontWeight: 'bold',
    fontSize: 12
  },
  messagesList: {
    padding: 12,
    paddingBottom: 15
  },
  messageRow: {
    width: '100%',
    marginVertical: 5,
    flexDirection: 'row'
  },
  myRow: {
    justifyContent: 'flex-end'
  },
  otherRow: {
    justifyContent: 'flex-start'
  },
  messageBubble: {
    maxWidth: '85%',
    minWidth: 90,
    borderRadius: 14,
    padding: 10
  },
  myBubble: {
    backgroundColor: '#1261A0',
    borderBottomRightRadius: 3
  },
  otherBubble: {
    backgroundColor: '#FFFFFF',
    borderBottomLeftRadius: 3
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 5
  },
  senderName: {
    color: '#07518B',
    fontWeight: 'bold',
    fontSize: 12
  },
  mySenderName: {
    color: '#FFFFFF'
  },
  adminTag: {
    color: '#F9C74F',
    fontSize: 10,
    fontWeight: 'bold',
    marginLeft: 7
  },
  messageText: {
    color: '#172B3A',
    fontSize: 15
  },
  myMessageText: {
    color: '#FFFFFF'
  },
  photo: {
    width: 210,
    height: 190,
    borderRadius: 10,
    marginTop: 5
  },
  timeText: {
    color: '#8293A2',
    fontSize: 10,
    textAlign: 'right',
    marginTop: 5
  },
  myTimeText: {
    color: '#DCEEFF'
  },
  emptyText: {
    textAlign: 'center',
    color: '#718096',
    marginTop: 50,
    fontSize: 15,
    paddingHorizontal: 20
  },
  uploading: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 6
  },
  uploadingText: {
    marginLeft: 8,
    color: '#1261A0'
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 7,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: '#DCE4EC'
  },
  photoButton: {
    width: 38,
    height: 42,
    justifyContent: 'center',
    alignItems: 'center'
  },
  photoButtonText: {
    fontSize: 22
  },
  messageInput: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 9,
    maxHeight: 100,
    minHeight: 42,
    fontSize: 15,
    marginHorizontal: 4
  },
  sendButton: {
    backgroundColor: '#07518B',
    width: 42,
    height: 42,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center'
  },
  sendText: {
    color: '#FFFFFF',
    fontSize: 23,
    fontWeight: 'bold'
  }
});
