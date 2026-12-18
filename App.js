import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  StatusBar,
  Alert,
  ScrollView
} from 'react-native';

export default function App() {
  const [page, setPage] = useState('welcome');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const Button = ({ title, onPress }) => (
    <TouchableOpacity style={styles.button} onPress={onPress}>
      <Text style={styles.buttonText}>{title}</Text>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar backgroundColor="#0756A5" barStyle="light-content" />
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
            />
            <TextInput
              style={styles.input}
              placeholder="Password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
            />
            <Button title="LOGIN" onPress={() =>
              Alert.alert('Notice', 'Firebase authentication will be connected next.')
            } />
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
            />
            <TextInput
              style={styles.input}
              placeholder="Password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
            />
            <Button title="REGISTER" onPress={() =>
              Alert.alert('Notice', 'Firebase registration will be connected next.')
            } />
            <Button title="BACK" onPress={() => setPage('welcome')} />
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F2F7FC'
  },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 25
  },
  logo: {
    backgroundColor: '#0756A5',
    color: 'white',
    fontSize: 38,
    fontWeight: 'bold',
    padding: 22,
    borderRadius: 60,
    overflow: 'hidden'
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#0756A5',
    marginTop: 15
  },
  subtitle: {
    fontSize: 17,
    color: '#555',
    marginBottom: 35
  },
  heading: {
    fontSize: 25,
    fontWeight: 'bold',
    color: '#0756A5',
    marginBottom: 20
  },
  info: {
    fontSize: 16,
    marginBottom: 25,
    color: '#555',
    textAlign: 'center'
  },
  input: {
    width: '100%',
    backgroundColor: 'white',
    borderWidth: 1,
    borderColor: '#CCD8E5',
    borderRadius: 10,
    padding: 15,
    marginBottom: 15,
    fontSize: 16
  },
  button: {
    backgroundColor: '#0756A5',
    padding: 16,
    borderRadius: 10,
    width: '100%',
    marginVertical: 8
  },
  buttonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: 'bold',
    textAlign: 'center'
  }
});
