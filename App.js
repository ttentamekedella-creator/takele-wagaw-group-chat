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

  // Authentication
  useEffect(() => {
    return onAuthStateChanged(auth, currentUser => {
      setUser(currentUser);

      if (!currentUser) {
        setProfile(null);
        setLoading(false);
      }
    });
  }, []);

  // User profile
  useEffect(() => {
    if (!user) return;

    return onValue(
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
  }, [user]);

  // Messages
  useEffect(() => {
    if (!user) {
      setMessages([]);
      return;
    }

    return onValue(
      ref(db, 'messages'),
      snapshot => {
        const data = snapshot.val() || {};

        const list = Object.entries(data).map(([id, item]) => ({
          id,
          ...item
        }));

        list.sort(
          (a, b) => (a.createdAt || 0) - (b.createdAt || 0)
        );

        setMessages(list.slice(-200));
      },
      error => Alert.alert('Chat Error', error.message)
    );
  }, [user]);

  // Admin members
  useEffect(() => {
    if (!user || !isAdmin) {
      setMembers([]);
      return;
    }

    return onValue(ref(db, 'users'), snapshot => {
      const data = snapshot.val() || {};

      setMembers(
        Object.entries(data).map(([uid, item]) => ({
          uid,
          ...item
        }))
      );
    });
  }, [user, isAdmin]);

  // Login and Register
  const authenticate = async () => {
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail || !password) {
      Alert.alert(
        'Notice',
        t('ኢሜይልና የይለፍ ቃል ያስገቡ',
          'Enter email and password')
      );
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
          auth,
          cleanEmail,
          password
        );

        await set(ref(db, 'users/' + result.user.uid), {
          name: name.trim(),
          email: cleanEmail,
          role: cleanEmail === ADMIN_EMAIL.toLowerCase()
            ? 'admin'
            : 'member',
          joinedAt: Date.now()
        });

      } else {
        await signInWithEmailAndPassword(
          auth,
          cleanEmail,
          password
        );
      }

    } catch (error) {
      Alert.alert('Error', error.message);
    }
  };

  // Send text message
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

  // Upload photo, video and files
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

      const safeName = fileName.replace(
        /[^a-zA-Z0-9._-]/g,
        '_'
      );

      const path =
        `chat_media/${user.uid}/${Date.now()}_${safeName}`;

      const fileRef = storageRef(storage, path);

      await uploadBytes(fileRef, blob, {
        contentType:
          asset.mimeType ||
          asset.type ||
          'application/octet-stream'
      });

      const downloadURL = await getDownloadURL(fileRef);

      await push(ref(db, 'messages'), {
        text: fileName,
        uid: user.uid,
        name: profile?.name || user.email || 'Member',
        createdAt: Date.now(),
        mediaUrl: downloadURL,
        mediaType: type,
        fileName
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

  // Camera
  const openCamera = async () => {
    try {
      const permission =
        await ImagePicker.requestCameraPermissionsAsync();

      if (!permission.granted) {
        Alert.alert(
          'Permission',
          t('የካሜራ ፈቃድ ያስፈልጋል',
            'Camera permission is required')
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

  // Gallery
  const openGallery = async () => {
    try {
      const result =
        await ImagePicker.launchImageLibraryAsync({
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

  // Video
  const openVideo = async () => {
    try {
      const result =
        await ImagePicker.launchImageLibraryAsync({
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

  // Documents and music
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
          ? 'audio'
          : 'file';

        await uploadMedia(asset, type);
      }

    } catch (error) {
      Alert.alert('File Error', error.message);
    }
  };

  // Attachment menu
  const showAttachments = () => {
    Alert.alert(
      t('ፋይል ይምረጡ', 'Choose attachment'),
      t('ምን መላክ ይፈልጋሉ?', 'What would you like to send?'),
      [
        {
          text: '📷 Camera',
          onPress: openCamera
        },
        {
          text: '🖼️ Photo',
          onPress: openGallery
        },
        {
          text: '🎥 Video',
          onPress: openVideo
        },
        {
          text: '🎵 Music / File',
          onPress: openFiles
        },
        {
          text: t('ዝጋ', 'Cancel'),
          style: 'cancel'
        }
      ]
    );
  };

  // Logout
  const logout = async () => {
    try {
      await signOut(auth);
      setScreen('chat');
    } catch (error) {
      Alert.alert('Error', error.message);
    }
  };

  // Loading
  if (loading) {
    return (
      <SafeAreaView style={styles.center}>
        <ActivityIndicator size="large" color="#075a9e" />
        <Text>Loading...</Text>
      </SafeAreaView>
    );
  }

  // Login screen
  if (!user) {
    return (
      <SafeAreaView style={styles.safe}>
        <StatusBar
          backgroundColor="#075a9e"
          barStyle="light-content"
        />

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
              onPress={() =>
                setMode(mode === 'login' ? 'register' : 'login')
              }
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

  // Main application
  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar
        backgroundColor="#075a9e"
        barStyle="light-content"
      />

      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Takele Wagaw</Text>
          <Text style={styles.headerSub}>
            ● Online Group Chat
          </Text>
        </View>

        <TouchableOpacity onPress={logout}>
          <Text style={styles.logout}>Logout</Text>
        </TouchableOpacity>
      </View>

      {/* Navigation */}
      <View style={styles.nav}>
        <TouchableOpacity onPress={() => setScreen('chat')}>
          <Text style={styles.navText}>
            {t('ቻት', 'Chat')}
          </Text>
        </TouchableOpacity>

        {isAdmin && (
          <TouchableOpacity onPress={() => setScreen('admin')}>
            <Text style={styles.navText}>
              {t('ዳሽቦርድ', 'Dashboard')}
            </Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity onPress={() => setScreen('profile')}>
          <Text style={styles.navText}>
            {t('መገለጫ', 'Profile')}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => setLanguage(isAm ? 'en' : 'am')}
        >
          <Text style={styles.navText}>
            {isAm ? 'EN' : 'አማ'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Chat */}
      {screen === 'chat' && (
        <KeyboardAvoidingView
          style={styles.chatContainer}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          keyboardVerticalOffset={0}
        >
          <FlatList
            style={styles.flex}
            data={messages}
            keyExtractor={item => item.id}
            contentContainerStyle={styles.messages}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"

            renderItem={({ item }) => {
              const mine = item.uid === user.uid;

              return (
                <View
                  style={[
                    styles.bubble,
                    mine ? styles.mine : styles.other
                  ]}
                >
                  <Text style={styles.sender}>
                    {mine
                      ? t('እኔ', 'You')
                      : item.name || 'Member'}
                  </Text>

                  {!!item.mediaUrl &&
                    item.mediaType === 'image' && (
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

                  {!!item.mediaUrl &&
                    item.mediaType === 'video' && (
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
                    (item.mediaType === 'audio' ||
                     item.mediaType === 'file') && (
                    <TouchableOpacity
                      style={styles.mediaButton}
                      onPress={() => Linking.openURL(item.mediaUrl)}
                    >
                      <Text style={styles.mediaButtonText}>
                        {item.mediaType === 'audio' ? '🎵' : '📎'}
                        {' '}{item.fileName || item.text}
                      </Text>

                      <Text style={styles.openText}>
                        Open file
                      </Text>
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

          {/* Bottom message composer */}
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
                (!message.trim() || sending) &&
                styles.sendDisabled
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

      {/* Admin Dashboard */}
      {screen === 'admin' && isAdmin && (
        <View style={styles.page}>
          <Text style={styles.sectionTitle}>
            {t('የአስተዳዳሪ ዳሽቦርድ', 'Admin Dashboard')}
          </Text>

          <Text style={styles.count}>
            {t('ጠቅላላ አባላት', 'Total Members')}:
            {' '}{members.length}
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
                  {item.email?.toLowerCase() ===
                    ADMIN_EMAIL.toLowerCase()
                    ? 'ADMIN'
                    : 'MEMBER'}
                </Text>
              </View>
            )}
          />
        </View>
      )}

      {/* Profile */}
      {screen === 'profile' && (
        <View style={styles.page}>
          <Text style={styles.profileAvatar}>👤</Text>

          <Text style={styles.sectionTitle}>
            {t('የእኔ መገለጫ', 'My Profile')}
          </Text>

          <Text style={styles.profileText}>
            {profile?.name || user.email}
          </Text>

          <Text style={styles.profileText}>
            {user.email}
          </Text>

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

// Styles
const styles = StyleSheet.create({

  safe: {
    flex: 1,
    backgroundColor: '#f0f3fa',
    paddingBottom: Platform.OS === 'android' ? 5 : 0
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
    padding: 16
  },

  logo: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#075a9e'
  },

  brand: {
    fontSize: 23,
    fontWeight: 'bold',
    color: '#075a9e'
  },

  subtitle: {
    fontSize: 11,
    color: '#777',
    marginBottom: 20
  },

  card: {
    width: '100%',
    backgroundColor: 'white',
    padding: 17,
    borderRadius: 16,
    elevation: 3
  },

  title: {
    fontSize: 19,
    fontWeight: 'bold',
    color: '#075a9e',
    textAlign: 'center',
    marginBottom: 16
  },

  input: {
    backgroundColor: '#f1f4f8',
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 43,
    fontSize: 14,
    marginBottom: 10,
    color: '#222'
  },

  primary: {
    backgroundColor: '#075a9e',
    padding: 12,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 8
  },

  primaryText: {
    color: 'white',
    fontSize: 14,
    fontWeight: 'bold'
  },

  link: {
    color: '#075a9e',
    textAlign: 'center',
    marginTop: 16,
    fontSize: 13
  },

  language: {
    color: '#075a9e',
    marginTop: 16,
    fontWeight: 'bold'
  },

  header: {
    backgroundColor: '#075a9e',
    paddingHorizontal: 14,
    paddingVertical: 9,
    flexDirection: 'row',
    alignItems: 'center'
  },

  headerTitle: {
    color: 'white',
    fontSize: 18,
    fontWeight: 'bold'
  },

  headerSub: {
    color: '#dceeff',
    fontSize: 11,
    marginTop: 3
  },

  logout: {
    color: 'white',
    fontSize: 13,
    fontWeight: 'bold'
  },

  nav: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingVertical: 9,
    backgroundColor: 'white',
    borderBottomWidth: 1,
    borderColor: '#e3e7ee'
  },

  navText: {
    color: '#075a9e',
    fontSize: 12,
    fontWeight: 'bold'
  },

  chatContainer: {
    flex: 1,
    minHeight: 0
  },

  messages: {
    padding: 10,
    paddingBottom: 12,
    flexGrow: 1
  },

  bubble: {
    maxWidth: '85%',
    minWidth: 120,
    padding: 11,
    borderRadius: 16,
    marginVertical: 5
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
    fontSize: 13,
    marginBottom: 5
  },

  messageText: {
    fontSize: 14,
    color: '#222'
  },

  time: {
    fontSize: 10,
    color: '#888',
    textAlign: 'right',
    marginTop: 6
  },

  empty: {
    textAlign: 'center',
    color: '#888',
    marginTop: 30
  },

  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    paddingHorizontal: 6,
    paddingVertical: 5,
    borderTopWidth: 1,
    borderColor: '#e5e5e5',
    minHeight: 54,
    flexShrink: 0,
    elevation: 5
  },

  attachButton: {
    width: 37,
    height: 42,
    justifyContent: 'center',
    alignItems: 'center'
  },

  attachText: {
    color: '#075a9e',
    fontSize: 28,
    fontWeight: '400'
  },

  messageInput: {
    flex: 1,
    minHeight: 40,
    maxHeight: 75,
    fontSize: 14,
    paddingHorizontal: 12,
    paddingVertical: 7,
    color: '#222',
    backgroundColor: '#f1f3f6',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#e0e3e8'
  },

  sendButton: {
    width: 39,
    height: 39,
    borderRadius: 20,
    backgroundColor: '#075a9e',
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 6
  },

  sendDisabled: {
    backgroundColor: '#9eb8ce'
  },

  sendText: {
    color: 'white',
    fontSize: 20,
    fontWeight: 'bold'
  },

  mediaImage: {
    width: 200,
    height: 170,
    borderRadius: 10,
    marginTop: 5
  },

  mediaButton: {
    backgroundColor: '#edf3fa',
    padding: 11,
    borderRadius: 10,
    marginTop: 5
  },

  mediaButtonText: {
    color: '#075a9e',
    fontSize: 13,
    fontWeight: 'bold'
  },

  openText: {
    color: '#555',
    fontSize: 11,
    marginTop: 5
  },

  page: {
    flex: 1,
    padding: 15
  },

  sectionTitle: {
    fontSize: 19,
    color: '#075a9e',
    fontWeight: 'bold',
    marginBottom: 13
  },

  count: {
    fontSize: 15,
    color: '#333',
    marginBottom: 13
  },

  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'white',
    padding: 12,
    borderRadius: 10,
    marginBottom: 8
  },

  memberName: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#075a9e'
  },

  memberEmail: {
    fontSize: 11,
    color: '#777',
    marginTop: 3
  },

  role: {
    fontSize: 11,
    color: '#075a9e',
    fontWeight: 'bold',
    marginTop: 7
  },

  profileAvatar: {
    fontSize: 48,
    marginBottom: 12
  },

  profileText: {
    fontSize: 14,
    color: '#333',
    marginVertical: 7
  }

});
