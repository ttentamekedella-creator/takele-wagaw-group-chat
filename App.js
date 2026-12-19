import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  StatusBar,
  Alert,
  ScrollView,
  Image,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform
} from 'react-native';

import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  onAuthStateChanged,
  signOut,
  updateProfile
} from 'firebase/auth';

import {
  ref,
  push,
  set,
  onValue,
  query,
  limitToLast
} from 'firebase/database';

import {
  ref as storageRef,
  uploadBytes,
  getDownloadURL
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
          id,
          ...item
        }));

        list.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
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
        auth,
        email.trim().toLowerCase(),
        password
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
        auth,
        email.trim().toLowerCase(),
        password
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
        storage,
        `chat_media/${fileName}`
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
      Alert.alert(
        'Camera Permission',
        'ካሜራውን ለመጠቀም ፈቃድ ስጥ።'
      );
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
      Alert.alert(
        'Permission',
        'የስልክህን Gallery ለመጠቀም ፈቃድ ስጥ።'
      );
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
      style={styles.button}
      onPress={action}
      disabled={loading || uploading}
    >
      <Text style={styles.buttonText}>{label}</Text>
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
          {item.uid === user?.uid && ' (እርስዎ)'}
        </Text>

        {!!item.text && (
          <Text style={styles.messageText}>{item.text}</Text>
        )}

        {item.mediaType === 'image' && item.mediaUrl && (
          <Image
            source={{ uri: item.mediaUrl }}
            style={styles.photo}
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

      <View style={styles.header}>
        <Text style={styles.headerTitle}>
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
          <Text style={styles.logo}>TW</Text>
          <Text style={styles.title}>Welcome</Text>
          <Text style={styles.subtitle}>
            Takele Wagaw Group Chat
          </Text>

          {renderButton('Login', () => setScreen('login'))}
          {renderButton('Create Account', () => setScreen('register'))}
        </View>
      )}

      {!user && screen === 'login' && (
        <View style={styles.form}>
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
          ) : (
            renderButton('Login', login)
          )}

          <TouchableOpacity onPress={() => setScreen('register')}>
            <Text style={styles.link}>Create new account</Text>
          </TouchableOpacity>

          <TouchableOpacity onPress={() => setScreen('welcome')}>
            <Text style={styles.link}>Back</Text>
          </TouchableOpacity>
        </View>
      )}

      {!user && screen === 'register' && (
        <View style={styles.form}>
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
          ) : (
            renderButton('Register', register)
          )}

          <TouchableOpacity onPress={() => setScreen('login')}>
            <Text style={styles.link}>Already have an account? Login</Text>
          </TouchableOpacity>

          <TouchableOpacity onPress={() => setScreen('welcome')}>
            <Text style={styles.link}>Back</Text>
          </TouchableOpacity>
        </View>
      )}

      {user && screen === 'chat' && (
        <KeyboardAvoidingView
          style={styles.chatContainer}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          keyboardVerticalOffset={Platform.OS === 'ios' ? 80 : 0}
        >
          <View style={styles.userBar}>
            <View>
              <Text style={styles.userName}>
                {user.displayName || user.email}
              </Text>
              <Text style={styles.online}>● Online</Text>
            </View>

            {isAdmin && (
              <Text style={styles.admin}>ADMIN</Text>
            )}
          </View>

          <ScrollView
            style={styles.messages}
            contentContainerStyle={{ paddingBottom: 15 }}
          >
            {messages.length === 0 ? (
              <Text style={styles.empty}>
                እንኳን ወደ Group Chat በደህና መጡ።
              </Text>
            ) : (
              messages.map(renderMessage)
            )}
          </ScrollView>

          {uploading && (
            <View style={styles.uploading}>
              <ActivityIndicator color="#0755A5" />
              <Text>ሚዲያው እየተላከ ነው...</Text>
            </View>
          )}

          <View style={styles.inputArea}>
            <TouchableOpacity
              style={styles.mediaButton}
              onPress={openCamera}
              disabled={uploading}
            >
              <Text style={styles.mediaButtonText}>📷</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.mediaButton}
              onPress={chooseMedia}
              disabled={uploading}
            >
              <Text style={styles.mediaButtonText}>🖼️</Text>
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
    padding: 15,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center'
  },
  headerTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: 'bold'
  },
  logout: {
    color: '#FFFFFF',
    fontWeight: 'bold'
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 25
  },
  logo: {
    backgroundColor: '#0755A5',
    color: '#FFFFFF',
    fontSize: 35,
    fontWeight: 'bold',
    padding: 25,
    borderRadius: 50,
    marginBottom: 15
  },
  title: {
    fontSize: 25,
    fontWeight: 'bold',
    color: '#0755A5',
    marginBottom: 10
  },
  subtitle: {
    fontSize: 16,
    color: '#555',
    marginBottom: 25
  },
  button: {
    backgroundColor: '#0755A5',
    padding: 14,
    borderRadius: 9,
    width: '100%',
    alignItems: 'center',
    marginVertical: 7
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold'
  },
  form: {
    padding: 22,
    flex: 1,
    justifyContent: 'center'
  },
  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CCD5E0',
    borderRadius: 8,
    padding: 13,
    marginVertical: 8,
    fontSize: 16
  },
  link: {
    color: '#0755A5',
    textAlign: 'center',
    marginTop: 15,
    fontSize: 15
  },
  chatContainer: {
    flex: 1
  },
  userBar: {
    backgroundColor: '#FFFFFF',
    padding: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center'
  },
  userName: {
    color: '#222',
    fontWeight: 'bold',
    fontSize: 15
  },
  online: {
    color: 'green',
    fontSize: 12,
    marginTop: 3
  },
  admin: {
    color: '#0755A5',
    fontWeight: 'bold'
  },
  messages: {
    flex: 1,
    padding: 10
  },
  empty: {
    textAlign: 'center',
    color: '#777',
    marginTop: 30
  },
  messageBox: {
    padding: 10,
    borderRadius: 10,
    marginVertical: 5,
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
    marginBottom: 5
  },
  messageText: {
    color: '#222',
    fontSize: 16
  },
  time: {
    color: '#777',
    fontSize: 10,
    marginTop: 6
  },
  photo: {
    width: 230,
    height: 200,
    borderRadius: 8,
    marginTop: 5
  },
  video: {
    width: 240,
    height: 200,
    marginTop: 5,
    backgroundColor: '#000000'
  },
  inputArea: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 7,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderColor: '#DDD'
  },
  mediaButton: {
    padding: 7
  },
  mediaButtonText: {
    fontSize: 22
  },
  chatInput: {
    flex: 1,
    backgroundColor: '#F1F5FA',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    maxHeight: 90
  },
  sendButton: {
    backgroundColor: '#0755A5',
    padding: 10,
    borderRadius: 8,
    marginLeft: 5
  },
  sendText: {
    color: '#FFFFFF',
    fontWeight: 'bold'
  },
  uploading: {
    padding: 8,
    alignItems: 'center',
    backgroundColor: '#FFFFFF'
  }
});
