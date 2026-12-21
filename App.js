import React, { useEffect, useState, useRef } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, FlatList,
  StyleSheet, Alert, SafeAreaView, StatusBar,
  KeyboardAvoidingView, Platform, ActivityIndicator,
  Image, Keyboard
} from 'react-native';

import * as ImagePicker from 'expo-image-picker';
import {
  useAudioRecorder,
  useAudioPlayer,
  AudioModule,
  RecordingPresets,
  setAudioModeAsync
} from 'expo-audio';

import { File } from 'expo-file-system';

import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut
} from 'firebase/auth';

import {
  ref,
  push,
  onValue,
  set,
  remove
} from 'firebase/database';

import {
  ref as storageRef,
  uploadBytes,
  getDownloadURL
} from 'firebase/storage';

import { auth, db, storage } from './firebase';

const IMGBB_API_KEY = '676cd8b9370fd81f27b8b57444dff035';

function AudioMessage({ uri }) {
  const player = useAudioPlayer(uri);
  const [playing, setPlaying] = useState(false);

  const playAudio = async () => {
    try {
      if (playing) {
        player.pause();
        setPlaying(false);
      } else {
        await player.seekTo(0);
        player.play();
        setPlaying(true);
      }
    } catch (error) {
      Alert.alert('Audio Error', error.message);
    }
  };

  return (
    <TouchableOpacity style={styles.audioPlay} onPress={playAudio}>
      <Text style={styles.audioPlayText}>
        {playing ? '⏸ Pause' : '▶ Play Audio'}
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
  const [messageText, setMessageText] = useState('');
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [showStickers, setShowStickers] = useState(false);
  const [recording, setRecording] = useState(false);

  const flatListRef = useRef(null);
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);

  const isAdmin = user?.email?.toLowerCase() ===
    'ttentamekedella@gmail.com';

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      setLoading(false);

      if (currentUser) {
        try {
          const userRef = ref(db, `users/${currentUser.uid}`);
          await set(userRef, {
            uid: currentUser.uid,
            email: currentUser.email || '',
            name: currentUser.displayName || currentUser.email || 'Member',
            createdAt: Date.now()
          });
        } catch (error) {
          console.log('User profile:', error.message);
        }
      }
    });

    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!user) return;

    const messagesRef = ref(db, 'messages');

    const unsubscribe = onValue(
      messagesRef,
      (snapshot) => {
        const data = snapshot.val();

        if (data) {
          const list = Object.keys(data).map((key) => ({
            id: key,
            ...data[key]
          }));

          list.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
          setMessages(list);
        } else {
          setMessages([]);
        }
      },
      (error) => {
        Alert.alert('Database Error', error.message);
      }
    );

    return unsubscribe;
  }, [user]);

  const handleAuth = async () => {
    if (!email.trim() || !password.trim()) {
      Alert.alert('Error', 'Email and password are required.');
      return;
    }

    if (isRegister && !name.trim()) {
      Alert.alert('Error', 'Please enter your name.');
      return;
    }

    try {
      setLoading(true);

      if (isRegister) {
        const result = await createUserWithEmailAndPassword(
          auth,
          email.trim(),
          password
        );

        await set(ref(db, `users/${result.user.uid}`), {
          uid: result.user.uid,
          name: name.trim(),
          email: email.trim(),
          createdAt: Date.now()
        });
      } else {
        await signInWithEmailAndPassword(
          auth,
          email.trim(),
          password
        );
      }
    } catch (error) {
      Alert.alert('Authentication Error', error.message);
    } finally {
      setLoading(false);
    }
  };

  const saveMessage = async (content) => {
    if (!user) {
      throw new Error('Please login first.');
    }

    const messageRef = push(ref(db, 'messages'));

    const message = {
      uid: user.uid,
      name: name.trim() || user.displayName || user.email || 'Member',
      text: content.text || '',
      image: content.image || '',
      audio: content.audio || '',
      sticker: content.sticker || '',
      createdAt: Date.now()
    };

    await set(messageRef, message);
  };

  const sendText = async () => {
    const text = messageText.trim();

    if (!text || sending) return;

    try {
      setSending(true);
      await saveMessage({ text });
      setMessageText('');
      Keyboard.dismiss();
    } catch (error) {
      Alert.alert('Message Error', error.message);
    } finally {
      setSending(false);
    }
  };

  const uploadImageToImgBB = async (base64) => {
    const body = new URLSearchParams();
    body.append('key', IMGBB_API_KEY);
    body.append('image', base64);

    const response = await fetch('https://api.imgbb.com/1/upload', {
      method: 'POST',
      body: body.toString(),
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded'
      }
    });

    const result = await response.json();

    if (!response.ok || !result.success || !result.data?.url) {
      throw new Error(
        result.error?.message || 'Image upload failed.'
      );
    }

    return result.data.url;
  };

  const pickImage = async (useCamera = false) => {
    try {
      let result;

      if (useCamera) {
        const permission =
          await ImagePicker.requestCameraPermissionsAsync();

        if (!permission.granted) {
          Alert.alert('Permission', 'Camera permission is required.');
          return;
        }

        result = await ImagePicker.launchCameraAsync({
          mediaTypes: ['images'],
          quality: 0.7,
          base64: true
        });
      } else {
        const permission =
          await ImagePicker.requestMediaLibraryPermissionsAsync();

        if (!permission.granted) {
          Alert.alert('Permission', 'Gallery permission is required.');
          return;
        }

        result = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          quality: 0.7,
          base64: true
        });
      }

      if (result.canceled || !result.assets?.length) return;

      const base64 = result.assets[0].base64;

      if (!base64) {
        throw new Error('Image data was not found.');
      }

      setUploading(true);
      const imageUrl = await uploadImageToImgBB(base64);
      await saveMessage({ image: imageUrl });

    } catch (error) {
      Alert.alert('Image Error', error.message);
    } finally {
      setUploading(false);
    }
  };

  const startRecording = async () => {
    try {
      const permission =
        await AudioModule.requestRecordingPermissionsAsync();

      if (!permission.granted) {
        Alert.alert('Permission', 'Microphone permission is required.');
        return;
      }

      await setAudioModeAsync({
        playsInSilentMode: true,
        allowsRecording: true
      });

      await recorder.prepareToRecordAsync();
      recorder.record();
      setRecording(true);

    } catch (error) {
      setRecording(false);
      Alert.alert('Recording Error', error.message);
    }
  };

  const stopRecording = async () => {
    try {
      setRecording(false);

      await recorder.stop();

      const uri = recorder.uri;

      if (!uri) {
        throw new Error('Recording file was not created.');
      }

      setUploading(true);

      const file = new File(uri);
      const bytes = await file.bytes();

      if (!bytes || bytes.length === 0) {
        throw new Error('The recorded audio file is empty.');
      }

      const path = `audio/${user.uid}/${Date.now()}.m4a`;
      const fileRef = storageRef(storage, path);

      await uploadBytes(fileRef, bytes, {
        contentType: 'audio/mp4'
      });

      const audioUrl = await getDownloadURL(fileRef);

      await saveMessage({ audio: audioUrl });

    } catch (error) {
      Alert.alert('Audio Upload Error', error.message);
    } finally {
      setUploading(false);

      try {
        await setAudioModeAsync({
          playsInSilentMode: true,
          allowsRecording: false
        });
      } catch (error) {
        console.log(error.message);
      }
    }
  };

  const sendSticker = async (sticker) => {
    try {
      setShowStickers(false);
      await saveMessage({ sticker });
    } catch (error) {
      Alert.alert('Sticker Error', error.message);
    }
  };

  const deleteMessage = (id) => {
    if (!isAdmin) return;

    Alert.alert(
      'Delete Message',
      'Are you sure you want to delete this message?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await remove(ref(db, `messages/${id}`));
            } catch (error) {
              Alert.alert('Delete Error', error.message);
            }
          }
        }
      ]
    );
  };

  const logout = async () => {
    try {
      await signOut(auth);
    } catch (error) {
      Alert.alert('Logout Error', error.message);
    }
  };

  const renderMessage = ({ item }) => {
    const mine = item.uid === user?.uid;

    return (
      <View style={[
        styles.messageRow,
        mine ? styles.myRow : styles.otherRow
      ]}>
        <View style={[
          styles.messageBubble,
          mine ? styles.myBubble : styles.otherBubble
        ]}>
          {!mine && (
            <Text style={styles.senderName}>
              {item.name || 'Member'}
            </Text>
          )}

          {!!item.text && (
            <Text style={styles.messageText}>{item.text}</Text>
          )}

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

          <View style={styles.messageFooter}>
            <Text style={styles.timeText}>
              {new Date(item.createdAt || Date.now()).toLocaleTimeString(
                [],
                { hour: '2-digit', minute: '2-digit' }
              )}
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
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#0878D1" />
        <Text style={styles.loadingText}>Please wait...</Text>
      </View>
    );
  }

  if (!user) {
    return (
      <SafeAreaView style={styles.authContainer}>
        <StatusBar backgroundColor="#0756A8" barStyle="light-content" />

        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={{ flex: 1 }}
        >
          <View style={styles.authContent}>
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
                placeholder="Your Name"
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
              placeholder="Password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
            />

            <TouchableOpacity
              style={styles.primaryButton}
              onPress={handleAuth}
            >
              <Text style={styles.buttonText}>
                {isRegister ? 'Register' : 'Login'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.switchButton}
              onPress={() => setIsRegister(!isRegister)}
            >
              <Text style={styles.switchText}>
                {isRegister
                  ? 'Already have an account? Login'
                  : "Don't have an account? Register"}
              </Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar backgroundColor="#0756A8" barStyle="light-content" />

      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>Takele Wagaw</Text>
          <Text style={styles.headerSubtitle}>ONLINE GROUP CHAT</Text>
        </View>

        <TouchableOpacity style={styles.logoutButton} onPress={logout}>
          <Text style={styles.logoutText}>Logout</Text>
        </TouchableOpacity>
      </View>

      {isAdmin && (
        <View style={styles.adminBanner}>
          <Text style={styles.adminText}>ADMIN ACCOUNT</Text>
        </View>
      )}

      <FlatList
        ref={flatListRef}
        data={messages}
        keyExtractor={(item) => item.id}
        renderItem={renderMessage}
        contentContainerStyle={styles.messageList}
        onContentSizeChange={() =>
          flatListRef.current?.scrollToEnd({ animated: true })
        }
        ListEmptyComponent={
          <Text style={styles.emptyText}>
            No messages yet. Start the conversation!
          </Text>
        }
      />

      {uploading && (
        <View style={styles.uploadStatus}>
          <ActivityIndicator color="#0878D1" />
          <Text style={styles.uploadText}>Uploading...</Text>
        </View>
      )}

      {/* Camera, Record and Sticker controls remain in this row */}
      <View style={styles.toolsRow}>
        <TouchableOpacity
          style={styles.toolButton}
          onPress={() => pickImage(true)}
          disabled={uploading}
        >
          <Text style={styles.toolIcon}>📷</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.toolButton}
          onPress={() => pickImage(false)}
          disabled={uploading}
        >
          <Text style={styles.toolIcon}>🖼️</Text>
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
            {recording ? '⏹️' : '🎙️'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.toolButton}
          onPress={() => setShowStickers(!showStickers)}
        >
          <Text style={styles.toolIcon}>😊</Text>
        </TouchableOpacity>
      </View>

      {showStickers && (
        <View style={styles.stickerPanel}>
          <View style={styles.stickerGrid}>
            {['😀', '😂', '😍', '❤️', '👍', '🙏', '🎉', '🔥',
              '😎', '😭', '👏', '💪'].map((sticker, index) => (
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
        <View style={styles.inputArea}>
          <TextInput
            style={styles.messageInput}
            placeholder="Write a message..."
            placeholderTextColor="#888"
            value={messageText}
            onChangeText={setMessageText}
            multiline
            maxLength={2000}
          />

          <TouchableOpacity
            style={[
              styles.sendButton,
              (!messageText.trim() || sending) &&
                styles.sendButtonDisabled
            ]}
            onPress={sendText}
            disabled={!messageText.trim() || sending}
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
    backgroundColor: '#F2F7FC'
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center'
  },
  loadingText: {
    marginTop: 10,
    color: '#555'
  },
  authContainer: {
    flex: 1,
    backgroundColor: '#F2F7FC'
  },
  authContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 25
  },
  logo: {
    width: 85,
    height: 85,
    borderRadius: 45,
    backgroundColor: '#0878D1',
    alignSelf: 'center',
    justifyContent: 'center',
    alignItems: 'center'
  },
  logoText: {
    color: '#fff',
    fontSize: 30,
    fontWeight: 'bold'
  },
  appTitle: {
    textAlign: 'center',
    fontSize: 27,
    fontWeight: 'bold',
    color: '#0878D1',
    marginTop: 15
  },
  subtitle: {
    textAlign: 'center',
    color: '#555',
    letterSpacing: 4,
    marginTop: 5
  },
  formTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#17324D',
    marginTop: 35,
    marginBottom: 15,
    textAlign: 'center'
  },
  input: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#D8E5F0',
    borderRadius: 12,
    padding: 15,
    marginBottom: 14,
    fontSize: 16
  },
  primaryButton: {
    backgroundColor: '#0878D1',
    padding: 16,
    borderRadius: 12,
    alignItems: 'center'
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold'
  },
  switchButton: {
    marginTop: 22,
    alignItems: 'center'
  },
  switchText: {
    color: '#0878D1',
    fontWeight: 'bold'
  },
  header: {
    backgroundColor: '#0756A8',
    paddingHorizontal: 16,
    paddingVertical: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  headerTitle: {
    color: '#fff',
    fontSize: 20,
    fontWeight: 'bold'
  },
  headerSubtitle: {
    color: '#DCEEFF',
    fontSize: 11,
    marginTop: 3
  },
  logoutButton: {
    backgroundColor: '#fff',
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 8
  },
  logoutText: {
    color: '#0756A8',
    fontWeight: 'bold'
  },
  adminBanner: {
    backgroundColor: '#DCEEFF',
    padding: 7,
    alignItems: 'center'
  },
  adminText: {
    color: '#0756A8',
    fontWeight: 'bold'
  },
  messageList: {
    padding: 12,
    flexGrow: 1,
    paddingBottom: 20
  },
  emptyText: {
    textAlign: 'center',
    marginTop: 50,
    color: '#888'
  },
  messageRow: {
    width: '100%',
    marginVertical: 5
  },
  myRow: {
    alignItems: 'flex-end'
  },
  otherRow: {
    alignItems: 'flex-start'
  },
  messageBubble: {
    maxWidth: '85%',
    minWidth: 100,
    borderRadius: 14,
    padding: 10
  },
  myBubble: {
    backgroundColor: '#D9EDFF',
    borderBottomRightRadius: 3
  },
  otherBubble: {
    backgroundColor: '#fff',
    borderBottomLeftRadius: 3
  },
  senderName: {
    color: '#0878D1',
    fontSize: 12,
    fontWeight: 'bold',
    marginBottom: 5
  },
  messageText: {
    color: '#172B3A',
    fontSize: 16,
    lineHeight: 23
  },
  messageImage: {
    width: 220,
    height: 220,
    borderRadius: 10,
    marginVertical: 5,
    backgroundColor: '#E5E5E5'
  },
  stickerText: {
    fontSize: 55,
    marginVertical: 5
  },
  audioPlay: {
    backgroundColor: '#0878D1',
    padding: 13,
    borderRadius: 20,
    marginVertical: 5,
    minWidth: 150
  },
  audioPlayText: {
    color: '#fff',
    fontWeight: 'bold',
    textAlign: 'center'
  },
  messageFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 7
  },
  timeText: {
    fontSize: 10,
    color: '#777'
  },
  deleteText: {
    color: '#D32F2F',
    fontSize: 11,
    fontWeight: 'bold',
    marginLeft: 15
  },
  uploadStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8
  },
  uploadText: {
    color: '#0878D1',
    marginLeft: 8
  },
  toolsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 5,
    backgroundColor: '#fff'
  },
  toolButton: {
    width: 43,
    height: 43,
    borderRadius: 22,
    backgroundColor: '#E4F2FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8
  },
  recordingButton: {
    backgroundColor: '#FFD9D9'
  },
  toolIcon: {
    fontSize: 23
  },
  stickerPanel: {
    backgroundColor: '#fff',
    padding: 10,
    borderTopWidth: 1,
    borderTopColor: '#DCE5ED'
  },
  stickerGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center'
  },
  stickerItem: {
    width: '16%',
    alignItems: 'center',
    padding: 7
  },
  stickerChoice: {
    fontSize: 29
  },
  inputArea: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    backgroundColor: '#fff',
    paddingHorizontal: 8,
    paddingTop: 5,
    paddingBottom: 9,
    borderTopWidth: 1,
    borderTopColor: '#DCE5ED'
  },
  messageInput: {
    flex: 1,
    minHeight: 58,
    maxHeight: 140,
    backgroundColor: '#F1F5F9',
    borderRadius: 22,
    paddingHorizontal: 15,
    paddingVertical: 14,
    fontSize: 16,
    color: '#172B3A'
  },
  sendButton: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#0878D1',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 7
  },
  sendButtonDisabled: {
    opacity: 0.5
  },
  sendText: {
    fontSize: 23,
    color: '#fff',
    fontWeight: 'bold'
  }
});
