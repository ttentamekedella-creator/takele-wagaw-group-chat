import React, { useEffect, useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  FlatList, StyleSheet, Alert, SafeAreaView,
  StatusBar, KeyboardAvoidingView, Platform,
  ActivityIndicator, Image, Linking
} from 'react-native';

import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';

import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth, onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword, signOut
} from 'firebase/auth';

import {
  getDatabase, ref, push, set, onValue
} from 'firebase/database';

import {
  getStorage, ref as storageRef,
  uploadBytes, getDownloadURL
} from 'firebase/storage';

const firebaseConfig = {
  apiKey: "AIzaSyCW80r-P0kpWQC87f-tYpTr0jfvL9hdSSU",
  authDomain: "takele-wagaw-group-chat-a221d.firebaseapp.com",
  databaseURL: "https://takele-wagaw-group-chat-a221d-default-rtdb.firebaseio.com",
  projectId: "takele-wagaw-group-chat-a221d",
  storageBucket: "takele-wagaw-group-chat-a221d.firebasestorage.app",
  messagingSenderId: "719216216240",
  appId: "1:719216216240:web:6c62a52858a18ce07c9375"
};

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getDatabase(app);
const storage = getStorage(app);

const ADMIN_EMAIL = 'ttentamekedella@gmail.com';

export default function App() {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState('login');
  const [screen, setScreen] = useState('chat');
  const [language, setLanguage] = useState('am');

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');

  const [messages, setMessages] = useState([]);
  const [members, setMembers] = useState([]);
  const [sending, setSending] = useState(false);

  const isAm = language === 'am';
  const t = (am, en) => isAm ? am : en;

  const isAdmin =
    user?.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase();

  // AUTH
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, currentUser => {
      setUser(currentUser);

      if (!currentUser) {
        setProfile(null);
        setLoading(false);
      }
    });

    return unsubscribe;
  }, []);

  // PROFILE
  useEffect(() => {
    if (!user) return;

    const unsubscribe = onValue(
      ref(db, 'users/' + user.uid),
      snapshot => {
        setProfile(snapshot.val() || {
          name: user.displayName || user.email,
          email: user.email
        });
        setLoading(false);
      },
      error => {
        setLoading(false);
        Alert.alert('Profile Error', error.message);
      }
    );

    return unsubscribe;
  }, [user]);

  // MESSAGES
  useEffect(() => {
    if (!user) {
      setMessages([]);
      return;
    }

    const unsubscribe = onValue(
      ref(db, 'messages'),
      snapshot => {
        const data = snapshot.val() || {};

        const list = Object.entries(data).map(([id, item]) => ({
          id,
          ...item
        }));

        list.sort((a, b) =>
          (a.createdAt || 0) - (b.createdAt || 0)
        );

        setMessages(list.slice(-200));
      },
      error => Alert.alert('Chat Error', error.message)
    );

    return unsubscribe;
  }, [user]);

  // ADMIN MEMBERS
  useEffect(() => {
    if (!user || !isAdmin) {
      setMembers([]);
      return;
    }

    const unsubscribe = onValue(
      ref(db, 'users'),
      snapshot => {
        const data = snapshot.val() || {};

        setMembers(
          Object.entries(data).map(([uid, item]) => ({
            uid,
            ...item
          }))
        );
      }
    );

    return unsubscribe;
  }, [user, isAdmin]);

  // LOGIN AND REGISTER
  const authenticate = async () => {
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail || !password) {
      Alert.alert('Notice', t(
        'ኢሜይልና የይለፍ ቃል ያስገቡ',
        'Enter email and password'
      ));
      return;
    }

    if (password.length < 6) {
      Alert.alert('Notice', 'Password must have at least 6 characters.');
      return;
    }

    try {
      if (mode === 'register') {
        if (!name.trim()) {
          Alert.alert('Notice', t('ስም ያስገቡ', 'Enter your name'));
          return;
        }

        const result = await createUserWithEmailAndPassword(
          auth, cleanEmail, password
        );

        await set(ref(db, 'users/' + result.user.uid), {
          name: name.trim(),
          email: cleanEmail,
          role: cleanEmail === ADMIN_EMAIL.toLowerCase()
            ? 'admin' : 'member',
          joinedAt: Date.now()
        });

      } else {
        await signInWithEmailAndPassword(
          auth, cleanEmail, password
        );
      }
    } catch (error) {
      Alert.alert('Error', error.message);
    }
  };

  // SEND TEXT MESSAGE
  const sendMessage = async () => {
    const text = message.trim();

    if (!text || !user || sending) return;

    setSending(true);

    try {
      await push(ref(db, 'messages'), {
        text,
        uid: user.uid,
        name: profile?.name || user.email || 'Member',
        createdAt: Date.now()
      });

      setMessage('');
    } catch (error) {
      Alert.alert('Message Error', error.message);
    } finally {
      setSending(false);
    }
  };

  // UPLOAD PHOTO / VIDEO / AUDIO / FILE
  const uploadMedia = async (asset, type) => {
    if (!user || sending || !asset?.uri) return;

    setSending(true);

    try {
      const response = await fetch(asset.uri);
      const blob = await response.blob();

      const fileName =
        asset.name ||
        asset.fileName ||
        `${type}_${Date.now()}`;

      const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');

      const path =
        `chat_media/${user.uid}/${Date.now()}_${safeName}`;

      const fileRef = storageRef(storage, path);

      await uploadBytes(fileRef, blob, {
        contentType: asset.mimeType || asset.type || 'application/octet-stream'
      });

      const downloadURL = await getDownloadURL(fileRef);

      await push(ref(db, 'messages'), {
        text: fileName,
        uid: user.uid,
        name: profile?.name || user.email || 'Member',
        createdAt: Date.now(),
        mediaUrl: downloadURL,
        mediaType: type,
        fileName: fileName
      });

      Alert.alert(
        t('ተሳክቷል', 'Success'),
        t('ፋይሉ ተልኳል', 'File sent successfully')
      );

    } catch (error) {
      Alert.alert('Upload Error', error.message);
    } finally {
      setSending(false);
    }
  };

  // CAMERA
  const openCamera = async () => {
    try {
      const permission =
        await ImagePicker.requestCameraPermissionsAsync();

      if (!permission.granted) {
        Alert.alert(
          'Permission',
          t('የካሜራ ፈቃድ ያስፈልጋል', 'Camera permission is required')
        );
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        quality: 0.8
      });

      if (!result.canceled && result.assets?.length) {
        await uploadMedia(result.assets[0], 'image');
      }

    } catch (error) {
      Alert.alert('Camera Error', error.message);
    }
  };

  // GALLERY PHOTO
  const openGallery = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.8
      });

      if (!result.canceled && result.assets?.length) {
        await uploadMedia(result.assets[0], 'image');
      }

    } catch (error) {
      Alert.alert('Gallery Error', error.message);
    }
  };

  // VIDEO
  const openVideo = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['videos'],
        quality: 0.8
      });

      if (!result.canceled && result.assets?.length) {
        await uploadMedia(result.assets[0], 'video');
      }

    } catch (error) {
      Alert.alert('Video Error', error.message);
    }
  };

  // MUSIC AND OTHER FILES
  const openFiles = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: '*/*',
        copyToCacheDirectory: true,
        multiple: false
      });

      if (!result.canceled && result.assets?.length) {
        const asset = result.assets[0];

        const type = asset.mimeType?.startsWith('audio/')
          ? 'audio' : 'file';

        await uploadMedia(asset, type);
      }

    } catch (error) {
      Alert.alert('File Error', error.message);
    }
  };

  // ATTACHMENT MENU
  const showAttachments = () => {
    Alert.alert(
      t('ፋይል ይምረጡ', 'Choose attachment'),
      t('ምን መላክ ይፈልጋሉ?', 'What would you like to send?'),
      [
        {
          text: t('📷 ካሜራ', '📷 Camera'),
          onPress: openCamera
        },
        {
          text: t('🖼️ ፎቶ', '🖼️ Photo'),
          onPress: openGallery
        },
        {
          text: t('🎥 ቪዲዮ', '🎥 Video'),
          onPress: openVideo
        },
        {
          text: t('🎵 ሙዚቃ / ፋይል', '🎵 Music / File'),
          onPress: openFiles
        },
        {
          text: t('ዝጋ', 'Cancel'),
          style: 'cancel'
        }
      ]
    );
  };

  // LOGOUT
  const logout = async () => {
    try {
      await signOut(auth);
      setScreen('chat');
    } catch (error) {
      Alert.alert('Error', error.message);
    }
  };

  // LOADING
  if (loading) {
    return (
      <SafeAreaView style={styles.center}>
        <ActivityIndicator size="large" color="#075a9e" />
        <Text>Loading...</Text>
      </SafeAreaView>
    );
  }

  // LOGIN
  if (!user) {
    return (
      <SafeAreaView style={styles.safe}>
        <StatusBar backgroundColor="#075a9e" barStyle="light-content" />

        <View style={styles.loginPage}>
          <Text style={styles.logo}>TW</Text>
          <Text style={styles.brand}>Takele Wagaw</Text>
          <Text style={styles.subtitle}>ONLINE GROUP CHAT</Text>

          <View style={styles.card}>
            <Text style={styles.title}>
              {mode === 'login'
                ? t('ወደ መለያዎ ይግቡ', 'Login')
                : t('አዲስ መለያ ይፍጠሩ', 'Create Account')}
            </Text>

            {mode === 'register' && (
              <TextInput
                style={styles.input}
                placeholder={t('ሙሉ ስም', 'Full Name')}
                value={name}
                onChangeText={setName}
              />
            )}

            <TextInput
              style={styles.input}
              placeholder="Email"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
            />

            <TextInput
              style={styles.input}
              placeholder={t('የይለፍ ቃል', 'Password')}
              value={password}
              onChangeText={setPassword}
              secureTextEntry
            />

            <TouchableOpacity
              style={styles.primary}
              onPress={authenticate}
            >
              <Text style={styles.primaryText}>
                {mode === 'login'
                  ? t('ግባ', 'Login')
                  : t('ተመዝገብ', 'Register')}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setMode(
                mode === 'login' ? 'register' : 'login'
              )}
            >
              <Text style={styles.link}>
                {mode === 'login'
                  ? t('አዲስ አባል? ይመዝገቡ', 'New member? Register')
                  : t('መለያ አለዎት? ይግቡ', 'Already registered? Login')}
              </Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            onPress={() => setLanguage(isAm ? 'en' : 'am')}
          >
            <Text style={styles.language}>
              {isAm ? 'English' : 'አማርኛ'}
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // MAIN APP
  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar backgroundColor="#075a9e" barStyle="light-content" />

      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Takele Wagaw</Text>
          <Text style={styles.headerSub}>● Online Group Chat</Text>
        </View>

        <TouchableOpacity onPress={logout}>
          <Text style={styles.logout}>Logout</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.nav}>
        <TouchableOpacity onPress={() => setScreen('chat')}>
          <Text style={styles.navText}>{t('ቻት', 'Chat')}</Text>
        </TouchableOpacity>

        {isAdmin && (
          <TouchableOpacity onPress={() => setScreen('admin')}>
            <Text style={styles.navText}>{t('ዳሽቦርድ', 'Dashboard')}</Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity onPress={() => setScreen('profile')}>
          <Text style={styles.navText}>{t('መገለጫ', 'Profile')}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => setLanguage(isAm ? 'en' : 'am')}
        >
          <Text style={styles.navText}>{isAm ? 'EN' : 'አማ'}</Text>
        </TouchableOpacity>
      </View>

      {/* CHAT */}
      {screen === 'chat' && (
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          keyboardVerticalOffset={0}
        >
          <FlatList
            style={styles.flex}
            data={messages}
            keyExtractor={item => item.id}
            contentContainerStyle={styles.messages}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => {
              const mine = item.uid === user.uid;

              return (
                <View style={[
                  styles.bubble,
                  mine ? styles.mine : styles.other
                ]}>
                  <Text style={styles.sender}>
                    {mine ? t('እኔ', 'You') : item.name || 'Member'}
                  </Text>

                  {!!item.mediaUrl && item.mediaType === 'image' && (
                    <TouchableOpacity
                      onPress={() => Linking.openURL(item.mediaUrl)}
                    >
                      <Image
                        source={{ uri: item.mediaUrl }}
                        style={styles.mediaImage}
                        resizeMode="cover"
                      />
                    </TouchableOpacity>
                  )}

                  {!!item.mediaUrl && item.mediaType === 'video' && (
                    <TouchableOpacity
                      style={styles.mediaButton}
                      onPress={() => Linking.openURL(item.mediaUrl)}
                    >
                      <Text style={styles.mediaButtonText}>
                        ▶️ Play Video
                      </Text>
                    </TouchableOpacity>
                  )}

                  {!!item.mediaUrl &&
                    (item.mediaType === 'audio' || item.mediaType === 'file') && (
                    <TouchableOpacity
                      style={styles.mediaButton}
                      onPress={() => Linking.openURL(item.mediaUrl)}
                    >
                      <Text style={styles.mediaButtonText}>
                        {item.mediaType === 'audio' ? '🎵' : '📎'}{' '}
                        {item.fileName || item.text}
                      </Text>
                      <Text style={styles.openText}>Open file</Text>
                    </TouchableOpacity>
                  )}

                  {!item.mediaUrl && (
                    <Text style={styles.messageText}>
                      {item.text}
                    </Text>
                  )}

                  <Text style={styles.time}>
                    {item.createdAt
                      ? new Date(item.createdAt).toLocaleTimeString()
                      : ''}
                  </Text>
                </View>
              );
            }}
            ListEmptyComponent={
              <Text style={styles.empty}>
                {t('ገና መልዕክት የለም', 'No messages yet')}
              </Text>
            }
          />

          {/* WHATSAPP STYLE COMPOSER */}
          <View style={styles.composer}>

            <TouchableOpacity
              style={styles.attachButton}
              onPress={showAttachments}
              disabled={sending}
            >
              <Text style={styles.attachText}>＋</Text>
            </TouchableOpacity>

            <TextInput
              style={styles.messageInput}
              placeholder={t(
                'መልዕክብዎን ይጻፉ...',
                'Write a message...'
              )}
              placeholderTextColor="#777"
              value={message}
              onChangeText={setMessage}
              multiline
              maxLength={2000}
              textAlignVertical="center"
              underlineColorAndroid="transparent"
            />

            <TouchableOpacity
              style={[
                styles.sendButton,
                (!message.trim() || sending) && styles.sendDisabled
              ]}
              onPress={sendMessage}
              disabled={!message.trim() || sending}
            >
              {sending ? (
                <ActivityIndicator color="white" size="small" />
              ) : (
                <Text style={styles.sendText}>➤</Text>
              )}
            </TouchableOpacity>

          </View>
        </KeyboardAvoidingView>
      )}

      {/* ADMIN */}
      {screen === 'admin' && isAdmin && (
        <View style={styles.page}>
          <Text style={styles.sectionTitle}>
            {t('የአስተዳዳሪ ዳሽቦርድ', 'Admin Dashboard')}
          </Text>

          <Text style={styles.count}>
            {t('ጠቅላላ አባላት', 'Total Members')}: {members.length}
          </Text>

          <FlatList
            data={members}
            keyExtractor={item => item.uid}
            renderItem={({ item }) => (
              <View style={styles.memberRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.memberName}>
                    {item.name || 'Member'}
                  </Text>
                  <Text style={styles.memberEmail}>
                    {item.email}
                  </Text>
                </View>

                <Text style={styles.role}>
                  {item.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase()
                    ? 'ADMIN' : 'MEMBER'}
                </Text>
              </View>
            )}
          />
        </View>
      )}

      {/* PROFILE */}
      {screen === 'profile' && (
        <View style={styles.page}>
          <Text style={styles.profileAvatar}>👤</Text>

          <Text style={styles.sectionTitle}>
            {t('የእኔ መገለጫ', 'My Profile')}
          </Text>

          <Text style={styles.profileText}>
            {profile?.name || user.email}
          </Text>

          <Text style={styles.profileText}>{user.email}</Text>

          <Text style={styles.role}>
            {isAdmin ? 'ADMINISTRATOR' : 'MEMBER'}
          </Text>

          <TouchableOpacity
            style={styles.primary}
            onPress={logout}
          >
            <Text style={styles.primaryText}>
              {t('ውጣ', 'Logout')}
            </Text>
          </TouchableOpacity>
        </View>
      )}
    </SafeAreaView>
  );
}

// STYLES
const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#f0f3fa'
  },

  flex: {
    flex: 1
  },

  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center'
  },

  loginPage: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20
  },

  logo: {
    fontSize: 38,
    fontWeight: 'bold',
    color: '#075a9e'
  },

  brand: {
    fontSize: 25,
    fontWeight: 'bold',
    color: '#075a9e'
  },

  subtitle: {
    fontSize: 12,
    color: '#777',
    marginBottom: 25
  },

  card: {
    width: '100%',
    backgroundColor: 'white',
    padding: 20,
    borderRadius: 18,
    elevation: 3
  },

  title: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#075a9e',
    textAlign: 'center',
    marginBottom: 20
  },

  input: {
    backgroundColor: '#f1f4f8',
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 45,
    fontSize: 14,
    marginBottom: 12,
    color: '#222'
  },

  primary: {
    backgroundColor: '#075a9e',
    padding: 13,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 8
  },

  primaryText: {
    color: 'white',
    fontSize: 15,
    fontWeight: 'bold'
  },

  link: {
    color: '#075a9e',
    textAlign: 'center',
    marginTop: 18,
    fontSize: 13
  },

  language: {
    color: '#075a9e',
    marginTop: 20,
    fontWeight: 'bold'
  },

  header: {
    backgroundColor: '#075a9e',
    paddingHorizontal: 18,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center'
  },

  headerTitle: {
    color: 'white',
    fontSize: 19,
    fontWeight: 'bold'
  },

  headerSub: {
    color: '#dceeff',
    fontSize: 13,
    marginTop: 5
  },

  logout: {
    color: 'white',
    fontSize: 14,
    fontWeight: 'bold'
  },

  nav: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: 11,
    backgroundColor: 'white',
    borderBottomWidth: 1,
    borderColor: '#e3e7ee'
  },

  navText: {
    color: '#075a9e',
    fontSize: 13,
    fontWeight: 'bold'
  },

  messages: {
    padding: 14,
    paddingBottom: 15
  },

  bubble: {
    maxWidth: '85%',
    minWidth: 130,
    padding: 13,
    borderRadius: 18,
    marginVertical: 7
  },

  mine: {
    alignSelf: 'flex-end',
    backgroundColor: '#dcecff'
  },

  other: {
    alignSelf: 'flex-start',
    backgroundColor: 'white'
  },

  sender: {
    color: '#075a9e',
    fontWeight: 'bold',
    fontSize: 14,
    marginBottom: 7
  },

  messageText: {
    fontSize: 15,
    color: '#222'
  },

  time: {
    fontSize: 11,
    color: '#888',
    textAlign: 'right',
    marginTop: 8
  },

  empty: {
    textAlign: 'center',
    color: '#888',
    marginTop: 30
  },

  // COMPOSER
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    paddingHorizontal: 7,
    paddingVertical: 8,
    paddingBottom: Platform.OS === 'android' ? 12 : 8,
    borderTopWidth: 1,
    borderColor: '#e5e5e5',
    minHeight: 62,
    elevation: 4
  },

  attachButton: {
    width: 38,
    height: 42,
    justifyContent: 'center',
    alignItems: 'center'
  },

  attachText: {
    color: '#075a9e',
    fontSize: 30,
    fontWeight: '400'
  },

  messageInput: {
    flex: 1,
    minHeight: 42,
    maxHeight: 90,
    fontSize: 15,
    paddingHorizontal: 14,
    paddingVertical: 9,
    color: '#222',
    backgroundColor: '#f1f3f6',
    borderRadius: 23,
    borderWidth: 1,
    borderColor: '#e0e3e8'
  },

  sendButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#075a9e',
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 7
  },

  sendDisabled: {
    backgroundColor: '#9eb8ce'
  },

  sendText: {
    color: 'white',
    fontSize: 21,
    fontWeight: 'bold'
  },

  mediaImage: {
    width: 210,
    height: 190,
    borderRadius: 12,
    marginTop: 5
  },

  mediaButton: {
    backgroundColor: '#edf3fa',
    padding: 12,
    borderRadius: 10,
    marginTop: 5
  },

  mediaButtonText: {
    color: '#075a9e',
    fontSize: 14,
    fontWeight: 'bold'
  },

  openText: {
    color: '#555',
    fontSize: 11,
    marginTop: 5
  },

  page: {
    flex: 1,
    padding: 18
  },

  sectionTitle: {
    fontSize: 20,
    color: '#075a9e',
    fontWeight: 'bold',
    marginBottom: 15
  },

  count: {
    fontSize: 16,
    color: '#333',
    marginBottom: 15
  },

  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'white',
    padding: 13,
    borderRadius: 10,
    marginBottom: 9
  },

  memberName: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#075a9e'
  },

  memberEmail: {
    fontSize: 12,
    color: '#777',
    marginTop: 4
  },

  role: {
    fontSize: 11,
    color: '#075a9e',
    fontWeight: 'bold',
    marginTop: 8
  },

  profileAvatar: {
    fontSize: 55,
    marginBottom: 15
  },

  profileText: {
    fontSize: 15,
    color: '#333',
    marginVertical: 8
  }
});
