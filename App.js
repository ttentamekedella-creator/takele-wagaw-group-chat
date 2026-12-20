import React, { useEffect, useState, useRef } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, FlatList,
  StyleSheet, Alert, SafeAreaView, StatusBar,
  KeyboardAvoidingView, Platform, ActivityIndicator,
  Image, Linking, ScrollView, Keyboard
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

  const listRef = useRef(null);

  const isAdmin =
    user?.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase();

  const t = (am, en) => language === 'am' ? am : en;

  useEffect(() => {
    return onAuthStateChanged(auth, currentUser => {
      setUser(currentUser);

      if (!currentUser) {
        setProfile(null);
        setLoading(false);
      }
    });
  }, []);

  useEffect(() => {
    if (!user) return;

    setLoading(true);

    return onValue(
      ref(db, 'users/' + user.uid),
      snapshot => {
        setProfile(snapshot.val());
        setLoading(false);
      },
      error => {
        Alert.alert('Profile error', error.message);
        setLoading(false);
      }
    );
  }, [user]);

  useEffect(() => {
    if (!user) {
      setMessages([]);
      return;
    }

    return onValue(
      ref(db, 'messages'),
      snapshot => {
        const data = snapshot.val() || {};

        const list = Object.keys(data).map(key => ({
          id: key,
          ...data[key]
        }));

        list.sort(
          (a, b) => (a.createdAt || 0) - (b.createdAt || 0)
        );

        setMessages(list.slice(-200));
      },
      error => Alert.alert('Chat error', error.message)
    );
  }, [user]);

  useEffect(() => {
    if (!user || !isAdmin) return;

    return onValue(ref(db, 'users'), snapshot => {
      const data = snapshot.val() || {};

      setMembers(
        Object.keys(data).map(key => ({
          uid: key,
          ...data[key]
        }))
      );
    });
  }, [user, isAdmin]);

  const register = async () => {
    if (!name.trim() || !email.trim() || password.length < 6) {
      Alert.alert(
        'Notice',
        'Enter name, email and password of at least 6 characters.'
      );
      return;
    }

    try {
      const result = await createUserWithEmailAndPassword(
        auth,
        email.trim(),
        password
      );

      await set(ref(db, 'users/' + result.user.uid), {
        name: name.trim(),
        email: email.trim().toLowerCase(),
        role: email.trim().toLowerCase() === ADMIN_EMAIL
          ? 'admin'
          : 'member',
        joinedAt: Date.now()
      });

      setName('');
      setEmail('');
      setPassword('');

    } catch (error) {
      Alert.alert('Registration error', error.message);
    }
  };

  const login = async () => {
    if (!email.trim() || !password) {
      Alert.alert('Notice', 'Enter email and password.');
      return;
    }

    try {
      await signInWithEmailAndPassword(
        auth,
        email.trim(),
        password
      );
    } catch (error) {
      Alert.alert('Login error', error.message);
    }
  };

  const logout = async () => {
    Keyboard.dismiss();

    try {
      await signOut(auth);
      setScreen('chat');
    } catch (error) {
      Alert.alert('Error', error.message);
    }
  };

  const sendMessage = async () => {
    const text = message.trim();

    if (!text || !user || sending) return;

    setSending(true);

    try {
      const newMessage = push(ref(db, 'messages'));

      await set(newMessage, {
        text,
        uid: user.uid,
        name: profile?.name || user.email,
        createdAt: Date.now(),
        type: 'text'
      });

      setMessage('');

    } catch (error) {
      Alert.alert('Send error', error.message);
    } finally {
      setSending(false);
    }
  };

  const uploadMedia = async (asset, type) => {
    if (!user || !asset?.uri || sending) return;

    setSending(true);

    try {
      const response = await fetch(asset.uri);
      const blob = await response.blob();

      const safeName = (
        asset.fileName || asset.name || 'upload'
      ).replace(/[^a-zA-Z0-9._-]/g, '_');

      const path =
        'chat_media/' + user.uid + '/' +
        Date.now() + '_' + safeName;

      const fileRef = storageRef(storage, path);

      await uploadBytes(fileRef, blob, {
        contentType:
          asset.mimeType || asset.type ||
          'application/octet-stream'
      });

      const url = await getDownloadURL(fileRef);

      const newMessage = push(ref(db, 'messages'));

      await set(newMessage, {
        uid: user.uid,
        name: profile?.name || user.email,
        createdAt: Date.now(),
        mediaUrl: url,
        mediaType: type,
        fileName: safeName,
        text: '',
        type: 'media'
      });

    } catch (error) {
      Alert.alert('Upload error', error.message);
    } finally {
      setSending(false);
    }
  };

  const openCamera = async () => {
    try {
      const permission =
        await ImagePicker.requestCameraPermissionsAsync();

      if (!permission.granted) {
        Alert.alert(
          'Permission required',
          'Allow camera access in phone settings.'
        );
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        quality: 0.8
      });

      if (!result.canceled) {
        await uploadMedia(result.assets[0], 'image');
      }

    } catch (error) {
      Alert.alert('Camera error', error.message);
    }
  };

  const openGallery = async () => {
    try {
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        Alert.alert(
          'Permission required',
          'Allow gallery access.'
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.8
      });

      if (!result.canceled) {
        await uploadMedia(result.assets[0], 'image');
      }

    } catch (error) {
      Alert.alert('Gallery error', error.message);
    }
  };

  const openVideo = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['videos'],
        quality: 0.8
      });

      if (!result.canceled) {
        await uploadMedia(result.assets[0], 'video');
      }

    } catch (error) {
      Alert.alert('Video error', error.message);
    }
  };

  const openFile = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: '*/*',
        copyToCacheDirectory: true,
        multiple: false
      });

      if (!result.canceled && result.assets?.length) {
        const file = result.assets[0];

        const type = file.mimeType?.startsWith('audio/')
          ? 'audio'
          : 'file';

        await uploadMedia(file, type);
      }

    } catch (error) {
      Alert.alert('File error', error.message);
    }
  };

  const attachmentMenu = () => Alert.alert(
    'Choose attachment',
    'Select what you want to send',
    [
      { text: 'Camera', onPress: openCamera },
      { text: 'Photo', onPress: openGallery },
      { text: 'Video', onPress: openVideo },
      { text: 'Music / File', onPress: openFile },
      { text: 'Cancel', style: 'cancel' }
    ]
  );

  const renderMessage = ({ item }) => {
    const mine = item.uid === user?.uid;

    return (
      <View
        style={[
          styles.messageRow,
          mine ? styles.myRow : styles.otherRow
        ]}
      >
        <View
          style={[
            styles.messageBubble,
            mine ? styles.myBubble : styles.otherBubble
          ]}
        >
          <Text style={styles.senderName}>
            {mine
              ? t('እርስዎ', 'You')
              : item.name || 'Member'}
          </Text>

          {!!item.text && (
            <Text style={styles.messageText}>
              {item.text}
            </Text>
          )}

          {item.mediaType === 'image' && item.mediaUrl && (
            <TouchableOpacity
              onPress={() => Linking.openURL(item.mediaUrl)}
            >
              <Image
                source={{ uri: item.mediaUrl }}
                style={styles.photo}
              />
            </TouchableOpacity>
          )}

          {item.mediaType &&
            item.mediaType !== 'image' &&
            item.mediaUrl && (
              <TouchableOpacity
                style={styles.fileButton}
                onPress={() => Linking.openURL(item.mediaUrl)}
              >
                <Text style={styles.fileButtonText}>
                  {item.mediaType === 'video'
                    ? '▶ Video'
                    : item.mediaType === 'audio'
                    ? '♫ Audio'
                    : '📎 File'}
                </Text>

                <Text style={styles.fileName}>
                  {item.fileName || 'Open file'}
                </Text>
              </TouchableOpacity>
            )}

          <Text style={styles.timeText}>
            {item.createdAt
              ? new Date(item.createdAt).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit'
                })
              : ''}
          </Text>
        </View>
      </View>
    );
  };

  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color="#1769D2" />
      </View>
    );
  }

  if (!user) {
    return (
      <SafeAreaView style={styles.authContainer}>
        <StatusBar
          backgroundColor="#1769D2"
          barStyle="light-content"
        />

        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.authContent}
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.authScroll}
          >
            <View style={styles.authHeader}>
              <Text style={styles.logo}>TW</Text>
              <Text style={styles.appTitle}>Takele Wagaw</Text>
              <Text style={styles.appSubtitle}>GROUP CHAT</Text>
            </View>

            <View style={styles.authBox}>
              <Text style={styles.authTitle}>
                {mode === 'login'
                  ? t('ወደ አካውንትዎ ይግቡ', 'Login')
                  : t('አዲስ አካውንት ይፍጠሩ', 'Create account')}
              </Text>

              {mode === 'register' && (
                <TextInput
                  style={styles.input}
                  placeholder={t('ሙሉ ስም', 'Full name')}
                  value={name}
                  onChangeText={setName}
                />
              )}

              <TextInput
                style={styles.input}
                placeholder="Email"
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                keyboardType="email-address"
              />

              <TextInput
                style={styles.input}
                placeholder={t('የይለፍ ቃል', 'Password')}
                value={password}
                onChangeText={setPassword}
                secureTextEntry
              />

              <TouchableOpacity
                style={styles.primaryButton}
                onPress={mode === 'login' ? login : register}
              >
                <Text style={styles.primaryButtonText}>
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
                <Text style={styles.switchText}>
                  {mode === 'login'
                    ? t(
                        'አካውንት የለዎትም? ይመዝገቡ',
                        "Don't have an account? Register"
                      )
                    : t(
                        'አካውንት አለዎት? ይግቡ',
                        'Already have an account? Login'
                      )}
                </Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar
        backgroundColor="#1769D2"
        barStyle="light-content"
      />

      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>Takele Wagaw</Text>
          <Text style={styles.headerSubtitle}>GROUP CHAT</Text>
        </View>

        <TouchableOpacity
          onPress={logout}
          style={styles.logoutButton}
        >
          <Text style={styles.logoutText}>
            {t('ውጣ', 'Logout')}
          </Text>
        </TouchableOpacity>
      </View>

      <View style={styles.navigation}>
        <TouchableOpacity
          style={[
            styles.navButton,
            screen === 'chat' && styles.navActive
          ]}
          onPress={() => setScreen('chat')}
        >
          <Text style={styles.navText}>
            {t('ቻት', 'Chat')}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.navButton,
            screen === 'profile' && styles.navActive
          ]}
          onPress={() => setScreen('profile')}
        >
          <Text style={styles.navText}>
            {t('ፕሮፋይል', 'Profile')}
          </Text>
        </TouchableOpacity>

        {isAdmin && (
          <TouchableOpacity
            style={[
              styles.navButton,
              screen === 'admin' && styles.navActive
            ]}
            onPress={() => setScreen('admin')}
          >
            <Text style={styles.navText}>
              {t('አድሚን', 'Admin')}
            </Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity
          style={styles.navButton}
          onPress={() =>
            setLanguage(language === 'am' ? 'en' : 'am')
          }
        >
          <Text style={styles.navText}>
            {language === 'am' ? 'EN' : 'አማ'}
          </Text>
        </TouchableOpacity>
      </View>

      {screen === 'chat' && (
        <KeyboardAvoidingView
          style={styles.chatContainer}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          keyboardVerticalOffset={0}
        >
          <FlatList
            ref={listRef}
            style={styles.messageFlatList}
            data={messages}
            renderItem={renderMessage}
            keyExtractor={item => item.id}
            contentContainerStyle={styles.messageList}
            keyboardShouldPersistTaps="always"
            keyboardDismissMode="on-drag"
            onContentSizeChange={() =>
              listRef.current?.scrollToEnd({ animated: true })
            }
            ListEmptyComponent={
              <Text style={styles.emptyText}>
                {t(
                  'ገና መልዕክት የለም። የመጀመሪያውን መልዕክት ይላኩ።',
                  'No messages yet. Send the first message.'
                )}
              </Text>
            }
          />

          <View style={styles.composer}>
            <TouchableOpacity
              style={styles.attachButton}
              onPress={attachmentMenu}
              disabled={sending}
            >
              <Text style={styles.attachText}>＋</Text>
            </TouchableOpacity>

            <TextInput
              style={styles.messageInput}
              placeholder={t(
                'መልዕክት ይጻፉ...',
                'Write a message...'
              )}
              value={message}
              onChangeText={setMessage}
              multiline
              maxLength={2000}
              blurOnSubmit={false}
              textAlignVertical="center"
            />

            <TouchableOpacity
              style={styles.sendButton}
              onPress={sendMessage}
              disabled={sending || !message.trim()}
            >
              {sending ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <Text style={styles.sendText}>➤</Text>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      )}

      {screen === 'profile' && (
        <ScrollView contentContainerStyle={styles.page}>
          <Text style={styles.pageTitle}>
            {t('የእኔ ፕሮፋይል', 'My Profile')}
          </Text>

          <View style={styles.profileCircle}>
            <Text style={styles.profileInitial}>
              {(profile?.name || user.email || 'U')
                .charAt(0)
                .toUpperCase()}
            </Text>
          </View>

          <Text style={styles.profileName}>
            {profile?.name || 'User'}
          </Text>

          <Text style={styles.profileEmail}>
            {user.email}
          </Text>

          <Text style={styles.profileRole}>
            {isAdmin ? 'ADMIN' : 'MEMBER'}
          </Text>
        </ScrollView>
      )}

      {screen === 'admin' && isAdmin && (
        <ScrollView contentContainerStyle={styles.page}>
          <Text style={styles.pageTitle}>
            {t('የአድሚን ዳሽቦርድ', 'Admin Dashboard')}
          </Text>

          <Text style={styles.memberCount}>
            {t('አባላት', 'Members')}: {members.length}
          </Text>

          {members.map(member => (
            <View
              key={member.uid}
              style={styles.memberCard}
            >
              <Text style={styles.memberName}>
                {member.name || 'Member'}
              </Text>

              <Text style={styles.memberEmail}>
                {member.email}
              </Text>

              <Text style={styles.memberRole}>
                {member.role || 'member'}
              </Text>
            </View>
          ))}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F2F5FA'
  },

  loading: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center'
  },

  authContainer: {
    flex: 1,
    backgroundColor: '#F2F5FA'
  },

  authContent: {
    flex: 1
  },

  authScroll: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 16
  },

  authHeader: {
    alignItems: 'center',
    marginBottom: 18
  },

  logo: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: '#1769D2',
    color: '#fff',
    textAlign: 'center',
    textAlignVertical: 'center',
    fontSize: 23,
    fontWeight: 'bold',
    overflow: 'hidden'
  },

  appTitle: {
    fontSize: 21,
    fontWeight: 'bold',
    color: '#1769D2',
    marginTop: 8
  },

  appSubtitle: {
    color: '#64748B',
    letterSpacing: 3,
    fontSize: 11
  },

  authBox: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 16,
    elevation: 3
  },

  authTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#172B4D',
    textAlign: 'center',
    marginBottom: 15
  },

  input: {
    backgroundColor: '#F3F6FA',
    borderWidth: 1,
    borderColor: '#DCE3ED',
    borderRadius: 9,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 10,
    fontSize: 14,
    color: '#172B4D'
  },

  primaryButton: {
    backgroundColor: '#1769D2',
    borderRadius: 9,
    padding: 12,
    alignItems: 'center',
    marginTop: 4
  },

  primaryButtonText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 15
  },

  switchText: {
    textAlign: 'center',
    color: '#1769D2',
    marginTop: 14,
    fontSize: 13
  },

  header: {
    backgroundColor: '#1769D2',
    minHeight: 54,
    paddingHorizontal: 12,
    paddingVertical: 7,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center'
  },

  headerTitle: {
    color: '#fff',
    fontSize: 17,
    fontWeight: 'bold'
  },

  headerSubtitle: {
    color: '#DCEBFF',
    fontSize: 9,
    letterSpacing: 2
  },

  logoutButton: {
    backgroundColor: '#fff',
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 7
  },

  logoutText: {
    color: '#1769D2',
    fontWeight: 'bold',
    fontSize: 12
  },

  navigation: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    paddingHorizontal: 3,
    paddingVertical: 4,
    elevation: 2
  },

  navButton: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: 7
  },

  navActive: {
    backgroundColor: '#E4F0FF'
  },

  navText: {
    color: '#1769D2',
    fontWeight: '600',
    fontSize: 11
  },

  chatContainer: {
    flex: 1,
    minHeight: 0
  },

  messageFlatList: {
    flex: 1
  },

  messageList: {
    paddingHorizontal: 8,
    paddingTop: 8,
    paddingBottom: 8,
    flexGrow: 1
  },

  messageRow: {
    width: '100%',
    marginBottom: 7,
    flexDirection: 'row'
  },

  myRow: {
    justifyContent: 'flex-end'
  },

  otherRow: {
    justifyContent: 'flex-start'
  },

  messageBubble: {
    maxWidth: '84%',
    minWidth: 80,
    borderRadius: 12,
    padding: 9
  },

  myBubble: {
    backgroundColor: '#DCEBFF',
    borderBottomRightRadius: 3
  },

  otherBubble: {
    backgroundColor: '#fff',
    borderBottomLeftRadius: 3
  },

  senderName: {
    color: '#1769D2',
    fontWeight: 'bold',
    fontSize: 10,
    marginBottom: 3
  },

  messageText: {
    color: '#172B4D',
    fontSize: 14,
    lineHeight: 19
  },

  timeText: {
    color: '#8492A6',
    fontSize: 9,
    textAlign: 'right',
    marginTop: 4
  },

  photo: {
    width: 175,
    height: 150,
    borderRadius: 8,
    marginTop: 4
  },

  fileButton: {
    backgroundColor: '#EAF1FA',
    borderRadius: 7,
    padding: 10,
    marginTop: 4
  },

  fileButtonText: {
    color: '#1769D2',
    fontWeight: 'bold'
  },

  fileName: {
    color: '#52647A',
    fontSize: 10,
    marginTop: 3
  },

  emptyText: {
    textAlign: 'center',
    color: '#8290A3',
    marginTop: 30,
    fontSize: 13
  },

  // FIXED MESSAGE COMPOSER

  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    paddingHorizontal: 5,
    paddingVertical: 5,
    borderTopWidth: 1,
    borderTopColor: '#E0E6EF',
    minHeight: 54,
    flexShrink: 0,
    marginBottom: 0
  },

  attachButton: {
    width: 36,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center'
  },

  attachText: {
    color: '#1769D2',
    fontSize: 27,
    fontWeight: '400'
  },

  messageInput: {
    flex: 1,
    minHeight: 38,
    maxHeight: 75,
    backgroundColor: '#F1F4F8',
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingTop: 7,
    paddingBottom: 6,
    color: '#172B4D',
    fontSize: 13,
    marginHorizontal: 4
  },

  sendButton: {
    width: 38,
    height: 38,
    borderRadius: 20,
    backgroundColor: '#1769D2',
    justifyContent: 'center',
    alignItems: 'center'
  },

  sendText: {
    color: '#fff',
    fontSize: 19,
    fontWeight: 'bold'
  },

  page: {
    padding: 16,
    alignItems: 'center'
  },

  pageTitle: {
    fontSize: 19,
    fontWeight: 'bold',
    color: '#1769D2',
    marginBottom: 18
  },

  profileCircle: {
    width: 75,
    height: 75,
    borderRadius: 38,
    backgroundColor: '#1769D2',
    justifyContent: 'center',
    alignItems: 'center'
  },

  profileInitial: {
    color: '#fff',
    fontSize: 31,
    fontWeight: 'bold'
  },

  profileName: {
    color: '#172B4D',
    fontSize: 18,
    fontWeight: 'bold',
    marginTop: 10
  },

  profileEmail: {
    color: '#64748B',
    marginTop: 4
  },

  profileRole: {
    color: '#1769D2',
    fontWeight: 'bold',
    marginTop: 10
  },

  memberCount: {
    color: '#1769D2',
    fontWeight: 'bold',
    marginBottom: 10
  },

  memberCard: {
    width: '100%',
    backgroundColor: '#fff',
    borderRadius: 9,
    padding: 11,
    marginBottom: 8,
    elevation: 1
  },

  memberName: {
    color: '#172B4D',
    fontWeight: 'bold',
    fontSize: 14
  },

  memberEmail: {
    color: '#64748B',
    fontSize: 11,
    marginTop: 3
  },

  memberRole: {
    color: '#1769D2',
    fontSize: 10,
    marginTop: 3
  }
});
