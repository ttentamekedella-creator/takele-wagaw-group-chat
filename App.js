import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  ScrollView, StyleSheet, SafeAreaView,
  StatusBar, Alert, ActivityIndicator,
  KeyboardAvoidingView, Platform
} from 'react-native';

import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  onAuthStateChanged,
  signOut
} from 'firebase/auth';

import {
  ref, push, onValue, query,
  orderByChild, limitToLast
} from 'firebase/database';

import {
  ref as storageRef,
  uploadBytes,
  getDownloadURL
} from 'firebase/storage';

import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';

import { auth, database, storage } from './firebase';

export default function App() {
  const [user, setUser] = useState(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [register, setRegister] = useState(false);
  const [messages, setMessages] = useState([]);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);

  const scrollRef = useRef(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, setUser);
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!user) return;

    const messagesQuery = query(
      ref(database, 'messages'),
      orderByChild('createdAt'),
      limitToLast(100)
    );

    const unsubscribe = onValue(messagesQuery, snapshot => {
      const data = snapshot.val() || {};
      const list = Object.entries(data).map(([id, item]) => ({
        id,
        ...item
      }));

      list.sort((a, b) => a.createdAt - b.createdAt);
      setMessages(list);
    });

    return unsubscribe;
  }, [user]);

  const login = async () => {
    if (!email.trim() || !password) {
      Alert.alert('Notice', 'Enter email and password');
      return;
    }

    setLoading(true);
    try {
      await signInWithEmailAndPassword(
        auth, email.trim(), password
      );
    } catch (e) {
      Alert.alert('Login error', e.message);
    }
    setLoading(false);
  };

  const signup = async () => {
    if (!name.trim() || !email.trim() || password.length < 6) {
      Alert.alert(
        'Notice',
        'Enter name, email and password (minimum 6 characters)'
      );
      return;
    }

    setLoading(true);
    try {
      await createUserWithEmailAndPassword(
        auth, email.trim(), password
      );
    } catch (e) {
      Alert.alert('Registration error', e.message);
    }
    setLoading(false);
  };

  const sendText = async () => {
    if (!message.trim() || !user) return;

    try {
      await push(ref(database, 'messages'), {
        name: name.trim() || user.email.split('@')[0],
        uid: user.uid,
        text: message.trim(),
        type: 'text',
        createdAt: Date.now()
      });
      setMessage('');
    } catch (e) {
      Alert.alert('Error', e.message);
    }
  };

  const uploadFile = async (uri, fileName, mimeType) => {
    if (!user) return;

    setUploading(true);

    try {
      const response = await fetch(uri);
      const blob = await response.blob();

      const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
      const path = `uploads/${user.uid}/${Date.now()}_${safeName}`;

      const fileRef = storageRef(storage, path);

      await uploadBytes(fileRef, blob, {
        contentType: mimeType || 'application/octet-stream'
      });

      const url = await getDownloadURL(fileRef);

      const type = mimeType?.startsWith('image/') ? 'image'
        : mimeType?.startsWith('video/') ? 'video'
        : mimeType?.startsWith('audio/') ? 'audio'
        : 'file';

      await push(ref(database, 'messages'), {
        name: user.email.split('@')[0],
        uid: user.uid,
        text: fileName,
        type,
        url,
        createdAt: Date.now()
      });

      blob.close?.();
      Alert.alert('Success', 'File sent successfully!');
    } catch (e) {
      Alert.alert('Upload error', e.message);
    }

    setUploading(false);
  };

  const chooseMedia = async () => {
    try {
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        Alert.alert('Permission', 'Allow gallery access first');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.All,
        quality: 0.8
      });

      if (result.canceled) return;

      const asset = result.assets[0];

      await uploadFile(
        asset.uri,
        asset.fileName || `media_${Date.now()}`,
        asset.mimeType || 'application/octet-stream'
      );
    } catch (e) {
      Alert.alert('Error', e.message);
    }
  };

  const chooseDocument = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: '*/*',
        copyToCacheDirectory: true
      });

      if (result.canceled) return;

      const file = result.assets[0];

      await uploadFile(
        file.uri,
        file.name || `file_${Date.now()}`,
        file.mimeType || 'application/octet-stream'
      );
    } catch (e) {
      Alert.alert('Error', e.message);
    }
  };

  const sendMediaMenu = () => {
    Alert.alert('Send Media', 'Choose file type', [
      { text: 'Photo / Video', onPress: chooseMedia },
      { text: 'Music / Other Files', onPress: chooseDocument },
      { text: 'Cancel', style: 'cancel' }
    ]);
  };

  if (!user) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar backgroundColor="#0755A5" barStyle="light-content" />

        <View style={styles.header}>
          <Text style={styles.logo}>TW</Text>
          <Text style={styles.title}>Takele Wagaw</Text>
          <Text style={styles.subtitle}>GROUP CHAT</Text>
        </View>

        <View style={styles.form}>
          <Text style={styles.formTitle}>
            {register ? 'Create Account' : 'Welcome Back'}
          </Text>

          {register && (
            <TextInput
              style={styles.input}
              placeholder="Your name"
              value={name}
              onChangeText={setName}
            />
          )}

          <TextInput
            style={styles.input}
            placeholder="Email address"
            keyboardType="email-address"
            autoCapitalize="none"
            value={email}
            onChangeText={setEmail}
          />

          <TextInput
            style={styles.input}
            placeholder="Password"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
          />

          <TouchableOpacity
            style={styles.button}
            onPress={register ? signup : login}
            disabled={loading}
          >
            {loading
              ? <ActivityIndicator color="#fff" />
              : <Text style={styles.buttonText}>
                  {register ? 'REGISTER' : 'LOGIN'}
                </Text>
            }
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setRegister(!register)}
          >
            <Text style={styles.switchText}>
              {register
                ? 'Already have an account? Login'
                : 'Create a new account'}
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar backgroundColor="#0755A5" barStyle="light-content" />

      <View style={styles.topBar}>
        <View>
          <Text style={styles.topTitle}>Takele Wagaw</Text>
          <Text style={styles.online}>● Online Group Chat</Text>
        </View>

        <TouchableOpacity onPress={() => signOut(auth)}>
          <Text style={styles.logout}>Logout</Text>
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={10}
      >
        <ScrollView
          ref={scrollRef}
          style={styles.chat}
          contentContainerStyle={{ padding: 12 }}
          onContentSizeChange={() =>
            scrollRef.current?.scrollToEnd({ animated: true })
          }
        >
          {messages.map(item => (
            <View
              key={item.id}
              style={[
                styles.messageBox,
                item.uid === user.uid && styles.myMessage
              ]}
            >
              <Text style={styles.sender}>{item.name}</Text>

              {item.type === 'text' && (
                <Text style={styles.messageText}>{item.text}</Text>
              )}

              {item.type === 'image' && (
                <Text style={styles.mediaText}>
                  🖼️ Photo: {item.text}
                </Text>
              )}

              {item.type === 'video' && (
                <Text style={styles.mediaText}>
                  🎬 Video: {item.text}
                </Text>
              )}

              {item.type === 'audio' && (
                <Text style={styles.mediaText}>
                  🎵 Music: {item.text}
                </Text>
              )}

              {item.type === 'file' && (
                <Text style={styles.mediaText}>
                  📎 File: {item.text}
                </Text>
              )}

              {item.url && (
                <Text
                  style={styles.link}
                  onPress={() =>
                    Alert.alert(
                      'File link',
                      'Download or open this link in your browser:\n' + item.url
                    )
                  }
                >
                  Open / Download File
                </Text>
              )}

              <Text style={styles.time}>
                {new Date(item.createdAt).toLocaleTimeString()}
              </Text>
            </View>
          ))}
        </ScrollView>

        {uploading && (
          <View style={styles.uploadStatus}>
            <ActivityIndicator color="#0755A5" />
            <Text style={{ marginLeft: 8 }}>Uploading file...</Text>
          </View>
        )}

        <View style={styles.inputBar}>
          <TouchableOpacity
            style={styles.mediaButton}
            onPress={sendMediaMenu}
            disabled={uploading}
          >
            <Text style={styles.mediaButtonText}>＋</Text>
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
            onPress={sendText}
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
    backgroundColor: '#F2F5FA'
  },
  header: {
    backgroundColor: '#0755A5',
    padding: 28,
    alignItems: 'center'
  },
  logo: {
    fontSize: 34,
    color: 'white',
    fontWeight: 'bold'
  },
  title: {
    color: 'white',
    fontSize: 23,
    fontWeight: 'bold'
  },
  subtitle: {
    color: 'white',
    fontSize: 12,
    marginTop: 5
  },
  form: {
    padding: 22,
    marginTop: 35
  },
  formTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    marginBottom: 20,
    color: '#0755A5'
  },
  input: {
    backgroundColor: 'white',
    borderRadius: 10,
    padding: 13,
    marginBottom: 14,
    fontSize: 15
  },
  button: {
    backgroundColor: '#0755A5',
    padding: 15,
    borderRadius: 10,
    alignItems: 'center'
  },
  buttonText: {
    color: 'white',
    fontWeight: 'bold'
  },
  switchText: {
    color: '#0755A5',
    textAlign: 'center',
    marginTop: 20
  },
  topBar: {
    backgroundColor: '#0755A5',
    padding: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center'
  },
  topTitle: {
    color: 'white',
    fontSize: 18,
    fontWeight: 'bold'
  },
  online: {
    color: '#D7F8E5',
    fontSize: 11,
    marginTop: 3
  },
  logout: {
    color: 'white',
    fontWeight: 'bold',
    padding: 8
  },
  chat: {
    flex: 1
  },
  messageBox: {
    backgroundColor: 'white',
    padding: 11,
    borderRadius: 12,
    marginBottom: 9,
    maxWidth: '85%',
    alignSelf: 'flex-start'
  },
  myMessage: {
    backgroundColor: '#DCEBFF',
    alignSelf: 'flex-end'
  },
  sender: {
    color: '#0755A5',
    fontWeight: 'bold',
    fontSize: 12,
    marginBottom: 5
  },
  messageText: {
    color: '#222',
    fontSize: 15
  },
  mediaText: {
    color: '#222',
    fontSize: 14
  },
  link: {
    color: '#0755A5',
    textDecorationLine: 'underline',
    marginTop: 8
  },
  time: {
    color: '#888',
    fontSize: 10,
    textAlign: 'right',
    marginTop: 6
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'white',
    padding: 7
  },
  mediaButton: {
    backgroundColor: '#0755A5',
    width: 40,
    height: 40,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center'
  },
  mediaButtonText: {
    color: 'white',
    fontSize: 25
  },
  chatInput: {
    flex: 1,
    backgroundColor: '#F0F2F5',
    borderRadius: 20,
    paddingHorizontal: 13,
    paddingVertical: 9,
    marginHorizontal: 7,
    maxHeight: 90,
    fontSize: 14
  },
  sendButton: {
    backgroundColor: '#0755A5',
    width: 40,
    height: 40,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center'
  },
  sendText: {
    color: 'white',
    fontSize: 20
  },
  uploadStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8
  }
});
