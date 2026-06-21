import { useEffect, useRef, useState, useCallback } from 'react';
import {
  View, Text, FlatList, TextInput, TouchableOpacity,
  StyleSheet, Image, KeyboardAvoidingView, Platform,
  ActivityIndicator, Alert,
} from 'react-native';
import { useLocalSearchParams, useNavigation } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';

type Message = {
  id: string;
  sender_id: string;
  content: string | null;
  image_url: string | null;
  created_at: string;
  profiles: { username: string } | null;
};

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function ChatScreen() {
  const { id: chatId } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const navigation = useNavigation();
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [isGroup, setIsGroup] = useState(false);
  const flatRef = useRef<FlatList>(null);

  // Load chat info and set header title
  useEffect(() => {
    const init = async () => {
      const { data: chat } = await supabase
        .from('chats')
        .select('is_group, group_name')
        .eq('id', chatId)
        .single();

      if (!chat) return;
      setIsGroup(chat.is_group);

      if (chat.is_group) {
        navigation.setOptions({ title: chat.group_name ?? 'Group' });
      } else {
        const { data: members } = await supabase
          .from('chat_members')
          .select('user_id, profiles(username)')
          .eq('chat_id', chatId)
          .neq('user_id', user?.id ?? '');
        const name = (members?.[0] as any)?.profiles?.username ?? 'Chat';
        navigation.setOptions({ title: name });
      }
    };
    init();
  }, [chatId, user]);

  const loadMessages = useCallback(async () => {
    const { data } = await supabase
      .from('messages')
      .select('id, sender_id, content, image_url, created_at, profiles(username)')
      .eq('chat_id', chatId)
      .order('created_at', { ascending: true });
    setMessages((data as Message[]) ?? []);
  }, [chatId]);

  useEffect(() => { loadMessages(); }, [loadMessages]);

  // Realtime subscription
  useEffect(() => {
    const channel = supabase
      .channel(`chat-${chatId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `chat_id=eq.${chatId}` },
        (payload) => {
          const msg = payload.new as Message;
          // Fetch sender profile for the incoming message
          supabase
            .from('profiles')
            .select('username')
            .eq('id', msg.sender_id)
            .single()
            .then(({ data: profile }) => {
              setMessages(prev => [...prev, { ...msg, profiles: profile }]);
            });
        }
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [chatId]);

  useEffect(() => {
    if (messages.length > 0) {
      setTimeout(() => flatRef.current?.scrollToEnd({ animated: true }), 100);
    }
  }, [messages]);

  const sendText = async () => {
    const content = text.trim();
    if (!content || !user) return;
    setText('');
    setSending(true);
    await supabase.from('messages').insert({
      chat_id: chatId,
      sender_id: user.id,
      content,
    });
    setSending(false);
  };

  const pickAndSendImage = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission required', 'Allow access to your photo library to send images.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.8,
    });

    if (result.canceled || !result.assets?.[0]) return;

    const asset = result.assets[0];
    const uri = asset.uri;
    const ext = uri.split('.').pop() ?? 'jpg';
    const fileName = `${user?.id}_${Date.now()}.${ext}`;

    setSending(true);
    try {
      const response = await fetch(uri);
      const blob = await response.blob();
      const arrayBuffer = await new Response(blob).arrayBuffer();

      const { error: uploadError } = await supabase.storage
        .from('chat-images')
        .upload(fileName, arrayBuffer, { contentType: asset.mimeType ?? 'image/jpeg' });

      if (uploadError) throw uploadError;

      const { data: urlData } = supabase.storage
        .from('chat-images')
        .getPublicUrl(fileName);

      await supabase.from('messages').insert({
        chat_id: chatId,
        sender_id: user?.id,
        image_url: urlData.publicUrl,
      });
    } catch (e: any) {
      Alert.alert('Upload failed', e.message);
    } finally {
      setSending(false);
    }
  };

  const renderMessage = ({ item, index }: { item: Message; index: number }) => {
    const isMe = item.sender_id === user?.id;
    const prev = messages[index - 1];
    const showSender = isGroup && !isMe && item.sender_id !== prev?.sender_id;
    const showAvatar = !isMe && (index === messages.length - 1 || messages[index + 1]?.sender_id !== item.sender_id);

    return (
      <View style={[styles.msgRow, isMe ? styles.msgRowRight : styles.msgRowLeft]}>
        {!isMe && (
          <View style={[styles.msgAvatar, !showAvatar && styles.msgAvatarHidden]}>
            <Text style={styles.msgAvatarText}>
              {(item.profiles?.username?.[0] ?? '?').toUpperCase()}
            </Text>
          </View>
        )}
        <View style={[styles.msgWrapper, isMe ? styles.msgRight : styles.msgLeft]}>
          {showSender && (
            <Text style={styles.senderName}>{item.profiles?.username}</Text>
          )}
          <View style={[styles.bubble, isMe ? styles.bubbleMe : styles.bubbleThem]}>
            {item.image_url ? (
              <Image source={{ uri: item.image_url }} style={styles.msgImage} resizeMode="cover" />
            ) : (
              <Text style={[styles.msgText, isMe ? styles.msgTextMe : styles.msgTextThem]}>
                {item.content}
              </Text>
            )}
            <Text style={[styles.msgTime, isMe ? styles.msgTimeMe : styles.msgTimeThem]}>
              {formatTime(item.created_at)}
            </Text>
          </View>
        </View>
      </View>
    );
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={90}
    >
      <FlatList
        ref={flatRef}
        data={messages}
        keyExtractor={m => m.id}
        renderItem={renderMessage}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <Text style={styles.emptyText}>No messages yet. Say hello!</Text>
        }
      />

      <View style={styles.inputBar}>
        <TouchableOpacity style={styles.iconBtn} onPress={pickAndSendImage} disabled={sending}>
          <Ionicons name="image-outline" size={24} color="#a78bfa" />
        </TouchableOpacity>

        <TextInput
          style={styles.textInput}
          placeholder="Message…"
          placeholderTextColor="#6b5a8e"
          multiline
          value={text}
          onChangeText={setText}
        />

        <TouchableOpacity style={styles.sendBtn} onPress={sendText} disabled={!text.trim() || sending}>
          {sending
            ? <ActivityIndicator size="small" color="#fff" />
            : <Ionicons name="send" size={16} color="#fff" />
          }
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#120d1e' },
  list: { padding: 12, paddingBottom: 8 },
  msgRow: { flexDirection: 'row', alignItems: 'flex-end', marginVertical: 2 },
  msgRowLeft: { justifyContent: 'flex-start' },
  msgRowRight: { justifyContent: 'flex-end' },
  msgAvatar: {
    width: 28, height: 28, borderRadius: 14, backgroundColor: '#2a1f3d',
    alignItems: 'center', justifyContent: 'center', marginRight: 6,
    borderWidth: 1, borderColor: '#3d2f6b',
  },
  msgAvatarHidden: { opacity: 0 },
  msgAvatarText: { fontSize: 11, fontWeight: '700', color: '#a78bfa' },
  msgWrapper: { maxWidth: '72%' },
  msgLeft: { alignItems: 'flex-start' },
  msgRight: { alignItems: 'flex-end' },
  senderName: { fontSize: 11, color: '#a78bfa', marginBottom: 3, marginLeft: 12, fontWeight: '600' },
  bubble: { borderRadius: 20, overflow: 'hidden' },
  bubbleMe: {
    backgroundColor: '#7c3aed', borderBottomRightRadius: 5,
    paddingHorizontal: 14, paddingTop: 10, paddingBottom: 7,
    shadowColor: '#7c3aed', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.35, shadowRadius: 6, elevation: 4,
  },
  bubbleThem: {
    backgroundColor: '#2a1f3d', borderBottomLeftRadius: 5,
    paddingHorizontal: 14, paddingTop: 10, paddingBottom: 7,
    borderWidth: 1, borderColor: '#3d2f6b',
  },
  msgText: { fontSize: 15, lineHeight: 21 },
  msgTextMe: { color: '#fff' },
  msgTextThem: { color: '#d4c5f5' },
  msgTime: { fontSize: 10, marginTop: 4, alignSelf: 'flex-end' },
  msgTimeMe: { color: 'rgba(255,255,255,0.55)' },
  msgTimeThem: { color: '#8b7aaa' },
  msgImage: { width: 210, height: 210, borderRadius: 14 },
  emptyText: { textAlign: 'center', color: '#8b7aaa', marginTop: 60, fontSize: 14 },
  inputBar: {
    flexDirection: 'row', alignItems: 'flex-end',
    backgroundColor: '#1e1530', paddingHorizontal: 10, paddingVertical: 10,
    borderTopWidth: 1, borderTopColor: '#2a1f3d',
  },
  iconBtn: { padding: 6, marginRight: 4 },
  textInput: {
    flex: 1, backgroundColor: '#2a1f3d', borderRadius: 22,
    paddingHorizontal: 16, paddingVertical: Platform.OS === 'ios' ? 10 : 8,
    fontSize: 15, color: '#d4c5f5', maxHeight: 100,
    borderWidth: 1, borderColor: '#3d2f6b',
  },
  sendBtn: {
    backgroundColor: '#7c3aed', width: 38, height: 38,
    borderRadius: 19, alignItems: 'center', justifyContent: 'center',
    marginLeft: 8,
    shadowColor: '#7c3aed', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.5, shadowRadius: 6, elevation: 4,
  },
});
