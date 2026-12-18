
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

export default function App() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Takele Wagaw</Text>
      <Text style={styles.subtitle}>Group Chat</Text>
      <Text style={styles.welcome}>
        እንኳን ወደ ቤተሰባችን በደህና መጡ!
      </Text>
      <Text style={styles.english}>
        Welcome to Takele Wagaw Group Chat
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  title: {
    fontSize: 30,
    fontWeight: 'bold',
    color: '#0756A5',
  },
  subtitle: {
    fontSize: 23,
    color: '#0756A5',
    marginTop: 8,
  },
  welcome: {
    fontSize: 19,
    marginTop: 30,
    color: '#222222',
  },
  english: {
    fontSize: 15,
    marginTop: 12,
    color: '#555555',
  },
});
