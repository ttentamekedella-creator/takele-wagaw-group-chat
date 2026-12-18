import React, { useState, useEffect } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  StyleSheet, SafeAreaView, StatusBar,
  Alert, ScrollView, KeyboardAvoidingView, Platform
} from 'react-native';

import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  onAuthStateChanged,
  signOut,
  updateProfile
} from 'firebase/auth';

import {
  ref, push, onValue, set, onDisconnect,
  serverTimestamp, update
} from 'firebase/database';

import { auth, database } from './firebase';

export default function App() {
  const [page, setPage] = useState('welcome');
  const [user, setUser] = useState(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [messages, setMessages] = useState([]);
  const [users, setUsers] = useState({});
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, currentUser => {
      setUser(currentUser);
      setPage(currentUser ? 'chat' : 'welcome');
    });
    return unsubscribe;
  }, []);

  // ONLINE / OFFLINE STATUS
  useEffect(() => {
    if (!user) return;

    const connectedRef = ref(database, '.info/connected');
    const statusRef = ref(database, 'status/' + user.uid);

    const unsubscribe = onValue(connectedRef, snapshot => {
      if (snapshot.val() === true) {
        onDisconnect(statusRef).set({
          online: false,
          lastSeen: serverTimestamp()
        });

        set(statusRef, {
          online: true,
          lastSeen: serverTimestamp(),
          name: user.displayName || user.email
        });
      }
    });

    return () => unsubscribe();
  }, [user]);

  // LISTEN TO USERS
  useEffect(() => {
    if (!user) return;

    const statusRef = ref(database, 'status');

    const unsubscribe = onValue(statusRef, snapshot => {
      setUsers(snapshot.val() || {});
    });

    return unsubscribe;
  }, [user]);

  // LISTEN TO MESSAGES
  useEffect(() => {
    if (!user) return;

    const messagesRef = ref(database, 'messages');

    const unsubscribe = onValue(messagesRef, snapshot => {
      const data = snapshot.val();

      const list = data
        ? Object.entries(data).map(([id, value]) => ({
            id,
            ...value
          }))
        : [];

      list.sort((a, b) =>
        (a.createdAt || 0) - (b.createdAt || 0)
      );

      setMessages(list);
    });

    return unsubscribe;
  }, [user]);

  const register = async () => {
    if (!name.trim() || !email.trim() || !password) {
      Alert.alert('Error', 'Please fill all fields.');
      return;
    }

    if (password.length < 6) {
      Alert.alert('Error', 'Password must be at least 6 characters.');
      return;
    }

    try {
      setLoading(true);

      const result = await createUserWithEmailAndPassword(
        auth, email.trim(), password
      );

      await updateProfile(result.user, {
        displayName: name.trim()
      });

      Alert.alert('Success', 'Account created successfully!');
    } catch (error) {
      Alert.alert('Registration Error', error.message);
    } finally {
      setLoading(false);
    }
  };

  const login = async () => {
    if (!email.trim() || !password) {
      Alert.alert('Error', 'Enter email and password.');
      return;
    }

    try {
      setLoading(true);
      await signInWithEmailAndPassword(
        auth, email.trim(), password
      );
    } catch (error) {
      Alert.alert('Login Error', error.message);
    } finally {
      setLoading(false);
    }
  };

  // SEND MESSAGE
  const sendMessage = async () => {
    if (!message.trim() || !user) return;

    try {
      const newMessage = push(ref(database, 'messages'));

      await set(newMessage, {
        uid: user.uid,
        name: user.displayName || user.email,
        email: user.email,
        text: message.trim(),
        createdAt: Date.now(),
        delivered: false,
        seen: false
      });

      setMessage('');
    } catch (error) {
      Alert.alert('Send Error', error.message);
    }
  };

  // MARK RECEIVED MESSAGES AS SEEN
  useEffect(() => {
    if (!user || !messages.length) return;

    messages.forEach(item => {
      if (item.uid !== user.uid && !item.seen) {
        update(ref(database, 'messages/' + item.id), {
          delivered: true,
          seen: true
        }).catch(() => {});
      }
    });
  }, [messages, user]);

  const logout = async () => {
    try {
      await signOut(auth);
      setEmail('');
      setPassword('');
    } catch (error) {
      Alert.alert('Logout Error', error.message);
    }
  };

  const Button = ({ title, onPress }) => (
    <TouchableOpacity
      style={styles.button}
      onPress={onPress}
      disabled={loading}
    >
      <Text style={styles.buttonText}>{title}</Text>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar backgroundColor="#0756A5" barStyle="light-content" />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {page !== 'chat' ? (
          <ScrollView contentContainerStyle={styles.content}>
            <Text style={styles.logo}>TW</Text>
            <Text style={styles.title}>Takele Wagaw</Text>
            <Text style={styles.subtitle}>GROUP CHAT</Text>

            {page === 'welcome' && (
              <>
                <Text style={styles.heading}>Welcome!</Text>
                <Text style={styles.info}>
                  Connect with friends and your community.
                </Text>
                <Button title="LOGIN" onPress={() => setPage('login')} />
                <Button title="CREATE ACCOUNT" onPress={() => setPage('register')} />
              </>
            )}

            {page === 'login' && (
              <>
                <Text style={styles.heading}>Login</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Email address"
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
                <Button title="LOGIN" onPress={login} />
                <Button title="BACK" onPress={() => setPage('welcome')} />
              </>
            )}

            {page === 'register' && (
              <>
                <Text style={styles.heading}>Create Account</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Full name"
                  value={name}
                  onChangeText={setName}
                />
                <TextInput
                  style={styles.input}
                  placeholder="Email address"
                  value={email}
                  onChangeText={setEmail}
                  autoCapitalize="none"
                  keyboardType="email-address"
                />
                <TextInput
                  style={styles.input}
                  placeholder="Password (minimum 6 characters)"
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry
                />
                <Button title="REGISTER" onPress={register} />
                <Button title="BACK" onPress={() => setPage('welcome')} />
              </>
            )}
          </ScrollView>
        ) : (
          <View style={styles.chatContainer}>
            <View style={styles.header}>
              <View>
                <Text style={styles.headerTitle}>Takele Wagaw</Text>
                <Text style={styles.headerSub}>GROUP CHAT</Text>
              </View>
              <TouchableOpacity onPress={logout}>
                <Text style={styles.logout}>LOGOUT</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.welcomeUser}>
              Welcome, {user?.displayName || user?.email}
            </Text>

            <View style={styles.usersArea}>
              <Text style={styles.usersTitle}>MEMBERS</Text>
              <ScrollView horizontal>
                {Object.entries(users).map(([uid, item]) => (
                  <Text key={uid} style={styles.userStatus}>
                    {item.online ? '🟢' : '⚪'} {item.name || 'Member'}
                  </Text>
                ))}
              </ScrollView>
            </View>

            <ScrollView
              style={styles.messageList}
              contentContainerStyle={{ padding: 12 }}
            >
              {messages.map(item => (
                <View key={item.id} style={styles.messageBox}>
                  <Text style={styles.messageName}>{item.name}</Text>
                  <Text style={styles.messageText}>{item.text}</Text>
                  <Text style={styles.messageTime}>
                    {new Date(item.createdAt || Date.now()).toLocaleTimeString()}
                    {item.uid === user?.uid
                      ? (item.seen ? '  🔵✓✓ Seen' :
                         item.delivered ? '  ✓✓ Delivered' : '  ✓ Sent')
                      : ''}
                  </Text>
                </View>
              ))}

              {messages.length === 0 && (
                <Text style={styles.info}>No messages yet. Say hello!</Text>
              )}
            </ScrollView>

            <View style={styles.inputRow}>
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
              >
                <Text style={styles.sendText}>SEND</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F2F7FC' },
  content: {
    flexGrow: 1, justifyContent: 'center',
    alignItems: 'center', padding: 25
  },
  logo: {
    backgroundColor: '#0756A5', color: 'white',
    fontSize: 38, fontWeight: 'bold',
    padding: 22, borderRadius: 60, overflow: 'hidden'
  },
  title: {
    fontSize: 28, fontWeight: 'bold',
    color: '#0756A5', marginTop: 15
  },
  subtitle: { fontSize: 17, color: '#555', marginBottom: 35 },
  heading: {
    fontSize: 25, fontWeight: 'bold',
    color: '#0756A5', marginBottom: 20
  },
  info: {
    fontSize: 16, marginBottom: 25,
    color: '#555', textAlign: 'center'
  },
  input: {
    width: '100%', backgroundColor: 'white',
    borderWidth: 1, borderColor: '#CCD8E5',
    borderRadius: 10, padding: 15,
    marginBottom: 15, fontSize: 16
  },
  button: {
    backgroundColor: '#0756A5', padding: 16,
    borderRadius: 10, width: '100%', marginVertical: 8
  },
  buttonText: {
    color: 'white', fontSize: 16,
    fontWeight: 'bold', textAlign: 'center'
  },
  chatContainer: { flex: 1 },
  header: {
    backgroundColor: '#0756A5', padding: 18,
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center'
  },
  headerTitle: { color: 'white', fontSize: 21, fontWeight: 'bold' },
  headerSub: { color: 'white', fontSize: 13 },
  logout: { color: 'white', fontWeight: 'bold' },
  welcomeUser: { padding: 12, color: '#0756A5', fontWeight: 'bold' },
  usersArea: { backgroundColor: 'white', padding: 10 },
  usersTitle: { color: '#0756A5', fontWeight: 'bold', marginBottom: 8 },
  userStatus: { padding: 7, marginRight: 8, color: '#333' },
  messageList: { flex: 1 },
  messageBox: {
    backgroundColor: 'white', padding: 12,
    marginBottom: 10, borderRadius: 10
  },
  messageName: {
    color: '#0756A5', fontWeight: 'bold', marginBottom: 5
  },
  messageText: { color: '#222', fontSize: 16 },
  messageTime: {
    color: '#777', fontSize: 11, marginTop: 7,
    textAlign: 'right'
  },
  inputRow: {
    flexDirection: 'row', padding: 10,
    backgroundColor: 'white', alignItems: 'center'
  },
  chatInput: {
    flex: 1, backgroundColor: '#F2F7FC',
    padding: 12, borderRadius: 10, maxHeight: 100
  },
  sendButton: {
    backgroundColor: '#0756A5', padding: 14,
    borderRadius: 10, marginLeft: 8
  },
  sendText: { color: 'white', fontWeight: 'bold' }
});
