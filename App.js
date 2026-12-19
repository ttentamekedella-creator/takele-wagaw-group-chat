import React, { useState, useEffect } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  StyleSheet, SafeAreaView, StatusBar,
  Alert, ScrollView, Image, ActivityIndicator,
  KeyboardAvoidingView, Platform, useWindowDimensions
} from 'react-native';

import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  onAuthStateChanged,
  signOut,
  updateProfile
} from 'firebase/auth';

import {
  ref, push, set, onValue, query, limitToLast
} from 'firebase/database';

import {
  ref as storageRef, uploadBytes, getDownloadURL
} from 'firebase/storage';

import * as ImagePicker from 'expo-image-picker';
import { useVideoPlayer, VideoView } from 'expo-video';
import { auth, database, storage } from './firebase';

const ADMIN_EMAIL = 'ttentamekedella@gmail.com';

function ChatVideo({ uri }) {
  const player = useVideoPlayer(uri, player => {
    player.loop = false;
  });

  return (
    <VideoView
      player={player}
      style={styles.video}
      nativeControls
      contentFit="contain"
    />
  );
}

export default function App() {
  const { width, height, fontScale } = useWindowDimensions();

  // የስክሪኑን መጠን ተከትሎ የUI መጠን
  const scale = Math.min(width / 390, height / 800, 1);
  const s = Math.max(scale, 0.78);

  const [user, setUser] = useState(null);
  const [screen, setScreen] = useState('welcome');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);

  const isAdmin = user?.email === ADMIN_EMAIL;

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, currentUser => {
      setUser(currentUser);
      setScreen(currentUser ? 'chat' : 'welcome');
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!user) {
      setMessages([]);
      return;
    }

    const messagesRef = query(
      ref(database, 'messages'),
      limitToLast(100)
    );

    const unsubscribe = onValue(messagesRef, snapshot => {
      const data = snapshot.val();

      if (data) {
        const list = Object.entries(data).map(([id, item]) => ({
          id, ...item
        }));

        list.sort((a, b) =>
          (a.createdAt || 0) - (b.createdAt || 0)
        );
        setMessages(list);
      } else {
        setMessages([]);
      }
    }, error => {
      Alert.alert('Database Error', error.message);
    });

    return unsubscribe;
  }, [user]);

  const register = async () => {
    if (!name.trim() || !email.trim() || !password) {
      Alert.alert('ማስጠንቀቂያ', 'ሁሉንም ቦታ ሙላ።');
      return;
    }

    if (password.length < 6) {
      Alert.alert('ማስጠንቀቂያ', 'Password ቢያንስ 6 ፊደል ይሁን።');
      return;
    }

    setLoading(true);

    try {
      const result = await createUserWithEmailAndPassword(
        auth, email.trim().toLowerCase(), password
      );

      await updateProfile(result.user, {
        displayName: name.trim()
      });

      setScreen('chat');
    } catch (error) {
      Alert.alert('Registration Error', error.message);
    } finally {
      setLoading(false);
    }
  };

  const login = async () => {
    if (!email.trim() || !password) {
      Alert.alert('ማስጠንቀቂያ', 'Email እና Password አስገባ።');
      return;
    }

    setLoading(true);

    try {
      await signInWithEmailAndPassword(
        auth, email.trim().toLowerCase(), password
      );
      setScreen('chat');
    } catch (error) {
      Alert.alert('Login Error', error.message);
    } finally {
      setLoading(false);
    }
  };

  const sendMessage = async () => {
    const text = message.trim();
    if (!text || !user) return;

    try {
      const newMessageRef = push(ref(database, 'messages'));

      await set(newMessageRef, {
        uid: user.uid,
        name: user.displayName || user.email || 'User',
        text,
        createdAt: Date.now(),
        type: 'text'
      });

      setMessage('');
    } catch (error) {
      Alert.alert('Message Error', error.message);
    }
  };

  const uploadMedia = async asset => {
    if (!user) return;

    setUploading(true);

    try {
      const response = await fetch(asset.uri);
      const blob = await response.blob();

      const isVideo = asset.type === 'video';
      const extension = isVideo ? 'mp4' : 'jpg';
      const fileName = `${user.uid}_${Date.now()}.${extension}`;

      const fileRef = storageRef(
        storage, `chat_media/${fileName}`
      );

      await uploadBytes(fileRef, blob, {
        contentType: isVideo ? 'video/mp4' : 'image/jpeg'
      });

      const downloadURL = await getDownloadURL(fileRef);
      const newMessageRef = push(ref(database, 'messages'));

      await set(newMessageRef, {
        uid: user.uid,
        name: user.displayName || user.email || 'User',
        text: '',
        mediaUrl: downloadURL,
        mediaType: isVideo ? 'video' : 'image',
        createdAt: Date.now(),
        type: 'media'
      });

      Alert.alert('ተሳክቷል', 'ሚዲያው ተልኳል።');
    } catch (error) {
      Alert.alert('Upload Error', error.message);
    } finally {
      setUploading(false);
    }
  };

  const openCamera = async () => {
    const permission =
      await ImagePicker.requestCameraPermissionsAsync();

    if (!permission.granted) {
      Alert.alert('Camera Permission', 'የካሜራ ፈቃድ ስጥ።');
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images', 'videos'],
      allowsEditing: false,
      quality: 0.7,
      videoMaxDuration: 60
    });

    if (!result.canceled && result.assets?.length) {
      await uploadMedia(result.assets[0]);
    }
  };

  const chooseMedia = async () => {
    const permission =
      await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permission.granted) {
      Alert.alert('Permission', 'Gallery ፈቃድ ስጥ።');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images', 'videos'],
      allowsEditing: false,
      quality: 0.7
    });

    if (!result.canceled && result.assets?.length) {
      await uploadMedia(result.assets[0]);
    }
  };

  const logout = async () => {
    try {
      await signOut(auth);
    } catch (error) {
      Alert.alert('Logout Error', error.message);
    }
  };

  const renderButton = (label, action) => (
    <TouchableOpacity
      style={[styles.button, { padding: 11 * s }]}
      onPress={action}
      disabled={loading || uploading}
    >
      <Text style={[styles.buttonText, { fontSize: 14 * s }]}>
        {label}
      </Text>
    </TouchableOpacity>
  );

  const renderMessage = item => {
    const mine = item.uid === user?.uid;

    return (
      <View
        key={item.id}
        style={[
          styles.messageBox,
          mine ? styles.myMessage : styles.otherMessage
        ]}
      >
        <Text style={styles.sender}>
          {item.name || 'User'}
          {mine && ' (እርስዎ)'}
        </Text>

        {!!item.text && (
          <Text style={styles.messageText}>{item.text}</Text>
        )}

        {item.mediaType === 'image' && item.mediaUrl && (
          <Image
            source={{ uri: item.mediaUrl }}
            style={[
              styles.photo,
              { width: width * 0.52, height: height * 0.23 }
            ]}
            resizeMode="cover"
          />
        )}

        {item.mediaType === 'video' && item.mediaUrl && (
          <ChatVideo uri={item.mediaUrl} />
        )}

        <Text style={styles.time}>
          {item.createdAt
            ? new Date(item.createdAt).toLocaleString()
            : ''}
        </Text>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar backgroundColor="#0755A5" barStyle="light-content" />

      <View style={[styles.header, { padding: 10 * s }]}>
        <Text style={[styles.headerTitle, { fontSize: 15 * s }]}>
          Takele Wagaw Group Chat
        </Text>

        {user && (
          <TouchableOpacity onPress={logout}>
            <Text style={styles.logout}>Logout</Text>
          </TouchableOpacity>
        )}
      </View>

      {!user && screen === 'welcome' && (
        <View style={styles.center}>
          <Text style={[styles.logo, {
            fontSize: 27 * s,
            padding: 19 * s
          }]}>TW</Text>

          <Text style={[styles.title, { fontSize: 21 * s }]}>
            Welcome
          </Text>

          <Text style={styles.subtitle}>
            Takele Wagaw Group Chat
          </Text>

          {renderButton('Login', () => setScreen('login'))}
          {renderButton('Create Account', () => setScreen('register'))}
        </View>
      )}

      {!user && screen === 'login' && (
        <ScrollView contentContainerStyle={styles.form}>
          <Text style={styles.title}>Login</Text>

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

          {loading ? (
            <ActivityIndicator size="large" color="#0755A5" />
          ) : renderButton('Login', login)}

          <TouchableOpacity onPress={() => setScreen('register')}>
            <Text style={styles.link}>Create new account</Text>
          </TouchableOpacity>

          <TouchableOpacity onPress={() => setScreen('welcome')}>
            <Text style={styles.link}>Back</Text>
          </TouchableOpacity>
        </ScrollView>
      )}

      {!user && screen === 'register' && (
        <ScrollView contentContainerStyle={styles.form}>
          <Text style={styles.title}>Create Account</Text>

          <TextInput
            style={styles.input}
            placeholder="Full Name"
            value={name}
            onChangeText={setName}
          />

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

          {loading ? (
            <ActivityIndicator size="large" color="#0755A5" />
          ) : renderButton('Register', register)}

          <TouchableOpacity onPress={() => setScreen('login')}>
            <Text style={styles.link}>Already have an account? Login</Text>
          </TouchableOpacity>

          <TouchableOpacity onPress={() => setScreen('welcome')}>
            <Text style={styles.link}>Back</Text>
          </TouchableOpacity>
        </ScrollView>
      )}

      {user && screen === 'chat' && (
        <KeyboardAvoidingView
          style={styles.chatContainer}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={[styles.userBar, { padding: 9 * s }]}>
            <View>
              <Text style={styles.userName}>
                {user.displayName || user.email}
              </Text>
              <Text style={styles.online}>● Online</Text>
            </View>

            {isAdmin && <Text style={styles.admin}>ADMIN</Text>}
          </View>

          <ScrollView
            style={styles.messages}
            contentContainerStyle={{ paddingBottom: 10 }}
          >
            {messages.length === 0 ? (
              <Text style={styles.empty}>
                እንኳን ወደ Group Chat በደህና መጡ።
              </Text>
            ) : messages.map(renderMessage)}
          </ScrollView>

          {uploading && (
            <View style={styles.uploading}>
              <ActivityIndicator color="#0755A5" />
              <Text>ሚዲያው እየተላከ ነው...</Text>
            </View>
          )}

          <View style={[styles.inputArea, { padding: 5 * s }]}>
            <TouchableOpacity
              style={styles.mediaButton}
              onPress={openCamera}
              disabled={uploading}
            >
              <Text style={{ fontSize: 19 * s }}>📷</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.mediaButton}
              onPress={chooseMedia}
              disabled={uploading}
            >
              <Text style={{ fontSize: 19 * s }}>🖼️</Text>
            </TouchableOpacity>

            <TextInput
              style={styles.chatInput}
              placeholder="Write a message..."
              value={message}
              onChangeText={setMessage}
              multiline
            />

            <TouchableOpacity
              style={styles.sendButton}
              onPress={sendMessage}
              disabled={uploading}
            >
              <Text style={styles.sendText}>Send</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F1F5FA'
  },
  header: {
    backgroundColor: '#0755A5',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center'
  },
  headerTitle: {
    color: '#FFFFFF',
    fontWeight: 'bold'
  },
  logout: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 12
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20
  },
  logo: {
    backgroundColor: '#0755A5',
    color: '#FFFFFF',
    fontWeight: 'bold',
    borderRadius: 50,
    marginBottom: 12
  },
  title: {
    fontSize: 21,
    fontWeight: 'bold',
    color: '#0755A5',
    marginBottom: 9
  },
  subtitle: {
    fontSize: 13,
    color: '#555',
    marginBottom: 18
  },
  button: {
    backgroundColor: '#0755A5',
    borderRadius: 8,
    width: '100%',
    alignItems: 'center',
    marginVertical: 5
  },
  buttonText: {
    color: '#FFFFFF',
    fontWeight: 'bold'
  },
  form: {
    flexGrow: 1,
    padding: 18,
    justifyContent: 'center'
  },
  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CCD5E0',
    borderRadius: 7,
    padding: 11,
    marginVertical: 6,
    fontSize: 14
  },
  link: {
    color: '#0755A5',
    textAlign: 'center',
    marginTop: 13,
    fontSize: 13
  },
  chatContainer: {
    flex: 1
  },
  userBar: {
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center'
  },
  userName: {
    color: '#222',
    fontWeight: 'bold',
    fontSize: 13
  },
  online: {
    color: 'green',
    fontSize: 10,
    marginTop: 2
  },
  admin: {
    color: '#0755A5',
    fontWeight: 'bold',
    fontSize: 12
  },
  messages: {
    flex: 1,
    padding: 8
  },
  empty: {
    textAlign: 'center',
    color: '#777',
    marginTop: 25,
    fontSize: 12
  },
  messageBox: {
    padding: 8,
    borderRadius: 9,
    marginVertical: 4,
    maxWidth: '88%'
  },
  myMessage: {
    backgroundColor: '#D8EAFE',
    alignSelf: 'flex-end'
  },
  otherMessage: {
    backgroundColor: '#FFFFFF',
    alignSelf: 'flex-start'
  },
  sender: {
    color: '#0755A5',
    fontWeight: 'bold',
    fontSize: 11,
    marginBottom: 4
  },
  messageText: {
    color: '#222',
    fontSize: 13
  },
  time: {
    color: '#777',
    fontSize: 9,
    marginTop: 5
  },
  photo: {
    borderRadius: 7,
    marginTop: 5
  },
  video: {
    width: 210,
    height: 160,
    marginTop: 5,
    backgroundColor: '#000000'
  },
  inputArea: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderColor: '#DDD'
  },
  mediaButton: {
    padding: 5
  },
  chatInput: {
    flex: 1,
    backgroundColor: '#F1F5FA',
    borderRadius: 7,
    paddingHorizontal: 9,
    paddingVertical: 6,
    maxHeight: 70,
    fontSize: 13
  },
  sendButton: {
    backgroundColor: '#0755A5',
    padding: 9,
    borderRadius: 7,
    marginLeft: 4
  },
  sendText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 12
  },
  uploading: {
    padding: 7,
    alignItems: 'center',
    backgroundColor: '#FFFFFF'
  }
});
