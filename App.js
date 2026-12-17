import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  StyleSheet, Alert, FlatList
} from 'react-native';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut
} from 'firebase/auth';
import {
  ref, push, onValue, query, orderByChild
} from 'firebase/database';
import { auth, database } from './firebase';

export default function App() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [register, setRegister] = useState(false);
  const [message, setMessage] = useState('');
  const [messages, setMessages] = useState([]);

  React.useEffect(() => {
    if (!auth.currentUser) return;
    const messagesRef = query(
      ref(database, 'messages'),
      orderByChild('time')
    );
    return onValue(messagesRef, snapshot => {
      const data = snapshot.val() || {};
      setMessages(
        Object.entries(data).map(([id, item]) => ({
          id, ...item
        }))
      );
    });
  }, [auth.currentUser]);

  const handleAuth = async () => {
    if (!email.trim() || !password) {
      Alert.alert('ማስታወሻ', 'ኢሜይልና የይለፍ ቃል አስገባ');
      return;
    }
    try {
      if (register) {
        await createUserWithEmailAndPassword(
          auth, email.trim(), password
        );
      } else {
        await signInWithEmailAndPassword(
          auth, email.trim(), password
        );
      }
    } catch (error) {
      Alert.alert('ስህተት', error.message);
    }
  };

  const sendMessage = async () => {
    if (!message.trim() || !auth.currentUser) return;
    try {
      await push(ref(database, 'messages'), {
        text: message.trim(),
        email: auth.currentUser.email,
        time: Date.now()
      });
      setMessage('');
    } catch (error) {
      Alert.alert('ስህተት', error.message);
    }
  };

  if (!auth.currentUser) {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>Takele Wagaw Group Chat</Text>
        <Text style={styles.subtitle}>
          እንኳን ደህና መጡ
        </Text>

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
          placeholder="Password (ቢያንስ 6 ቁምፊ)"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
        />

        <TouchableOpacity
          style={styles.button}
          onPress={handleAuth}
        >
          <Text style={styles.buttonText}>
            {register ? 'Register / ተመዝገብ' : 'Login / ግባ'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => setRegister(!register)}
        >
          <Text style={styles.link}>
            {register
              ? 'አካውንት አለህ? Login'
              : 'አዲስ ነህ? Register'}
          </Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Takele Wagaw Group Chat</Text>
      <Text style={styles.subtitle}>
        {auth.currentUser.email}
      </Text>

      <FlatList
        style={styles.list}
        data={messages}
        keyExtractor={item => item.id}
        renderItem={({ item }) => (
          <View style={styles.messageBox}>
            <Text style={styles.sender}>{item.email}</Text>
            <Text>{item.text}</Text>
          </View>
        )}
      />

      <View style={styles.row}>
        <TextInput
          style={[styles.input, styles.messageInput]}
          placeholder="Write a message..."
          value={message}
          onChangeText={setMessage}
        />
        <TouchableOpacity
          style={styles.button}
          onPress={sendMessage}
        >
          <Text style={styles.buttonText}>Send</Text>
        </TouchableOpacity>
      </View>

      <TouchableOpacity onPress={() => signOut(auth)}>
        <Text style={styles.link}>Logout / ውጣ</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#eef4ff',
    padding: 20,
    paddingTop: 55
  },
  title: {
    fontSize: 23,
    fontWeight: 'bold',
    color: '#0756b5',
    textAlign: 'center',
    marginBottom: 12
  },
  subtitle: {
    textAlign: 'center',
    marginBottom: 20,
    color: '#444'
  },
  input: {
    backgroundColor: 'white',
    padding: 14,
    borderRadius: 10,
    marginBottom: 12
  },
  button: {
    backgroundColor: '#0756b5',
    padding: 14,
    borderRadius: 10,
    alignItems: 'center'
  },
  buttonText: {
    color: 'white',
    fontWeight: 'bold'
  },
  link: {
    color: '#0756b5',
    textAlign: 'center',
    marginTop: 18
  },
  list: {
    flex: 1
  },
  messageBox: {
    backgroundColor: 'white',
    padding: 12,
    borderRadius: 10,
    marginVertical: 5
  },
  sender: {
    color: '#0756b5',
    fontWeight: 'bold',
    marginBottom: 4
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8
  },
  messageInput: {
    flex: 1,
    marginBottom: 0
  }
});
