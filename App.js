import React, { useEffect, useState, useRef } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, FlatList,
  StyleSheet, Alert, SafeAreaView, StatusBar,
  KeyboardAvoidingView, Platform, ActivityIndicator,
  Image, Keyboard, ScrollView
} from 'react-native';

import * as ImagePicker from 'expo-image-picker';
import {
  useAudioRecorder, useAudioPlayer, AudioModule,
  RecordingPresets, setAudioModeAsync
} from 'expo-audio';
import { File } from 'expo-file-system';

import { initializeApp, getApp, getApps } from 'firebase/app';
import {
  getAuth, createUserWithEmailAndPassword,
  signInWithEmailAndPassword, onAuthStateChanged, signOut
} from 'firebase/auth';
import {
  getDatabase, ref, push, set, onValue, remove
} from 'firebase/database';
import {
  getStorage, ref as storageRef, uploadBytes, getDownloadURL
} from 'firebase/storage';

const firebaseConfig = {
  apiKey: "AIzaSyCW80r-P0kpWQC87f-tYpTr0jfvL9hdSSU",
  authDomain: "takele-wagaw-group-chat-a221d.firebaseapp.com",
  databaseURL: "https://takele-wagaw-group-chat-a221d-default-rtdb.firebaseio.com",
  projectId: "takele-wagaw-group-chat-a221d",
  storageBucket: "takele-wagaw-group-chat-a221d.firebasestorage.app",
  messagingSenderId: "719216216240",
  appId: "1:719216216240:web:21aab161d3628be47c9375"
};

const IMGBB_API_KEY = "676cd8b9370fd81f27b8b57444dff035";
const ADMIN_EMAIL = "ttentamekedella@gmail.com";

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getDatabase(app);
const storage = getStorage(app);

function AudioMessage({ uri }) {
  const player = useAudioPlayer(uri);
  const [playing, setPlaying] = useState(false);

  return (
    <TouchableOpacity
      style={styles.audioPlay}
      onPress={() => {
        try {
          if (playing) {
            player.pause();
            setPlaying(false);
          } else {
            player.seekTo(0);
            player.play();
            setPlaying(true);
          }
        } catch (e) {
          Alert.alert('Audio Error', e.message);
        }
      }}
    >
      <Text style={styles.audioPlayText}>
        {playing ? '⏸ Pause Audio' : '▶ Play Audio'}
      </Text>
    </TouchableOpacity>
  );
}

export default function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isRegister, setIsRegister] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [messages, setMessages] = useState([]);
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [recording, setRecording] = useState(false);
  const [showStickers, setShowStickers] = useState(false);

  const flatListRef = useRef(null);
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);

  const isAdmin =
    user?.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase();

  const getUserName = () =>
    name.trim() || user?.displayName ||
    user?.email?.split('@')[0] || 'Member';

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, currentUser => {
      setUser(currentUser);
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    const setup = async () => {
      try {
        await AudioModule.requestRecordingPermissionsAsync();
        await setAudioModeAsync({
          playsInSilentMode: true,
          allowsRecording: true
        });
      } catch (e) {
        console.log('Audio setup:', e.message);
      }
    };
    setup();
  }, []);

  useEffect(() => {
    if (!user) {
      setMessages([]);
      return;
    }

    const messagesRef = ref(db, 'messages');
    const unsubscribe = onValue(
      messagesRef,
      snapshot => {
        const data = snapshot.val();
        if (!data) {
          setMessages([]);
          return;
        }

        const list = Object.keys(data).map(key => ({
          id: key,
          ...data[key]
        }));

        list.sort((a, b) =>
          (a.createdAt || 0) - (b.createdAt || 0)
        );
        setMessages(list);
      },
      error => Alert.alert('Database Error', error.message)
    );

    return unsubscribe;
  }, [user]);

  const handleRegister = async () => {
    if (!name.trim() || !email.trim() || !password.trim()) {
      Alert.alert('Error', 'ሁሉንም ቦታዎች ሙላ');
      return;
    }

    if (password.length < 6) {
      Alert.alert('Error', 'Password ቢያንስ 6 ፊደል ይሁን');
      return;
    }

    setLoading(true);
    try {
      const result = await createUserWithEmailAndPassword(
        auth, email.trim().toLowerCase(), password
      );

      await set(ref(db, 'users/' + result.user.uid), {
        name: name.trim(),
        email: email.trim().toLowerCase(),
        uid: result.user.uid,
        createdAt: Date.now()
      });
    } catch (e) {
      Alert.alert('Registration Error', e.message);
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async () => {
    if (!email.trim() || !password.trim()) {
      Alert.alert('Error', 'Email እና Password አስገባ');
      return;
    }

    setLoading(true);
    try {
      await signInWithEmailAndPassword(
        auth, email.trim().toLowerCase(), password
      );
    } catch (e) {
      Alert.alert('Login Error', e.message);
    } finally {
      setLoading(false);
    }
  };

  // EMAIL ከመልዕክት ተወግዷል፤ Database Rules ጋር እንዲስማማ
  const saveMessage = async data => {
    if (!user) throw new Error('User not logged in');

    const newRef = push(ref(db, 'messages'));
    await set(newRef, {
      uid: user.uid,
      name: getUserName(),
      text: data.text || '',
      image: data.image || '',
      audio: data.audio || '',
      sticker: data.sticker || '',
      createdAt: Date.now()
    });
  };

  const sendMessage = async () => {
    const text = message.trim();
    if (!text || !user || sending) return;

    setSending(true);
    Keyboard.dismiss();

    try {
      await saveMessage({ text });
      setMessage('');
    } catch (e) {
      Alert.alert('Message Error', e.code + '\n' + e.message);
    } finally {
      setSending(false);
    }
  };

  // IMGBB BASE64 UPLOAD
  const uploadPhoto = async asset => {
    if (!user || uploading) return;

    setUploading(true);
    try {
      if (!asset.base64) {
        throw new Error('Base64 photo data not found. Try again.');
      }

      const body = 'image=' + encodeURIComponent(asset.base64);

      const response = await fetch(
        'https://api.imgbb.com/1/upload?key=' + IMGBB_API_KEY,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'Accept': 'application/json'
          },
          body
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.error?.message || 'ImgBB upload failed'
        );
      }

      const imageUrl = result.data?.url;
      if (!imageUrl) throw new Error('Image URL not received');

      await saveMessage({ image: imageUrl });
      Alert.alert('Success', 'ፎቶው ተልኳል');
    } catch (e) {
      Alert.alert('Photo Error', e.message);
    } finally {
      setUploading(false);
    }
  };

  const openGallery = async () => {
    try {
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        Alert.alert('Permission', 'Gallery ፍቃድ ያስፈልጋል');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.7,
        base64: true,
        allowsEditing: false
      });

      if (!result.canceled && result.assets?.length) {
        await uploadPhoto(result.assets[0]);
      }
    } catch (e) {
      Alert.alert('Gallery Error', e.message);
    }
  };

  const openCamera = async () => {
    try {
      const permission =
        await ImagePicker.requestCameraPermissionsAsync();

      if (!permission.granted) {
        Alert.alert('Permission', 'Camera ፍቃድ ያስፈልጋል');
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        quality: 0.7,
        base64: true,
        allowsEditing: false
      });

      if (!result.canceled && result.assets?.length) {
        await uploadPhoto(result.assets[0]);
      }
    } catch (e) {
      Alert.alert('Camera Error', e.message);
    }
  };

  const choosePhoto = () => {
    Alert.alert('Send Photo', 'የፎቶ መላኪያ ይምረጡ', [
      { text: 'Gallery', onPress: openGallery },
      { text: 'Camera', onPress: openCamera },
      { text: 'Cancel', style: 'cancel' }
    ]);
  };

  const startRecording = async () => {
    if (!user || uploading || recording) return;

    try {
      const permission =
        await AudioModule.requestRecordingPermissionsAsync();

      if (!permission.granted) {
        Alert.alert('Permission', 'Microphone ፍቃድ ያስፈልጋል');
        return;
      }

      await setAudioModeAsync({
        playsInSilentMode: true,
        allowsRecording: true
      });

      await recorder.prepareToRecordAsync();
      recorder.record();
      setRecording(true);
    } catch (e) {
      Alert.alert('Recording Error', e.message);
    }
  };

  const stopRecording = async () => {
    if (!recording || !user) return;

    setRecording(false);
    setUploading(true);

    try {
      await recorder.stop();

      const uri = recorder.uri;
      if (!uri) throw new Error('Recording file not found');

      const file = new File(uri);
      const bytes = await file.bytes();

      const path = `audio/${user.uid}/${Date.now()}.m4a`;
      const fileRef = storageRef(storage, path);

      await uploadBytes(fileRef, bytes, {
        contentType: 'audio/mp4'
      });

      const audioUrl = await getDownloadURL(fileRef);
      await saveMessage({ audio: audioUrl });

      Alert.alert('Success', 'የድምፅ መልዕክት ተልኳል');
    } catch (e) {
      Alert.alert('Audio Error', (e.code || '') + '\n' + e.message);
    } finally {
      setUploading(false);
    }
  };

  const stickers = [
    '😀', '😂', '😍', '🥰', '😘',
    '❤️', '👍', '👏', '🙏', '🔥',
    '🎉', '😎', '😭', '🤣', '💯',
    '🌹', '🤝', '👋', '🥳', '⭐'
  ];

  const sendSticker = async sticker => {
    setShowStickers(false);
    try {
      await saveMessage({ sticker });
    } catch (e) {
      Alert.alert('Sticker Error', e.message);
    }
  };

  const deleteMessage = id => {
    if (!isAdmin) return;

    Alert.alert('Delete Message', 'ይህን መልዕክት ማጥፋት ይፈልጋሉ?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await remove(ref(db, 'messages/' + id));
          } catch (e) {
            Alert.alert('Delete Error', e.message);
          }
        }
      }
    ]);
  };

  const logout = async () => {
    try {
      await signOut(auth);
    } catch (e) {
      Alert.alert('Logout Error', e.message);
    }
  };

  const formatTime = time => {
    if (!time) return '';
    return new Date(time).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#0878D1" />
        <Text style={styles.loadingText}>Loading...</Text>
      </View>
    );
  }

  if (!user) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar backgroundColor="#0878D1" barStyle="light-content" />
        <KeyboardAvoidingView
          style={styles.authContainer}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            contentContainerStyle={styles.authContent}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.logo}>
              <Text style={styles.logoText}>TW</Text>
            </View>

            <Text style={styles.appTitle}>Takele Wagaw</Text>
            <Text style={styles.subtitle}>GROUP CHAT</Text>

            <Text style={styles.formTitle}>
              {isRegister ? 'Create Account' : 'Welcome Back'}
            </Text>

            {isRegister && (
              <TextInput
                style={styles.input}
                placeholder="Full Name"
                value={name}
                onChangeText={setName}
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
              onPress={isRegister ? handleRegister : handleLogin}
            >
              <Text style={styles.buttonText}>
                {isRegister ? 'REGISTER' : 'LOGIN'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setIsRegister(!isRegister)}
              style={styles.switchButton}
            >
              <Text style={styles.switchText}>
                {isRegister
                  ? 'Already have an account? Login'
                  : "Don't have an account? Register"}
              </Text>
            </TouchableOpacity>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar backgroundColor="#0878D1" barStyle="light-content" />

      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>Takele Wagaw</Text>
          <Text style={styles.headerSubtitle}>ONLINE GROUP CHAT</Text>
        </View>

        <TouchableOpacity onPress={logout} style={styles.logoutButton}>
          <Text style={styles.logoutText}>Logout</Text>
        </TouchableOpacity>
      </View>

      {isAdmin && (
        <View style={styles.adminBanner}>
          <Text style={styles.adminText}>ADMIN DASHBOARD</Text>
        </View>
      )}

      <FlatList
        ref={flatListRef}
        data={messages}
        keyExtractor={item => item.id}
        contentContainerStyle={styles.messageList}
        onContentSizeChange={() =>
          flatListRef.current?.scrollToEnd({ animated: true })
        }
        ListEmptyComponent={
          <Text style={styles.emptyText}>ገና መልዕክት የለም።</Text>
        }
        renderItem={({ item }) => {
          const mine = item.uid === user.uid;

          return (
            <View style={[
              styles.messageRow,
              mine ? styles.myRow : styles.otherRow
            ]}>
              <View style={[
                styles.messageBubble,
                mine ? styles.myBubble : styles.otherBubble
              ]}>
                <Text style={styles.senderName}>
                  {mine ? 'You' : (item.name || 'Member')}
                </Text>

                {!!item.image && (
                  <Image
                    source={{ uri: item.image }}
                    style={styles.messageImage}
                    resizeMode="cover"
                  />
                )}

                {!!item.audio && <AudioMessage uri={item.audio} />}

                {!!item.sticker && (
                  <Text style={styles.stickerText}>{item.sticker}</Text>
                )}

                {!!item.text && (
                  <Text style={styles.messageText}>{item.text}</Text>
                )}

                <View style={styles.messageFooter}>
                  <Text style={styles.timeText}>
                    {formatTime(item.createdAt)}
                  </Text>

                  {isAdmin && (
                    <TouchableOpacity
                      onPress={() => deleteMessage(item.id)}
                    >
                      <Text style={styles.deleteText}>Delete</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            </View>
          );
        }}
      />

      {uploading && (
        <View style={styles.uploadStatus}>
          <ActivityIndicator color="#0878D1" />
          <Text style={styles.uploadText}>Uploading...</Text>
        </View>
      )}

      {showStickers && (
        <View style={styles.stickerPanel}>
          <View style={styles.stickerGrid}>
            {stickers.map((sticker, index) => (
              <TouchableOpacity
                key={index}
                style={styles.stickerItem}
                onPress={() => sendSticker(sticker)}
              >
                <Text style={styles.stickerChoice}>{sticker}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      )}

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.toolsRow}>
          <TouchableOpacity
            style={styles.toolButton}
            onPress={choosePhoto}
            disabled={uploading}
          >
            <Text style={styles.toolIcon}>📷</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.toolButton}
            onPress={() => setShowStickers(!showStickers)}
          >
            <Text style={styles.toolIcon}>😀</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.toolButton,
              recording && styles.recordingButton
            ]}
            onPress={recording ? stopRecording : startRecording}
            disabled={uploading}
          >
            <Text style={styles.toolIcon}>
              {recording ? '⏹️' : '🎤'}
            </Text>
          </TouchableOpacity>

          <Text style={styles.toolLabel}>
            {recording ? 'Recording...' : 'Photo • Sticker • Voice'}
          </Text>
        </View>

        <View style={styles.inputArea}>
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
            onPress={sendMessage}
            disabled={sending || !message.trim()}
          >
            {sending
              ? <ActivityIndicator color="#FFFFFF" />
              : <Text style={styles.sendText}>➤</Text>}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F2F7FC' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadingText: { marginTop: 10, color: '#0878D1' },
  authContainer: { flex: 1 },
  authContent: { flexGrow: 1, justifyContent: 'center', padding: 25 },
  logo: {
    width: 85, height: 85, borderRadius: 45,
    backgroundColor: '#0878D1', alignSelf: 'center',
    justifyContent: 'center', alignItems: 'center'
  },
  logoText: { color: '#FFFFFF', fontSize: 30, fontWeight: 'bold' },
  appTitle: {
    textAlign: 'center', fontSize: 27, fontWeight: 'bold',
    color: '#0878D1', marginTop: 15
  },
  subtitle: { textAlign: 'center', color: '#555', letterSpacing: 4, marginTop: 5 },
  formTitle: {
    fontSize: 22, fontWeight: 'bold', color: '#17324D',
    marginTop: 35, marginBottom: 15, textAlign: 'center'
  },
  input: {
    backgroundColor: '#FFFFFF', borderWidth: 1,
    borderColor: '#D8E5F0', borderRadius: 12,
    padding: 15, marginBottom: 14, fontSize: 16
  },
  primaryButton: {
    backgroundColor: '#0878D1', padding: 16,
    borderRadius: 12, alignItems: 'center'
  },
  buttonText: { color: '#FFFFFF', fontSize: 16, fontWeight: 'bold' },
  switchButton: { marginTop: 22, alignItems: 'center' },
  switchText: { color: '#0878D1', fontWeight: '600' },
  header: {
    backgroundColor: '#0878D1', paddingHorizontal: 16,
    paddingVertical: 13, flexDirection: 'row',
    alignItems: 'center', justifyContent: 'space-between'
  },
  headerTitle: { color: '#FFFFFF', fontSize: 20, fontWeight: 'bold' },
  headerSubtitle: { color: '#DCEEFF', fontSize: 11, marginTop: 3 },
  logoutButton: {
    backgroundColor: '#FFFFFF', paddingHorizontal: 13,
    paddingVertical: 8, borderRadius: 8
  },
  logoutText: { color: '#0878D1', fontWeight: 'bold' },
  adminBanner: { backgroundColor: '#DCEEFF', padding: 7, alignItems: 'center' },
  adminText: { color: '#0878D1', fontWeight: 'bold' },
  messageList: { padding: 12, flexGrow: 1, paddingBottom: 20 },
  emptyText: { textAlign: 'center', marginTop: 50, color: '#888' },
  messageRow: { width: '100%', marginVertical: 5 },
  myRow: { alignItems: 'flex-end' },
  otherRow: { alignItems: 'flex-start' },
  messageBubble: { maxWidth: '85%', minWidth: 100, borderRadius: 14, padding: 10 },
  myBubble: { backgroundColor: '#D9EDFF', borderBottomRightRadius: 3 },
  otherBubble: { backgroundColor: '#FFFFFF', borderBottomLeftRadius: 3 },
  senderName: {
    color: '#0878D1', fontSize: 12,
    fontWeight: 'bold', marginBottom: 5
  },
  messageText: { color: '#172B3A', fontSize: 16, lineHeight: 23 },
  messageImage: {
    width: 220, height: 220, borderRadius: 10,
    marginVertical: 5, backgroundColor: '#E5E5E5'
  },
  stickerText: { fontSize: 55, marginVertical: 5 },
  audioPlay: {
    backgroundColor: '#0878D1', padding: 13,
    borderRadius: 20, marginVertical: 5, minWidth: 150
  },
  audioPlayText: { color: '#FFFFFF', fontWeight: 'bold', textAlign: 'center' },
  messageFooter: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', marginTop: 7, gap: 15
  },
  timeText: { fontSize: 10, color: '#777' },
  deleteText: { color: '#D32F2F', fontSize: 11, fontWeight: 'bold' },
  uploadStatus: {
    flexDirection: 'row', justifyContent: 'center',
    alignItems: 'center', padding: 8, gap: 10
  },
  uploadText: { color: '#0878D1' },
  toolsRow: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 8, paddingVertical: 5,
    backgroundColor: '#FFFFFF', gap: 8
  },
  toolButton: {
    width: 43, height: 43, borderRadius: 22,
    backgroundColor: '#E4F2FF', alignItems: 'center',
    justifyContent: 'center'
  },
  recordingButton: { backgroundColor: '#FFD9D9' },
  toolIcon: { fontSize: 23 },
  toolLabel: { color: '#0878D1', fontSize: 11 },
  stickerPanel: {
    backgroundColor: '#FFFFFF', padding: 10,
    borderTopWidth: 1, borderColor: '#DCE5ED'
  },
  stickerGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
  stickerItem: { width: '16%', alignItems: 'center', padding: 7 },
  stickerChoice: { fontSize: 29 },
  inputArea: {
    flexDirection: 'row', alignItems: 'flex-end',
    backgroundColor: '#FFFFFF', paddingHorizontal: 8,
    paddingTop: 5, paddingBottom: 9,
    borderTopWidth: 1, borderColor: '#DCE5ED', gap: 7
  },
  messageInput: {
    flex: 1, minHeight: 43, maxHeight: 100,
    backgroundColor: '#F1F5F9', borderRadius: 22,
    paddingHorizontal: 15, paddingVertical: 10,
    fontSize: 15, color: '#172B3A'
  },
  sendButton: {
    width: 43, height: 43, borderRadius: 22,
    backgroundColor: '#0878D1', justifyContent: 'center',
    alignItems: 'center'
  },
  sendText: { fontSize: 23, color: '#FFFFFF', fontWeight: 'bold' }
});
