import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  StatusBar,
  SafeAreaView
} from 'react-native';

export default function App() {
  return (
    <SafeAreaView style={styles.container}>
      <StatusBar backgroundColor="#0756A5" barStyle="light-content" />

      <View style={styles.header}>
        <Text style={styles.logo}>TW</Text>
        <Text style={styles.title}>Takele Wagaw</Text>
        <Text style={styles.subtitle}>GROUP CHAT</Text>
      </View>

      <View style={styles.content}>
        <Text style={styles.welcome}>
          እንኳን ወደ ቤተሰባችን በደህና መጡ!
        </Text>

        <Text style={styles.english}>
          Welcome to Takele Wagaw Group Chat
        </Text>

        <TouchableOpacity style={styles.button}>
          <Text style={styles.buttonText}>LOGIN</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.register}>
          <Text style={styles.registerText}>REGISTER</Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.footer}>
        Together We Are One Family
      </Text>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 25,
  },
  header: {
    marginTop: 60,
    alignItems: 'center',
  },
  logo: {
    fontSize: 42,
    fontWeight: 'bold',
    color: '#FFFFFF',
    backgroundColor: '#0756A5',
    padding: 20,
    borderRadius: 50,
    overflow: 'hidden',
  },
  title: {
    fontSize: 30,
    fontWeight: 'bold',
    color: '#0756A5',
    marginTop: 15,
  },
  subtitle: {
    fontSize: 20,
    color: '#0756A5',
    marginTop: 8,
  },
  content: {
    width: '100%',
    alignItems: 'center',
  },
  welcome: {
    fontSize: 20,
    color: '#222222',
    textAlign: 'center',
  },
  english: {
    fontSize: 14,
    color: '#555555',
    marginTop: 12,
    marginBottom: 35,
  },
  button: {
    backgroundColor: '#0756A5',
    width: '100%',
    padding: 16,
    borderRadius: 10,
    alignItems: 'center',
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: 'bold',
  },
  register: {
    borderWidth: 2,
    borderColor: '#0756A5',
    width: '100%',
    padding: 14,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 15,
  },
  registerText: {
    color: '#0756A5',
    fontSize: 18,
    fontWeight: 'bold',
  },
  footer: {
    color: '#777777',
    marginBottom: 20,
  },
});
