import React, { useEffect, useState, useRef } from 'react';

import {
  View, Text, TextInput, TouchableOpacity,
  FlatList, StyleSheet, Alert, SafeAreaView,
  StatusBar, KeyboardAvoidingView, Platform,
  ActivityIndicator, Image, Keyboard, ScrollView
} from 'react-native';

import * as ImagePicker from 'expo-image-picker';

import {
  initializeApp, getApp, getApps
} from 'firebase/app';

import {
  getAuth, createUserWithEmailAndPassword,
  signInWithEmailAndPassword, onAuthStateChanged,
  signOut
} from 'firebase/auth';

import {
  getDatabase, ref, push, set,
  onValue, remove
} from 'firebase/database';

// FIREBASE CONFIG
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

// FIREBASE INITIALIZE
const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getDatabase(app);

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

  const flatListRef = useRef(null);

  const isAdmin =
    user?.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase();

  // AUTH LISTENER
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, currentUser => {
      setUser(currentUser);
      setLoading(false);
    });

    return unsubscribe;
  }, []);

  // LOAD MESSAGES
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

        if (data) {
          const list = Object.keys(data).map(key => ({
            id: key,
            ...data[key]
          }));

          list.sort((a, b) => (a.time || 0) - (b.time || 0));
          setMessages(list);
        } else {
          setMessages([]);
        }
      },
      error => {
        Alert.alert('Database Error', error.message);
      }
    );

    return unsubscribe;
  }, [user]);

  // REGISTER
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
        auth,
        email.trim().toLowerCase(),
        password
      );

      await set(ref(db, 'users/' + result.user.uid), {
        name: name.trim(),
        email: email.trim().toLowerCase(),
        uid: result.user.uid,
        createdAt: Date.now()
      });

    } catch (error) {
      Alert.alert('Registration Error', error.message);
    } finally {
      setLoading(false);
    }
  };

  // LOGIN
  const handleLogin = async () => {
    if (!email.trim() || !password.trim()) {
      Alert.alert('Error', 'Email እና Password አስገባ');
      return;
    }

    setLoading(true);

    try {
      await signInWithEmailAndPassword(
        auth,
        email.trim().toLowerCase(),
        password
      );
    } catch (error) {
      Alert.alert('Login Error', error.message);
    } finally {
      setLoading(false);
    }
  };

  // SEND TEXT MESSAGE
  const sendMessage = async () => {
    const text = message.trim();

    if (!text || !user || sending) return;

    setSending(true);
    Keyboard.dismiss();

    try {
      const newMessageRef = push(ref(db, 'messages'));

      await set(newMessageRef, {
        uid: user.uid,
        email: user.email,
        name: user.displayName || user.email.split('@')[0],
        text,
        image: '',
        time: Date.now()
      });

      setMessage('');

    } catch (error) {
      Alert.alert('Message Error', error.message);
    } finally {
      setSending(false);
    }
  };

  // UPLOAD PHOTO TO IMGBB
  const uploadPhoto = async (asset) => {
    if (!user || uploading) return;

    setUploading(true);

    try {
      const uri = asset.uri;

      const fileType =
        asset.mimeType || 'image/jpeg';

      const extension =
        fileType.includes('png') ? 'png' :
        fileType.includes('webp') ? 'webp' : 'jpg';

      const formData = new FormData();

      formData.append('image', {
        uri: Platform.OS === 'ios'
          ? uri.replace('file://', '')
          : uri,
        type: fileType,
        name: asset.fileName || `photo.${extension}`
      });

      const response = await fetch(
        'https://api.imgbb.com/1/upload?key=' + IMGBB_API_KEY,
        {
          method: 'POST',
          body: formData
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.error?.message || 'ImgBB upload failed'
        );
      }

      const imageUrl =
        result.data.display_url || result.data.url;

      const newMessageRef = push(ref(db, 'messages'));

      await set(newMessageRef, {
        uid: user.uid,
        email: user.email,
        name: user.displayName || user.email.split('@')[0],
        text: '',
        image: imageUrl,
        time: Date.now()
      });

      Alert.alert('Success', 'ፎቶው ተልኳል');

    } catch (error) {
      Alert.alert(
        'Photo Error',
        'ፎቶው አልተላከም። Internet እና ImgBB ያረጋግጡ።\n' +
        error.message
      );
    } finally {
      setUploading(false);
    }
  };

  // GALLERY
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
        allowsEditing: true,
        quality: 0.7
      });

      if (!result.canceled && result.assets?.length) {
        await uploadPhoto(result.assets[0]);
      }

    } catch (error) {
      Alert.alert('Gallery Error', error.message);
    }
  };

  // CAMERA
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
        allowsEditing: true,
        quality: 0.7
      });

      if (!result.canceled && result.assets?.length) {
        await uploadPhoto(result.assets[0]);
      }

    } catch (error) {
      Alert.alert('Camera Error', error.message);
    }
  };

  // PHOTO OPTIONS
  const choosePhoto = () => {
    if (uploading || sending) return;

    Alert.alert(
      'Send Photo',
      'የፎቶ መላኪያ ይምረጡ',
      [
        { text: 'Gallery', onPress: openGallery },
        { text: 'Camera', onPress: openCamera },
        { text: 'Cancel', style: 'cancel' }
      ]
    );
  };

  // DELETE MESSAGE
  const deleteMessage = (id) => {
    if (!isAdmin) return;

    Alert.alert(
      'Delete Message',
      'ይህን መልዕክት ማጥፋት ይፈልጋሉ?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await remove(ref(db, 'messages/' + id));
            } catch (error) {
              Alert.alert('Error', error.message);
            }
          }
        }
      ]
    );
  };

  // LOGOUT
  const logout = async () => {
    try {
      await signOut(auth);
    } catch (error) {
      Alert.alert('Error', error.message);
    }
  };

  // TIME
  const formatTime = (time) => {
    if (!time) return '';

    return new Date(time).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  // LOADING
  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#0878D1" />
        <Text style={styles.loadingText}>Loading...</Text>
      </View>
    );
  }

  // LOGIN / REGISTER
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

  // MAIN CHAT
  return (
    <SafeAreaView style={styles.container}>
      <StatusBar backgroundColor="#0878D1" barStyle="light-content" />

      {/* HEADER */}
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>Takele Wagaw</Text>
          <Text style={styles.headerSubtitle}>
            GROUP CHAT • Online
          </Text>
        </View>

        <TouchableOpacity onPress={logout} style={styles.logoutButton}>
          <Text style={styles.logoutText}>Logout</Text>
        </TouchableOpacity>
      </View>

      {/* ADMIN */}
      {isAdmin && (
        <View style={styles.adminBanner}>
          <Text style={styles.adminText}>ADMIN DASHBOARD</Text>
        </View>
      )}

      {/* MESSAGES */}
      <FlatList
        ref={flatListRef}
        data={messages}
        keyExtractor={item => item.id}
        contentContainerStyle={styles.messageList}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() =>
          flatListRef.current?.scrollToEnd({ animated: true })
        }
        ListEmptyComponent={
          <Text style={styles.emptyText}>
            ገና መልዕክት የለም። የመጀመሪያውን መልዕክት ይላኩ!
          </Text>
        }
        renderItem={({ item }) => {
          const mine = item.uid === user.uid;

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
                  {mine ? 'You' : (item.name || 'Member')}
                </Text>

                {item.image ? (
                  <Image
                    source={{ uri: item.image }}
                    style={styles.messageImage}
                    resizeMode="cover"
                  />
                ) : null}

                {item.text ? (
                  <Text style={styles.messageText}>
                    {item.text}
                  </Text>
                ) : null}

                <View style={styles.messageFooter}>
                  <Text style={styles.timeText}>
                    {formatTime(item.time)}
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

      {/* UPLOAD STATUS */}
      {uploading && (
        <View style={styles.uploadStatus}>
          <ActivityIndicator color="#0878D1" />
          <Text style={styles.uploadText}>
            Photo uploading...
          </Text>
        </View>
      )}

      {/* INPUT SECTION */}
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 5 : 0}
      >

        {/* CAMERA MOVED UP */}
        <View style={styles.cameraRow}>
          <TouchableOpacity
            style={styles.photoButton}
            onPress={choosePhoto}
            disabled={uploading || sending}
          >
            <Text style={styles.photoIcon}>📷</Text>
          </TouchableOpacity>

          <Text style={styles.cameraLabel}>
            Send Photo
          </Text>
        </View>

        {/* MESSAGE INPUT */}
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
            {sending ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.sendText}>➤</Text>
            )}
          </TouchableOpacity>

        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

// STYLES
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
    color: '#0878D1'
  },

  authContainer: {
    flex: 1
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
    color: '#FFFFFF',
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
    backgroundColor: '#FFFFFF',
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
    alignItems: 'center',
    marginTop: 8
  },

  buttonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold'
  },

  switchButton: {
    marginTop: 22,
    alignItems: 'center'
  },

  switchText: {
    color: '#0878D1',
    fontWeight: '600'
  },

  header: {
    backgroundColor: '#0878D1',
    paddingHorizontal: 16,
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
    color: '#0878D1',
    fontWeight: 'bold'
  },

  adminBanner: {
    backgroundColor: '#DCEEFF',
    padding: 7,
    alignItems: 'center'
  },

  adminText: {
    color: '#0878D1',
    fontWeight: 'bold',
    fontSize: 12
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
    backgroundColor: '#FFFFFF',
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

  messageFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 7,
    gap: 15
  },

  timeText: {
    fontSize: 10,
    color: '#777'
  },

  deleteText: {
    color: '#D32F2F',
    fontSize: 11,
    fontWeight: 'bold'
  },

  uploadStatus: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 8,
    gap: 10
  },

  uploadText: {
    color: '#0878D1',
    fontSize: 12
  },

  // CAMERA POSITION
  cameraRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingTop: 5,
    paddingBottom: 3,
    backgroundColor: '#FFFFFF'
  },

  photoButton: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#E4F2FF',
    justifyContent: 'center',
    alignItems: 'center'
  },

  photoIcon: {
    fontSize: 25
  },

  cameraLabel: {
    color: '#0878D1',
    fontSize: 13,
    marginLeft: 10
  },

  inputArea: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 8,
    paddingTop: 5,
    paddingBottom: 9,
    borderTopWidth: 1,
    borderColor: '#DCE5ED',
    gap: 7
  },

  messageInput: {
    flex: 1,
    minHeight: 43,
    maxHeight: 100,
    backgroundColor: '#F1F5F9',
    borderRadius: 22,
    paddingHorizontal: 15,
    paddingVertical: 10,
    fontSize: 15,
    color: '#172B3A'
  },

  sendButton: {
    width: 43,
    height: 43,
    borderRadius: 22,
    backgroundColor: '#0878D1',
    justifyContent: 'center',
    alignItems: 'center'
  },

  sendText: {
    fontSize: 23,
    color: '#FFFFFF',
    fontWeight: 'bold'
  }

});
