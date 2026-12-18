import React, { useState, useEffect } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  StyleSheet, SafeAreaView, StatusBar,
  Alert, ScrollView
} from 'react-native';

import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  updateProfile
} from 'firebase/auth';

import {
  ref, push, set, onValue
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
    return onAuthStateChanged(auth, currentUser => {
      setUser(currentUser);
      setPage(currentUser ? 'dashboard' : 'welcome');
    });
  }, []);

  useEffect(() => {
    if (!user) return;

    const unsubscribeUsers = onValue(
      ref(database, 'status'),
      snapshot => setUsers(snapshot.val() || {})
    );

    const unsubscribeMessages = onValue(
      ref(database, 'messages'),
      snapshot => {
        const data = snapshot.val() || {};
        const list = Object.entries(data).map(
          ([id, value]) => ({ id, ...value })
        );
        list.sort((a, b) =>
          (a.createdAt || 0) - (b.createdAt || 0)
        );
        setMessages(list);
      }
    );

    return () => {
      unsubscribeUsers();
      unsubscribeMessages();
    };
  }, [user]);

  const register = async () => {
    if (!name.trim() || !email.trim() || password.length < 6) {
      Alert.alert('Error', 'Fill all fields. Password minimum 6 characters.');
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

      await set(ref(database, 'status/' + result.user.uid), {
        name: name.trim(),
        online: true,
        lastSeen: Date.now()
      });

      setPage('dashboard');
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
      setPage('dashboard');
    } catch (error) {
      Alert.alert('Login Error', error.message);
    } finally {
      setLoading(false);
    }
  };

  const sendMessage = async () => {
    if (!message.trim() || !user) return;

    try {
      await set(push(ref(database, 'messages')), {
        uid: user.uid,
        name: user.displayName || user.email,
        text: message.trim(),
        createdAt: Date.now()
      });
      setMessage('');
    } catch (error) {
      Alert.alert('Send Error', error.message);
    }
  };

  const logout = async () => {
    if (user) {
      await set(ref(database, 'status/' + user.uid), {
        name: user.displayName || user.email,
        online: false,
        lastSeen: Date.now()
      });
    }
    await signOut(auth);
    setPage('welcome');
    setEmail('');
    setPassword('');
  };

  const Button = ({ title, onPress }) => (
    <TouchableOpacity
      style={styles.button}
      onPress={onPress}
      disabled={loading}
    >
      <Text style={styles.buttonText}>
        {loading ? 'Please wait...' : title}
      </Text>
    </TouchableOpacity>
  );

  const onlineCount = Object.values(users).filter(
    item => item.online === true
  ).length;

  const memberCount = Object.keys(users).length;

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar backgroundColor="#0756A5" barStyle="light-content" />

      {page === 'welcome' && (
        <View style={styles.center}>
          <Text style={styles.logo}>TW</Text>
          <Text style={styles.title}>Takele Wagaw</Text>
          <Text style={styles.subtitle}>GROUP CHAT</Text>
          <Button title="LOGIN" onPress={() => setPage('login')} />
          <Button title="CREATE ACCOUNT" onPress={() => setPage('register')} />
        </View>
      )}

      {page === 'login' && (
        <ScrollView contentContainerStyle={styles.center}>
          <Text style={styles.heading}>LOGIN</Text>
          <TextInput
            style={styles.input}
            placeholder="Email"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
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
        </ScrollView>
      )}

      {page === 'register' && (
        <ScrollView contentContainerStyle={styles.center}>
          <Text style={styles.heading}>CREATE ACCOUNT</Text>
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
          />
          <TextInput
            style={styles.input}
            placeholder="Password (6 characters minimum)"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
          />
          <Button title="REGISTER" onPress={register} />
          <Button title="BACK" onPress={() => setPage('welcome')} />
        </ScrollView>
      )}

      {page === 'dashboard' && (
        <ScrollView contentContainerStyle={styles.dashboard}>
          <Text style={styles.dashTitle}>TAKELE WAGAW</Text>
          <Text style={styles.dashSubtitle}>GROUP CHAT DASHBOARD</Text>

          <Text style={styles.welcome}>
            Welcome, {user?.displayName || user?.email}
          </Text>

          <View style={styles.card}>
            <Text style={styles.cardNumber}>{memberCount}</Text>
            <Text style={styles.cardLabel}>TOTAL MEMBERS</Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardNumber}>{onlineCount}</Text>
            <Text style={styles.cardLabel}>ONLINE MEMBERS</Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardNumber}>{messages.length}</Text>
            <Text style={styles.cardLabel}>TOTAL MESSAGES</Text>
          </View>

          <Text style={styles.sectionTitle}>MEMBERS</Text>
          {Object.entries(users).map(([uid, item]) => (
            <Text key={uid} style={styles.member}>
              {item.online ? '🟢' : '⚪'} {item.name || 'Member'}
            </Text>
          ))}

          <Button
            title="OPEN GROUP CHAT"
            onPress={() => setPage('chat')}
          />

          <Button title="LOGOUT" onPress={logout} />
        </ScrollView>
      )}

      {page === 'chat' && (
        <View style={styles.chatContainer}>
          <View style={styles.header}>
            <Text style={styles.headerTitle}>GROUP CHAT</Text>
            <TouchableOpacity onPress={() => setPage('dashboard')}>
              <Text style={styles.logout}>DASHBOARD</Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.messageList}>
            {messages.map(item => (
              <View key={item.id} style={styles.messageBox}>
                <Text style={styles.messageName}>{item.name}</Text>
                <Text style={styles.messageText}>{item.text}</Text>
                <Text style={styles.messageTime}>
                  {new Date(item.createdAt || Date.now()).toLocaleTimeString()}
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
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F2F7FC' },
  center: {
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
  input: {
    width: '100%', backgroundColor: 'white',
    borderWidth: 1, borderColor: '#CCD8E5',
    borderRadius: 10, padding: 15, marginBottom: 15
  },
  button: {
    backgroundColor: '#0756A5', padding: 16,
    borderRadius: 10, width: '100%', marginVertical: 8
  },
  buttonText: {
    color: 'white', fontSize: 16,
    fontWeight: 'bold', textAlign: 'center'
  },
  dashboard: { padding: 20 },
  dashTitle: {
    color: '#0756A5', fontSize: 26,
    fontWeight: 'bold', textAlign: 'center'
  },
  dashSubtitle: {
    textAlign: 'center', color: '#555',
    marginBottom: 20
  },
  welcome: {
    fontSize: 16, color: '#0756A5',
    fontWeight: 'bold', marginBottom: 15
  },
  card: {
    backgroundColor: 'white', padding: 22,
    borderRadius: 12, marginBottom: 12,
    alignItems: 'center', elevation: 3
  },
  cardNumber: {
    fontSize: 32, fontWeight: 'bold', color: '#0756A5'
  },
  cardLabel: {
    fontSize: 14, color: '#555', fontWeight: 'bold'
  },
  sectionTitle: {
    fontSize: 18, fontWeight: 'bold',
    color: '#0756A5', marginTop: 15, marginBottom: 10
  },
  member: {
    backgroundColor: 'white', padding: 12,
    marginBottom: 5, borderRadius: 8, color: '#333'
  },
  chatContainer: { flex: 1 },
  header: {
    backgroundColor: '#0756A5', padding: 18,
    flexDirection: 'row', justifyContent: 'space-between'
  },
  headerTitle: { color: 'white', fontSize: 20, fontWeight: 'bold' },
  logout: { color: 'white', fontWeight: 'bold' },
  messageList: { flex: 1, padding: 12 },
  messageBox: {
    backgroundColor: 'white', padding: 12,
    marginBottom: 10, borderRadius: 10
  },
  messageName: {
    color: '#0756A5', fontWeight: 'bold', marginBottom: 5
  },
  messageText: { color: '#222', fontSize: 16 },
  messageTime: {
    color: '#777', fontSize: 11,
    marginTop: 7, textAlign: 'right'
  },
  info: { textAlign: 'center', color: '#555', padding: 20 },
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
