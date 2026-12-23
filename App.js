import React, { useEffect, useState, useRef } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, FlatList,
  StyleSheet, Alert, SafeAreaView, StatusBar,
  KeyboardAvoidingView, Platform, ActivityIndicator,
  Image, ScrollView
} from 'react-native';

import * as ImagePicker from 'expo-image-picker';

import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioPlayer,
  useAudioPlayerStatus
} from 'expo-audio';

import { VideoView, useVideoPlayer } from 'expo-video';

import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  onAuthStateChanged,
  signOut
} from 'firebase/auth';

import {
  ref, push, set, update, remove, onValue,
  onDisconnect, query, limitToLast, orderByChild
} from 'firebase/database';

import {
  ref as storageRef,
  uploadBytes,
  getDownloadURL
} from 'firebase/storage';

import { auth, db, storage } from './firebase';

const ADMIN_EMAIL = 'ttentamekedella@gmail.com';

const STICKERS = [
  '😀','😂','😍','❤️','👍','🙏',
  '🎉','🔥','😎','🥰','👏','🌹'
];

const getPrivatePath = (uid1, uid2) => {
  const ids = [uid1, uid2].sort();
  return `privateMessages/${ids[0]}/${ids[1]}`;
};

// VIDEO PLAYER
function VideoMessage({ uri }) {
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

// AUDIO PLAYER
function AudioMessage({ uri }) {
  const player = useAudioPlayer(uri);
  const status = useAudioPlayerStatus(player);

  return (
    <TouchableOpacity
      style={styles.audioButton}
      onPress={() => {
        if (status.playing) {
          player.pause();
        } else {
          player.play();
        }
      }}
    >
      <Text style={styles.audioText}>
        {status.playing ? '⏸ ለጊዜው አቁም' : '▶ ድምፅ አጫውት'}
      </Text>
    </TouchableOpacity>
  );
}

export default function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [register, setRegister] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');

  const [messages, setMessages] = useState([]);
  const [privateMessages, setPrivateMessages] = useState([]);
  const [members, setMembers] = useState([]);
  const [presence, setPresence] = useState({});

  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);

  const [showMembers, setShowMembers] = useState(false);
  const [showStickers, setShowStickers] = useState(false);
  const [showProfile, setShowProfile] = useState(false);

  const [editName, setEditName] = useState('');
  const [photoURL, setPhotoURL] = useState('');
  const [privateUser, setPrivateUser] = useState(null);

  const listRef = useRef(null);

  const audioRecorder = useAudioRecorder(
    RecordingPresets.HIGH_QUALITY
  );

  const isAdmin =
    user?.email?.toLowerCase() === ADMIN_EMAIL;

  // AUTHENTICATION
  useEffect(() => {
    let profileUnsubscribe = null;

    const unsubscribe = onAuthStateChanged(auth, async currentUser => {
      setUser(currentUser);
      setLoading(false);

      if (profileUnsubscribe) {
        profileUnsubscribe();
        profileUnsubscribe = null;
      }

      if (currentUser) {
        const userRef = ref(db, `users/${currentUser.uid}`);

        profileUnsubscribe = onValue(userRef, snapshot => {
          const data = snapshot.val();

          if (data) {
            setEditName(data.name || '');
            setPhotoURL(data.photoURL || '');
          }
        });

        try {
          const presenceRef = ref(
            db,
            `presence/${currentUser.uid}`
          );

          await onDisconnect(presenceRef).set({
            state: 'offline',
            last_changed: Date.now()
          });

          await set(presenceRef, {
            state: 'online',
            last_changed: Date.now()
          });
        } catch (error) {
          console.log('Presence error:', error.message);
        }
      } else {
        setPrivateUser(null);
      }
    });

    return () => {
      unsubscribe();
      if (profileUnsubscribe) profileUnsubscribe();
    };
  }, []);

  // GROUP MESSAGES
  useEffect(() => {
    if (!user || privateUser) return;

    const messagesQuery = query(
      ref(db, 'messages'),
      orderByChild('createdAt'),
      limitToLast(200)
    );

    const unsubscribe = onValue(messagesQuery, snapshot => {
      const data = snapshot.val() || {};

      const array = Object.entries(data).map(([id, value]) => ({
        id,
        ...value
      }));

      array.sort((a, b) =>
        (a.createdAt || 0) - (b.createdAt || 0)
      );

      setMessages(array);
    });

    return unsubscribe;
  }, [user, privateUser]);

  // MEMBERS
  useEffect(() => {
    if (!user) return;

    const unsubscribe = onValue(ref(db, 'users'), snapshot => {
      const data = snapshot.val() || {};
      setMembers(Object.values(data));
    });

    return unsubscribe;
  }, [user]);

  // ONLINE / OFFLINE
  useEffect(() => {
    if (!user) return;

    const unsubscribe = onValue(ref(db, 'presence'), snapshot => {
      setPresence(snapshot.val() || {});
    });

    return unsubscribe;
  }, [user]);

  // PRIVATE CHAT LISTENER
  useEffect(() => {
    if (!user || !privateUser) {
      setPrivateMessages([]);
      return;
    }

    const path = getPrivatePath(user.uid, privateUser.uid);

    const privateQuery = query(
      ref(db, path),
      orderByChild('createdAt'),
      limitToLast(200)
    );

    const unsubscribe = onValue(privateQuery, snapshot => {
      const data = snapshot.val() || {};

      const array = Object.entries(data).map(([id, value]) => ({
        id,
        ...value
      }));

      array.sort((a, b) =>
        (a.createdAt || 0) - (b.createdAt || 0)
      );

      setPrivateMessages(array);
    });

    return unsubscribe;
  }, [user, privateUser]);

  // LOGIN
  const login = async () => {
    if (!email.trim() || !password) {
      Alert.alert('ማስጠንቀቂያ', 'ኢሜይልና የይለፍ ቃል ያስገቡ።');
      return;
    }

    try {
      setBusy(true);
      await signInWithEmailAndPassword(
        auth,
        email.trim(),
        password
      );
    } catch (error) {
      Alert.alert('መግባት አልተቻለም', error.message);
    } finally {
      setBusy(false);
    }
  };

  // REGISTER
  const createAccount = async () => {
    if (!name.trim() || !email.trim() || password.length < 6) {
      Alert.alert(
        'ማስጠንቀቂያ',
        'ስም፣ ኢሜይል እና ቢያንስ 6 ቁምፊ ያለው የይለፍ ቃል ያስገቡ።'
      );
      return;
    }

    try {
      setBusy(true);

      const result = await createUserWithEmailAndPassword(
        auth,
        email.trim(),
        password
      );

      await set(ref(db, `users/${result.user.uid}`), {
        uid: result.user.uid,
        name: name.trim(),
        email: email.trim().toLowerCase(),
        photoURL: '',
        createdAt: Date.now()
      });

    } catch (error) {
      Alert.alert('ምዝገባ አልተሳካም', error.message);
    } finally {
      setBusy(false);
    }
  };

  // FILE UPLOAD
  const uploadFile = async (uri, folder) => {
    if (!user) {
      throw new Error('መጀመሪያ ወደ አካውንትዎ ይግቡ።');
    }

    if (!uri) {
      throw new Error('የፋይሉ አድራሻ አልተገኘም።');
    }

    const response = await fetch(uri);

    if (!response.ok) {
      throw new Error('ፋይሉን ማንበብ አልተቻለም።');
    }

    const blob = await response.blob();

    if (!blob || blob.size === 0) {
      throw new Error('ፋይሉ ባዶ ነው።');
    }

    const extension =
      folder === 'videos' ? 'mp4' :
      folder === 'audio' ? 'm4a' : 'jpg';

    const filePath =
      `${folder}/${user.uid}/${Date.now()}.${extension}`;

    const fileRef = storageRef(storage, filePath);

    try {
      await uploadBytes(fileRef, blob, {
        contentType:
          folder === 'videos' ? 'video/mp4' :
          folder === 'audio' ? 'audio/mp4' :
          'image/jpeg'
      });

      return await getDownloadURL(fileRef);

    } finally {
      if (blob && typeof blob.close === 'function') {
        blob.close();
      }
    }
  };

  // SEND MESSAGE
  const sendMessage = async (extra = {}) => {
    if (!user || busy) return;

    const messageText = text.trim();

    if (
      !messageText &&
      !extra.image &&
      !extra.video &&
      !extra.audio &&
      !extra.sticker
    ) return;

    try {
      setBusy(true);

      const path = privateUser
        ? getPrivatePath(user.uid, privateUser.uid)
        : 'messages';

      const messageRef = push(ref(db, path));

      await set(messageRef, {
        uid: user.uid,
        name: editName || user.email,
        text: messageText,
        image: extra.image || '',
        video: extra.video || '',
        audio: extra.audio || '',
        sticker: extra.sticker || '',
        createdAt: Date.now()
      });

      setText('');
      setShowStickers(false);

    } catch (error) {
      Alert.alert('መልዕክት አልተላከም', error.message);
    } finally {
      setBusy(false);
    }
  };

  // GALLERY
  const chooseMedia = async () => {
    try {
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        Alert.alert(
          'ፈቃድ ያስፈልጋል',
          'Gallery ፈቃድ ይፍቀዱ።'
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images', 'videos'],
        allowsEditing: false,
        quality: 0.8
      });

      if (result.canceled || !result.assets?.length) return;

      const asset = result.assets[0];
      const isVideo = asset.type === 'video';

      setBusy(true);

      const url = await uploadFile(
        asset.uri,
        isVideo ? 'videos' : 'images'
      );

      const path = privateUser
        ? getPrivatePath(user.uid, privateUser.uid)
        : 'messages';

      await set(push(ref(db, path)), {
        uid: user.uid,
        name: editName || user.email,
        text: '',
        image: isVideo ? '' : url,
        video: isVideo ? url : '',
        audio: '',
        sticker: '',
        createdAt: Date.now()
      });

      Alert.alert('ተሳክቷል', 'ፋይሉ ተልኳል።');

    } catch (error) {
      Alert.alert(
        'ፎቶ / ቪዲዮ አልተላከም',
        `${error.code || ''}\n${error.message}`
      );
    } finally {
      setBusy(false);
    }
  };

  // CAMERA
  const takePhoto = async () => {
    try {
      const permission =
        await ImagePicker.requestCameraPermissionsAsync();

      if (!permission.granted) {
        Alert.alert(
          'ፈቃድ ያስፈልጋል',
          'የካሜራ ፈቃድ ይፍቀዱ።'
        );
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        quality: 0.8
      });

      if (result.canceled || !result.assets?.length) return;

      setBusy(true);

      const url = await uploadFile(
        result.assets[0].uri,
        'images'
      );

      const path = privateUser
        ? getPrivatePath(user.uid, privateUser.uid)
        : 'messages';

      await set(push(ref(db, path)), {
        uid: user.uid,
        name: editName || user.email,
        text: '',
        image: url,
        video: '',
        audio: '',
        sticker: '',
        createdAt: Date.now()
      });

      Alert.alert('ተሳክቷል', 'ፎቶው ተልኳል።');

    } catch (error) {
      Alert.alert(
        'Camera Error',
        `${error.code || ''}\n${error.message}`
      );
    } finally {
      setBusy(false);
    }
  };

  // START VOICE RECORDING
  const startRecording = async () => {
    try {
      const permission =
        await AudioModule.requestRecordingPermissionsAsync();

      if (!permission.granted) {
        Alert.alert(
          'ፈቃድ ያስፈልጋል',
          'የማይክሮፎን ፈቃድ ይፍቀዱ።'
        );
        return;
      }

      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true
      });

      await audioRecorder.prepareToRecordAsync();
      audioRecorder.record();

      setRecording(true);

    } catch (error) {
      Alert.alert('Recording Error', error.message);
    }
  };

  // STOP AND SEND VOICE
  const stopRecording = async () => {
    try {
      await audioRecorder.stop();
      setRecording(false);

      const uri = audioRecorder.uri;

      if (!uri) {
        Alert.alert('ስህተት', 'የድምፅ ፋይሉ አልተገኘም።');
        return;
      }

      setBusy(true);

      const url = await uploadFile(uri, 'audio');

      const path = privateUser
        ? getPrivatePath(user.uid, privateUser.uid)
        : 'messages';

      await set(push(ref(db, path)), {
        uid: user.uid,
        name: editName || user.email,
        text: '',
        image: '',
        video: '',
        audio: url,
        sticker: '',
        createdAt: Date.now()
      });

      await setAudioModeAsync({
        allowsRecording: false,
        playsInSilentMode: true
      });

    } catch (error) {
      Alert.alert(
        'Audio Error',
        `${error.code || ''}\n${error.message}`
      );
    } finally {
      setRecording(false);
      setBusy(false);
    }
  };

  // PROFILE PHOTO
  const chooseProfilePhoto = async () => {
    try {
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        Alert.alert('ፈቃድ ያስፈልጋል', 'Gallery ፈቃድ ይፍቀዱ።');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.8
      });

      if (result.canceled || !result.assets?.length) return;

      setBusy(true);

      const url = await uploadFile(
        result.assets[0].uri,
        'profiles'
      );

      await update(ref(db, `users/${user.uid}`), {
        photoURL: url
      });

      setPhotoURL(url);

      Alert.alert('ተሳክቷል', 'የፕሮፋይል ፎቶ ተቀይሯል።');

    } catch (error) {
      Alert.alert(
        'ስህተት',
        `${error.code || ''}\n${error.message}`
      );
    } finally {
      setBusy(false);
    }
  };

  // SAVE PROFILE
  const saveProfile = async () => {
    if (!editName.trim()) {
      Alert.alert('ስህተት', 'ስም ያስገቡ።');
      return;
    }

    try {
      await update(ref(db, `users/${user.uid}`), {
        name: editName.trim()
      });

      setShowProfile(false);

      Alert.alert('ተሳክቷል', 'ፕሮፋይሉ ተቀይሯል።');

    } catch (error) {
      Alert.alert('ስህተት', error.message);
    }
  };

  // DELETE GROUP MESSAGE - ADMIN
  const deleteMessage = id => {
    if (!isAdmin || privateUser) return;

    Alert.alert(
      'መልዕክት ማጥፋት',
      'ይህን መልዕክት ማጥፋት ይፈልጋሉ?',
      [
        { text: 'አይ', style: 'cancel' },
        {
          text: 'አጥፋ',
          style: 'destructive',
          onPress: async () => {
            try {
              await remove(ref(db, `messages/${id}`));
            } catch (error) {
              Alert.alert('ማጥፋት አልተቻለም', error.message);
            }
          }
        }
      ]
    );
  };

  // OPEN PRIVATE CHAT
  const openPrivateChat = member => {
    if (!member?.uid || member.uid === user.uid) return;

    setPrivateUser(member);
    setShowMembers(false);
    setShowProfile(false);
    setShowStickers(false);
  };

  // LOGOUT
  const logout = async () => {
    try {
      await set(ref(db, `presence/${user.uid}`), {
        state: 'offline',
        last_changed: Date.now()
      });

      await signOut(auth);

    } catch (error) {
      Alert.alert('ስህተት', error.message);
    }
  };

  const formatTime = value => {
    if (!value) return '';

    return new Date(value).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  // MESSAGE DISPLAY
  const renderMessage = ({ item }) => {
    const mine = item.uid === user?.uid;

    return (
      <View style={[
        styles.message,
        mine ? styles.myMessage : styles.otherMessage
      ]}>
        <Text style={styles.messageName}>
          {mine ? 'እርስዎ' : item.name || 'Member'}
        </Text>

        {!!item.text && (
          <Text style={styles.messageText}>{item.text}</Text>
        )}

        {!!item.image && (
          <Image
            source={{ uri: item.image }}
            style={styles.messageImage}
            resizeMode="cover"
          />
        )}

        {!!item.video && (
          <VideoMessage uri={item.video} />
        )}

        {!!item.audio && (
          <AudioMessage uri={item.audio} />
        )}

        {!!item.sticker && (
          <Text style={styles.sticker}>{item.sticker}</Text>
        )}

        <View style={styles.messageBottom}>
          <Text style={styles.time}>
            {formatTime(item.createdAt)}
          </Text>

          {isAdmin && !privateUser && (
            <TouchableOpacity
              onPress={() => deleteMessage(item.id)}
            >
              <Text style={styles.deleteText}>ሰርዝ</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  };

  // LOADING
  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#0756A8" />
      </View>
    );
  }

  // LOGIN / REGISTER
  if (!user) {
    return (
      <SafeAreaView style={styles.loginScreen}>
        <StatusBar
          backgroundColor="#0756A8"
          barStyle="light-content"
        />

        <Text style={styles.logo}>TW</Text>
        <Text style={styles.appTitle}>TAKELE WAGAW</Text>
        <Text style={styles.subtitle}>ONLINE GROUP CHAT</Text>

        {register && (
          <TextInput
            style={styles.input}
            placeholder="ሙሉ ስም"
            value={name}
            onChangeText={setName}
          />
        )}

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

        <TouchableOpacity
          style={styles.primaryButton}
          onPress={register ? createAccount : login}
          disabled={busy}
        >
          {busy
            ? <ActivityIndicator color="#fff" />
            : <Text style={styles.buttonText}>
                {register ? 'መመዝገብ' : 'ግባ'}
              </Text>
          }
        </TouchableOpacity>

        <TouchableOpacity onPress={() => setRegister(!register)}>
          <Text style={styles.switchText}>
            {register
              ? 'አካውንት አለህ? ግባ'
              : 'አዲስ አባል ነህ? ተመዝገብ'}
          </Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  const currentMessages = privateUser
    ? privateMessages
    : messages;

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar
        backgroundColor="#0756A8"
        barStyle="light-content"
      />

      {/* HEADER */}
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          {privateUser ? (
            <>
              <Text style={styles.headerTitle}>
                {privateUser.name || 'Member'}
              </Text>
              <Text style={styles.headerSubtitle}>
                {presence[privateUser.uid]?.state === 'online'
                  ? '🟢 Online'
                  : '⚪ Offline'}
              </Text>
            </>
          ) : (
            <>
              <Text style={styles.headerTitle}>TW GROUP CHAT</Text>
              <Text style={styles.headerSubtitle}>
                {members.length} አባላት
              </Text>
            </>
          )}
        </View>

        <View style={styles.headerButtons}>
          {privateUser ? (
            <TouchableOpacity
              onPress={() => setPrivateUser(null)}
            >
              <Text style={styles.headerButton}>←</Text>
            </TouchableOpacity>
          ) : (
            <>
              <TouchableOpacity
                onPress={() => {
                  setShowMembers(!showMembers);
                  setShowProfile(false);
                }}
              >
                <Text style={styles.headerButton}>👥</Text>
              </TouchableOpacity>

              <TouchableOpacity onPress={() => {
                setShowProfile(!showProfile);
                setShowMembers(false);
              }}>
                <Text style={styles.headerButton}>👤</Text>
              </TouchableOpacity>

              <TouchableOpacity onPress={logout}>
                <Text style={styles.headerButton}>↪</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </View>

      {/* PROFILE */}
      {showProfile && !privateUser ? (
        <ScrollView contentContainerStyle={styles.panel}>
          <Text style={styles.panelTitle}>የእኔ ፕሮፋይል</Text>

          <TouchableOpacity onPress={chooseProfilePhoto}>
            {photoURL
              ? <Image
                  source={{ uri: photoURL }}
                  style={styles.profilePhoto}
                />
              : <View style={styles.profilePlaceholder}>
                  <Text style={styles.profilePlaceholderText}>
                    📷
                  </Text>
                </View>
            }
            <Text style={styles.linkText}>ፎቶ ቀይር</Text>
          </TouchableOpacity>

          <TextInput
            style={styles.input}
            placeholder="ስም"
            value={editName}
            onChangeText={setEditName}
          />

          <Text style={styles.emailText}>{user.email}</Text>

          <TouchableOpacity
            style={styles.primaryButton}
            onPress={saveProfile}
          >
            <Text style={styles.buttonText}>አስቀምጥ</Text>
          </TouchableOpacity>
        </ScrollView>

      ) : showMembers && !privateUser ? (
        <View style={styles.panel}>
          <Text style={styles.panelTitle}>የቡድኑ አባላት</Text>

          <Text style={styles.memberHint}>
            አባልን በመጫን Private Chat ይጀምሩ።
          </Text>

          <FlatList
            data={members.filter(item => item.uid !== user.uid)}
            keyExtractor={item => item.uid}
            renderItem={({ item }) => {
              const online =
                presence[item.uid]?.state === 'online';

              return (
                <TouchableOpacity
                  style={styles.memberRow}
                  onPress={() => openPrivateChat(item)}
                >
                  {item.photoURL
                    ? <Image
                        source={{ uri: item.photoURL }}
                        style={styles.memberPhoto}
                      />
                    : <View style={styles.memberPlaceholder}>
                        <Text>👤</Text>
                      </View>
                  }

                  <View style={{ flex: 1 }}>
                    <Text style={styles.memberName}>
                      {item.name || 'Member'}
                      {item.email?.toLowerCase() === ADMIN_EMAIL
                        ? ' (Admin)'
                        : ''}
                    </Text>

                    <Text style={styles.memberStatus}>
                      {online ? '🟢 Online' : '⚪ Offline'}
                    </Text>
                  </View>

                  <Text style={styles.privateIcon}>💬</Text>
                </TouchableOpacity>
              );
            }}
          />
        </View>

      ) : (
        <>
          {/* CHAT MESSAGES */}
          <FlatList
            ref={listRef}
            data={currentMessages}
            keyExtractor={item => item.id}
            renderItem={renderMessage}
            contentContainerStyle={styles.chatList}
            keyboardShouldPersistTaps="handled"
            onContentSizeChange={() =>
              listRef.current?.scrollToEnd({ animated: true })
            }
            ListEmptyComponent={
              <Text style={styles.emptyText}>
                {privateUser
                  ? 'የግል ውይይት ይጀምሩ።'
                  : 'እንኳን ወደ TW Group Chat በደህና መጡ። ውይይት ይጀምሩ!'}
              </Text>
            }
          />

          {/* STICKERS */}
          {showStickers && (
            <View style={styles.stickerPanel}>
              {STICKERS.map(sticker => (
                <TouchableOpacity
                  key={sticker}
                  onPress={() => sendMessage({ sticker })}
                  disabled={busy}
                >
                  <Text style={styles.stickerOption}>
                    {sticker}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          )}

          {busy && (
            <ActivityIndicator
              style={{ margin: 5 }}
              color="#0756A8"
            />
          )}

          {/* MESSAGE COMPOSER */}
          <KeyboardAvoidingView
            style={styles.composerWrapper}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}
          >
            <View style={styles.composer}>

              <TouchableOpacity
                style={styles.toolTouchable}
                onPress={takePhoto}
                disabled={busy}
              >
                <Text style={styles.toolButton}>📷</Text>
              </TouchableOpacity>

              {/* LARGE GALLERY BUTTON */}
              <TouchableOpacity
                style={styles.galleryButton}
                onPress={chooseMedia}
                disabled={busy}
              >
                <Text style={styles.galleryIcon}>🖼️</Text>
                <Text style={styles.galleryLabel}>Gallery</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.toolTouchable}
                onPress={() => setShowStickers(!showStickers)}
              >
                <Text style={styles.toolButton}>😊</Text>
              </TouchableOpacity>

              <TextInput
                style={styles.messageInput}
                placeholder="መልዕክት ይጻፉ..."
                value={text}
                onChangeText={setText}
                multiline
                textAlignVertical="center"
                blurOnSubmit={false}
              />

              <TouchableOpacity
                style={[
                  styles.micButton,
                  recording && styles.recordingButton
                ]}
                onPress={recording ? stopRecording : startRecording}
                disabled={busy}
              >
                <Text style={styles.micText}>
                  {recording ? '⏹' : '🎙️'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.sendButton}
                onPress={() => sendMessage()}
                disabled={busy || !text.trim()}
              >
                <Text style={styles.sendText}>➤</Text>
              </TouchableOpacity>

            </View>
          </KeyboardAvoidingView>
        </>
      )}
    </SafeAreaView>
  );
}

// STYLES
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#EAF1F8'
  },

  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center'
  },

  loginScreen: {
    flex: 1,
    backgroundColor: '#0756A8',
    justifyContent: 'center',
    padding: 25
  },

  logo: {
    fontSize: 55,
    color: '#fff',
    fontWeight: 'bold',
    textAlign: 'center'
  },

  appTitle: {
    color: '#fff',
    fontSize: 25,
    fontWeight: 'bold',
    textAlign: 'center'
  },

  subtitle: {
    color: '#DCEBFF',
    textAlign: 'center',
    marginBottom: 30
  },

  input: {
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 14,
    marginVertical: 8,
    color: '#111'
  },

  primaryButton: {
    backgroundColor: '#0756A8',
    borderRadius: 10,
    padding: 15,
    alignItems: 'center',
    marginVertical: 10
  },

  buttonText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 16
  },

  switchText: {
    color: '#fff',
    textAlign: 'center',
    marginTop: 15
  },

  header: {
    backgroundColor: '#0756A8',
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between'
  },

  headerTitle: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold'
  },

  headerSubtitle: {
    color: '#DCEBFF',
    fontSize: 12
  },

  headerButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 15
  },

  headerButton: {
    fontSize: 25,
    color: '#fff',
    paddingHorizontal: 4
  },

  chatList: {
    padding: 10,
    paddingBottom: 20,
    flexGrow: 1
  },

  message: {
    maxWidth: '85%',
    padding: 11,
    borderRadius: 13,
    marginVertical: 5
  },

  myMessage: {
    alignSelf: 'flex-end',
    backgroundColor: '#D2E8FF'
  },

  otherMessage: {
    alignSelf: 'flex-start',
    backgroundColor: '#fff'
  },

  messageName: {
    fontWeight: 'bold',
    color: '#0756A8',
    marginBottom: 4
  },

  messageText: {
    color: '#111',
    fontSize: 16
  },

  messageImage: {
    width: 220,
    height: 200,
    borderRadius: 10,
    marginTop: 5
  },

  video: {
    width: 230,
    height: 180,
    marginTop: 5,
    borderRadius: 10
  },

  audioButton: {
    backgroundColor: '#0756A8',
    padding: 12,
    borderRadius: 20,
    marginTop: 7,
    minWidth: 175
  },

  audioText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: 'bold',
    textAlign: 'center'
  },

  sticker: {
    fontSize: 48,
    marginVertical: 5
  },

  messageBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 7,
    gap: 15
  },

  time: {
    color: '#687786',
    fontSize: 10
  },

  deleteText: {
    color: '#D22',
    fontSize: 11
  },

  composerWrapper: {
    backgroundColor: '#EAF1F8',
    paddingTop: 5,
    paddingBottom: 12
  },

  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    paddingHorizontal: 5,
    paddingVertical: 12,
    minHeight: 78,
    borderTopWidth: 1,
    borderColor: '#ddd',
    gap: 2
  },

  toolTouchable: {
    width: 32,
    height: 54,
    justifyContent: 'center',
    alignItems: 'center'
  },

  toolButton: {
    fontSize: 25,
    paddingHorizontal: 1,
    color: '#0756A8'
  },

  galleryButton: {
    width: 53,
    height: 58,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#EAF1F8',
    borderRadius: 10,
    marginHorizontal: 1
  },

  galleryIcon: {
    fontSize: 25
  },

  galleryLabel: {
    fontSize: 9,
    color: '#0756A8',
    fontWeight: 'bold'
  },

  messageInput: {
    flex: 1,
    backgroundColor: '#F0F3F7',
    borderRadius: 24,
    paddingHorizontal: 10,
    paddingVertical: 12,
    minHeight: 50,
    maxHeight: 100,
    color: '#111',
    fontSize: 15
  },

  micButton: {
    backgroundColor: '#EAF1F8',
    borderRadius: 28,
    width: 42,
    height: 48,
    justifyContent: 'center',
    alignItems: 'center'
  },

  recordingButton: {
    backgroundColor: '#FFDADA'
  },

  micText: {
    fontSize: 23
  },

  sendButton: {
    backgroundColor: '#0756A8',
    borderRadius: 28,
    width: 43,
    height: 45,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 1
  },

  sendText: {
    color: '#fff',
    fontSize: 23
  },

  stickerPanel: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    backgroundColor: '#fff',
    padding: 10,
    justifyContent: 'space-around'
  },

  stickerOption: {
    fontSize: 30,
    padding: 6
  },

  panel: {
    flex: 1,
    backgroundColor: '#fff',
    padding: 15
  },

  panelTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#0756A8',
    marginBottom: 15
  },

  memberHint: {
    color: '#667',
    marginBottom: 10
  },

  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderColor: '#eee',
    gap: 12
  },

  memberPhoto: {
    width: 45,
    height: 45,
    borderRadius: 25
  },

  memberPlaceholder: {
    width: 45,
    height: 45,
    borderRadius: 25,
    backgroundColor: '#EAF1F8',
    justifyContent: 'center',
    alignItems: 'center'
  },

  memberName: {
    color: '#111',
    fontWeight: 'bold'
  },

  memberStatus: {
    color: '#667',
    fontSize: 12,
    marginTop: 3
  },

  privateIcon: {
    fontSize: 22
  },

  profilePhoto: {
    width: 100,
    height: 100,
    borderRadius: 50,
    alignSelf: 'center',
    margin: 10
  },

  profilePlaceholder: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: '#EAF1F8',
    justifyContent: 'center',
    alignItems: 'center',
    alignSelf: 'center',
    margin: 10
  },

  profilePlaceholderText: {
    fontSize: 35
  },

  linkText: {
    color: '#0756A8',
    textAlign: 'center',
    marginBottom: 15
  },

  emailText: {
    color: '#667',
    marginVertical: 10
  },

  emptyText: {
    textAlign: 'center',
    color: '#667',
    marginTop: 50
  }
});
