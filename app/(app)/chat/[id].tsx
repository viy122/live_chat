import { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import {
  View, Text, FlatList, TextInput, TouchableOpacity,
  StyleSheet, Image, KeyboardAvoidingView, Platform,
  ActivityIndicator, Alert, Modal, Pressable,
} from 'react-native';
import { useLocalSearchParams, useNavigation } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';

const REACTION_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '😡'];

type ReactionRow = { emoji: string; user_id: string };

type ReplyPreview = {
  id: string;
  content: string | null;
  image_url: string | null;
  profiles: { username: string } | null;
};

type Message = {
  id: string;
  sender_id: string;
  content: string | null;
  image_url: string | null;
  created_at: string;
  reply_to_id: string | null;
  reply_to: ReplyPreview | null;
  profiles: { username: string; avatar_url: string | null } | null;
  reactions: ReactionRow[];
};

type Reader = { userId: string; username: string; avatarUrl: string | null };

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

type ReactionGroup = { emoji: string; count: number; reacted: boolean };

function ReactionBadge({ reactions, isMe, onPress }: { reactions: ReactionGroup[]; isMe: boolean; onPress: () => void }) {
  const totalCount = reactions.reduce((s, r) => s + r.count, 0);
  return (
    <TouchableOpacity
      style={[styles.reactionBadge, isMe ? styles.reactionBadgeLeft : styles.reactionBadgeRight]}
      onPress={onPress}
      activeOpacity={0.7}
    >
      <Text style={styles.reactionBadgeEmoji}>{reactions.slice(0, 3).map(r => r.emoji).join('')}</Text>
      {totalCount > 1 && <Text style={styles.reactionBadgeCount}>{totalCount}</Text>}
    </TouchableOpacity>
  );
}

function AvatarCircle({ username, avatarUrl, size = 28 }: { username: string; avatarUrl?: string | null; size?: number }) {
  if (avatarUrl) {
    return <Image source={{ uri: avatarUrl }} style={{ width: size, height: size, borderRadius: size / 2 }} />;
  }
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: '#3A3A3C', alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontSize: size * 0.4, fontWeight: '700', color: '#fff' }}>{(username[0] ?? '?').toUpperCase()}</Text>
    </View>
  );
}

export default function ChatScreen() {
  const { id: chatId } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const navigation = useNavigation();

  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [isGroup, setIsGroup] = useState(false);
  const [chatName, setChatName] = useState('');
  const [myUsername, setMyUsername] = useState('');
  const [myAvatarUrl, setMyAvatarUrl] = useState<string | null>(null);
  const [otherAvatarUrl, setOtherAvatarUrl] = useState<string | null>(null);
  const [typingUsers, setTypingUsers] = useState<string[]>([]);
  const [selectedMsg, setSelectedMsg] = useState<Message | null>(null);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [readsMap, setReadsMap] = useState<Record<string, Reader[]>>({});
  const [loadingMsgs, setLoadingMsgs] = useState(true);

  const flatRef = useRef<FlatList>(null);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const stopTypingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const typingClearTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  // Stable ref so realtime effect doesn't recreate channel when messages change
  const loadReadsRef = useRef<() => void>(() => {});

  // Current user's profile (avatar_url only available after running updates_schema.sql)
  useEffect(() => {
    if (!user) return;
    supabase.from('profiles').select('username, avatar_url').eq('id', user.id).single()
      .then(({ data, error }) => {
        if (data) {
          setMyUsername((data as any).username ?? '');
          setMyAvatarUrl((data as any).avatar_url ?? null);
        } else if (error) {
          // Fallback if avatar_url column doesn't exist yet
          supabase.from('profiles').select('username').eq('id', user.id).single()
            .then(({ data: d }) => { if (d) setMyUsername((d as any).username ?? ''); });
        }
      });
  }, [user]);

  // Chat info + header
  useEffect(() => {
    const init = async () => {
      const { data: chat } = await supabase
        .from('chats').select('is_group, group_name').eq('id', chatId).single();
      if (!chat) return;
      setIsGroup(chat.is_group);

      let name = '';
      let avatarUrl: string | null = null;
      if (chat.is_group) {
        name = chat.group_name ?? 'Group';
      } else {
        const { data: members } = await supabase
          .from('chat_members')
          .select('user_id')
          .eq('chat_id', chatId)
          .neq('user_id', user?.id ?? '');
        const otherId = (members?.[0] as any)?.user_id ?? null;
        if (otherId) {
          const { data: profile } = await supabase
            .from('profiles').select('username, avatar_url')
            .eq('id', otherId).single();
          if (profile) {
            name = (profile as any).username ?? 'Chat';
            avatarUrl = (profile as any).avatar_url ?? null;
            setOtherAvatarUrl(avatarUrl);
          } else {
            // avatar_url column may not exist yet — fall back
            const { data: p2 } = await supabase
              .from('profiles').select('username')
              .eq('id', otherId).single();
            name = (p2 as any)?.username ?? 'Chat';
          }
        }
      }
      setChatName(name);
      navigation.setOptions({
        headerTitle: () => (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <AvatarCircle username={name || '?'} avatarUrl={avatarUrl} size={36} />
            <View>
              <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 16 }}>{name}</Text>
              <Text style={{ color: '#31A24C', fontSize: 12 }}>Active now</Text>
            </View>
          </View>
        ),
      });
    };
    init();
  }, [chatId, user]);

  const loadMessages = useCallback(async () => {
    if (!chatId) return;

    // Query 1: raw messages — no FK joins, cannot fail due to missing columns
    const { data: rawMsgs, error: msgsErr } = await supabase
      .from('messages')
      .select('id, sender_id, content, image_url, created_at')
      .eq('chat_id', chatId)
      .order('created_at', { ascending: true });

    if (msgsErr) {
      console.error('[chat] messages query failed:', msgsErr.message, msgsErr.code);
      setLoadingMsgs(false);
      return;
    }

    let msgs: any[] = rawMsgs ?? [];
    if (!msgs.length) { setMessages([]); setLoadingMsgs(false); return; }

    // Query 2: reply_to_id (only exists after running updates_schema.sql — null if missing)
    const { data: replyData } = await supabase
      .from('messages')
      .select('id, reply_to_id')
      .eq('chat_id', chatId);
    const replyMap = new Map((replyData ?? []).map((m: any) => [m.id, m.reply_to_id ?? null]));

    // Query 3: profiles for senders — separate flat query, not an FK join
    const senderIds = [...new Set(msgs.map((m: any) => m.sender_id).filter(Boolean))];
    let profileMap = new Map<string, { username: string; avatar_url: string | null }>();
    if (senderIds.length) {
      // Try with avatar_url first, fall back if column doesn't exist yet
      const { data: pd } = await supabase
        .from('profiles').select('id, username, avatar_url').in('id', senderIds);
      if (pd) {
        profileMap = new Map(pd.map((p: any) => [p.id, { username: p.username ?? '?', avatar_url: p.avatar_url ?? null }]));
      } else {
        const { data: pd2 } = await supabase
          .from('profiles').select('id, username').in('id', senderIds);
        profileMap = new Map((pd2 ?? []).map((p: any) => [p.id, { username: p.username ?? '?', avatar_url: null }]));
      }
    }

    // Merge reply_to_id + profiles into messages
    msgs = msgs.map((m: any) => ({
      ...m,
      reply_to_id: replyMap.get(m.id) ?? null,
      profiles: profileMap.get(m.sender_id) ?? { username: '?', avatar_url: null },
    }));

    // Compute reply_to object from within the loaded array
    const byId = new Map(msgs.map((m: any) => [m.id, m]));
    msgs = msgs.map((m: any) => ({
      ...m,
      reply_to: m.reply_to_id ? (byId.get(m.reply_to_id) ?? null) : null,
    }));

    // Query 4: reactions (skip if table not created yet)
    const { data: reactData, error: reactErr } = await supabase
      .from('reactions')
      .select('message_id, emoji, user_id')
      .in('message_id', msgs.map((m: any) => m.id));
    if (reactErr) console.warn('[chat] reactions (run reactions_schema.sql):', reactErr.message);

    const reactMap: Record<string, ReactionRow[]> = {};
    (reactData ?? []).forEach((r: any) => {
      if (!reactMap[r.message_id]) reactMap[r.message_id] = [];
      reactMap[r.message_id].push({ emoji: r.emoji, user_id: r.user_id });
    });

    setMessages(msgs.map((m: any) => ({ ...m, reactions: reactMap[m.id] ?? [] })));
    setLoadingMsgs(false);
  }, [chatId]);

  useEffect(() => { loadMessages(); }, [loadMessages]);

  // Load read receipts for my sent messages
  const loadReads = useCallback(async () => {
    if (!user || !messages.length) return;
    const myMsgIds = messages.filter(m => m.sender_id === user.id).map(m => m.id);
    if (!myMsgIds.length) return;

    const { data: reads } = await supabase
      .from('message_reads')
      .select('message_id, user_id')
      .in('message_id', myMsgIds)
      .neq('user_id', user.id);

    if (!reads?.length) { setReadsMap({}); return; }

    // Fetch profiles separately
    const readerIds = [...new Set(reads.map((r: any) => r.user_id))];
    const { data: pd } = await supabase
      .from('profiles').select('id, username, avatar_url').in('id', readerIds);
    const pmap = new Map((pd ?? []).map((p: any) => [p.id, p]));

    const map: Record<string, Reader[]> = {};
    reads.forEach((r: any) => {
      if (!map[r.message_id]) map[r.message_id] = [];
      const p = pmap.get(r.user_id);
      map[r.message_id].push({
        userId: r.user_id,
        username: p?.username ?? '?',
        avatarUrl: p?.avatar_url ?? null,
      });
    });
    setReadsMap(map);
  }, [messages, user]);

  useEffect(() => { loadReadsRef.current = loadReads; }, [loadReads]);
  useEffect(() => { loadReads(); }, [loadReads]);

  // Mark messages sent by others as read
  const markAsRead = useCallback(async () => {
    if (!user || !messages.length) return;
    const unread = messages.filter(m => m.sender_id !== user.id);
    if (!unread.length) return;
    await supabase.from('message_reads').upsert(
      unread.map(m => ({ message_id: m.id, user_id: user.id })),
      { onConflict: 'message_id,user_id', ignoreDuplicates: true }
    );
  }, [messages, user]);

  useEffect(() => { markAsRead(); }, [markAsRead]);

  // Compute "Seen" avatars: for each reader, find the last message I sent they've read
  const seenAvatars = useMemo((): Record<string, Reader[]> => {
    if (!user) return {};
    const latestPerReader: Record<string, { idx: number; msgId: string; reader: Reader }> = {};

    messages.forEach((msg, idx) => {
      if (msg.sender_id !== user.id) return;
      (readsMap[msg.id] ?? []).forEach(reader => {
        if (!latestPerReader[reader.userId] || latestPerReader[reader.userId].idx < idx) {
          latestPerReader[reader.userId] = { idx, msgId: msg.id, reader };
        }
      });
    });

    const result: Record<string, Reader[]> = {};
    Object.values(latestPerReader).forEach(({ msgId, reader }) => {
      if (!result[msgId]) result[msgId] = [];
      result[msgId].push(reader);
    });
    return result;
  }, [messages, readsMap, user]);

  // Realtime
  useEffect(() => {
    const channel = supabase.channel(`chat-${chatId}`, {
      config: { broadcast: { self: false } },
    });
    channelRef.current = channel;

    channel
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `chat_id=eq.${chatId}` },
        (payload) => {
          const msg = payload.new as any;
          // Reload all messages so reply_to, reactions, etc. are all consistent
          loadMessages();
        })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'messages' },
        (payload) => {
          setMessages(prev => prev.filter(m => m.id !== (payload.old as any).id));
        })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'reactions' }, () => loadMessages())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'message_reads' }, () => loadReadsRef.current())
      .on('broadcast', { event: 'typing' }, ({ payload }) => {
        if (payload.user_id === user?.id) return;
        const uname: string = payload.username;
        setTypingUsers(prev => prev.includes(uname) ? prev : [...prev, uname]);
        if (typingClearTimers.current[uname]) clearTimeout(typingClearTimers.current[uname]);
        typingClearTimers.current[uname] = setTimeout(() => {
          setTypingUsers(prev => prev.filter(u => u !== uname));
        }, 3000);
      })
      .on('broadcast', { event: 'stop_typing' }, ({ payload }) => {
        if (payload.user_id === user?.id) return;
        const uname: string = payload.username;
        if (typingClearTimers.current[uname]) clearTimeout(typingClearTimers.current[uname]);
        setTypingUsers(prev => prev.filter(u => u !== uname));
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); channelRef.current = null; };
  }, [chatId, user, loadMessages]);

  useEffect(() => {
    if (messages.length > 0) {
      setTimeout(() => flatRef.current?.scrollToEnd({ animated: true }), 100);
    }
  }, [messages]);

  // Typing broadcast
  const handleTextChange = (t: string) => {
    setText(t);
    if (!channelRef.current || !myUsername || !user) return;
    if (t.length > 0) {
      channelRef.current.send({ type: 'broadcast', event: 'typing', payload: { user_id: user.id, username: myUsername } });
      if (stopTypingTimer.current) clearTimeout(stopTypingTimer.current);
      stopTypingTimer.current = setTimeout(() => {
        channelRef.current?.send({ type: 'broadcast', event: 'stop_typing', payload: { user_id: user.id, username: myUsername } });
      }, 2500);
    } else {
      if (stopTypingTimer.current) clearTimeout(stopTypingTimer.current);
      channelRef.current.send({ type: 'broadcast', event: 'stop_typing', payload: { user_id: user.id, username: myUsername } });
    }
  };

  const sendText = async () => {
    const content = text.trim();
    if (!content || !user) return;
    const replyId = replyTo?.id ?? null;
    setText('');
    setReplyTo(null);
    channelRef.current?.send({ type: 'broadcast', event: 'stop_typing', payload: { user_id: user.id, username: myUsername } });
    setSending(true);
    await supabase.from('messages').insert({ chat_id: chatId, sender_id: user.id, content, reply_to_id: replyId });
    setSending(false);
  };

  const sendLike = async () => {
    if (!user) return;
    setSending(true);
    await supabase.from('messages').insert({ chat_id: chatId, sender_id: user.id, content: '👍' });
    setSending(false);
  };

  const pickAndSendImage = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) { Alert.alert('Permission required', 'Allow access to your photo library.'); return; }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (result.canceled || !result.assets?.[0]) return;

    const asset = result.assets[0];
    const ext = asset.uri.split('.').pop() ?? 'jpg';
    const fileName = `${user?.id}_${Date.now()}.${ext}`;
    setSending(true);
    try {
      const response = await fetch(asset.uri);
      const blob = await response.blob();
      const arrayBuffer = await new Response(blob).arrayBuffer();
      const { error: uploadError } = await supabase.storage.from('chat-images').upload(fileName, arrayBuffer, { contentType: asset.mimeType ?? 'image/jpeg' });
      if (uploadError) throw uploadError;
      const { data: urlData } = supabase.storage.from('chat-images').getPublicUrl(fileName);
      await supabase.from('messages').insert({ chat_id: chatId, sender_id: user?.id, image_url: urlData.publicUrl });
    } catch (e: any) {
      Alert.alert('Upload failed', e.message);
    } finally { setSending(false); }
  };

  const toggleReaction = async (messageId: string, emoji: string) => {
    if (!user) return;
    setSelectedMsg(null);
    const msg = messages.find(m => m.id === messageId);
    const existing = msg?.reactions.find(r => r.user_id === user.id);
    if (existing?.emoji === emoji) {
      await supabase.from('reactions').delete().eq('message_id', messageId).eq('user_id', user.id);
    } else {
      await supabase.from('reactions').upsert({ message_id: messageId, user_id: user.id, emoji }, { onConflict: 'message_id,user_id' });
    }
  };

  const unsendMessage = async (msgId: string) => {
    setSelectedMsg(null);
    await supabase.from('messages').delete().eq('id', msgId);
  };

  const getReactions = (msg: Message) => {
    const grouped: Record<string, { count: number; reacted: boolean }> = {};
    msg.reactions.forEach(r => {
      if (!grouped[r.emoji]) grouped[r.emoji] = { count: 0, reacted: false };
      grouped[r.emoji].count++;
      if (r.user_id === user?.id) grouped[r.emoji].reacted = true;
    });
    return Object.entries(grouped).map(([emoji, d]) => ({ emoji, ...d }));
  };

  const renderMessage = ({ item, index }: { item: Message; index: number }) => {
    const isMe = item.sender_id === user?.id;
    const prev = messages[index - 1];
    const next = messages[index + 1];
    const showSender = isGroup && !isMe && item.sender_id !== prev?.sender_id;
    const showAvatar = !isMe && (!next || next.sender_id !== item.sender_id);
    const isFirst = !prev || prev.sender_id !== item.sender_id;
    const isLast = !next || next.sender_id !== item.sender_id;
    const reactions = getReactions(item);
    const seenBy = seenAvatars[item.id] ?? [];

    const reactionBtn = (
      <TouchableOpacity style={styles.reactBtn} onPress={() => setSelectedMsg(item)} activeOpacity={0.6}>
        <Ionicons name="happy-outline" size={20} color="#6E6E73" />
      </TouchableOpacity>
    );

    return (
      <View style={[styles.msgRow, isMe ? styles.msgRowRight : styles.msgRowLeft]}>
        {!isMe && (
          <View style={[styles.msgAvatar, !showAvatar && styles.msgAvatarHidden]}>
            <AvatarCircle username={item.profiles?.username ?? '?'} avatarUrl={item.profiles?.avatar_url} size={28} />
          </View>
        )}

        {isMe && reactionBtn}

        <View style={[styles.msgWrapper, isMe ? styles.msgRight : styles.msgLeft]}>
          {showSender && <Text style={styles.senderName}>{item.profiles?.username}</Text>}

          {/* Reply quote */}
          {item.reply_to && (
            <View style={[styles.replyQuote, isMe ? styles.replyQuoteMe : styles.replyQuoteThem]}>
              <Text style={styles.replyQuoteAuthor}>{item.reply_to.profiles?.username ?? 'Unknown'}</Text>
              <Text style={styles.replyQuoteText} numberOfLines={1}>
                {item.reply_to.image_url ? '📷 Photo' : (item.reply_to.content ?? '')}
              </Text>
            </View>
          )}

          <TouchableOpacity onLongPress={() => setSelectedMsg(item)} delayLongPress={350} activeOpacity={0.85}>
            <View style={[
              styles.bubble,
              isMe ? styles.bubbleMe : styles.bubbleThem,
              isMe && isFirst && { borderTopRightRadius: 18 },
              isMe && isLast && { borderBottomRightRadius: 4 },
              !isMe && isFirst && { borderTopLeftRadius: 18 },
              !isMe && isLast && { borderBottomLeftRadius: 4 },
              reactions.length > 0 && { marginBottom: 2 },
            ]}>
              {item.image_url ? (
                <Image source={{ uri: item.image_url }} style={styles.msgImage} resizeMode="cover" />
              ) : (
                <Text style={[styles.msgText, isMe ? styles.msgTextMe : styles.msgTextThem]}>{item.content}</Text>
              )}
            </View>
          </TouchableOpacity>

          {/* Overlapping reaction badge */}
          {reactions.length > 0 && (
            <ReactionBadge
              reactions={reactions}
              isMe={isMe}
              onPress={() => setSelectedMsg(item)}
            />
          )}

          {isLast && (
            <Text style={[styles.msgTime, isMe ? styles.msgTimeMe : styles.msgTimeThem, reactions.length > 0 && { marginTop: 6 }]}>
              {formatTime(item.created_at)}
            </Text>
          )}

          {/* Seen avatars */}
          {isMe && seenBy.length > 0 && (
            <View style={styles.seenRow}>
              {seenBy.map(r => (
                <AvatarCircle key={r.userId} username={r.username} avatarUrl={r.avatarUrl} size={14} />
              ))}
            </View>
          )}
        </View>

        {!isMe && reactionBtn}
      </View>
    );
  };

  const hasText = text.trim().length > 0;
  const typingLabel = typingUsers.length === 1
    ? `${typingUsers[0]} is typing...`
    : typingUsers.length > 1 ? `${typingUsers.slice(0, 2).join(', ')} are typing...` : '';

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>

      {/* Action menu modal (long press / reaction btn) */}
      <Modal visible={selectedMsg !== null} transparent animationType="slide" onRequestClose={() => setSelectedMsg(null)}>
        <Pressable style={styles.menuOverlay} onPress={() => setSelectedMsg(null)}>
          <View style={styles.menuSheet}>
            {/* Emoji reaction row */}
            <View style={styles.menuEmojiRow}>
              {REACTION_EMOJIS.map(emoji => {
                const reacted = selectedMsg?.reactions.some(r => r.emoji === emoji && r.user_id === user?.id);
                return (
                  <TouchableOpacity
                    key={emoji}
                    style={[styles.menuEmoji, reacted && styles.menuEmojiActive]}
                    onPress={() => selectedMsg && toggleReaction(selectedMsg.id, emoji)}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.menuEmojiText}>{emoji}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.menuDivider} />

            {/* Reply */}
            <TouchableOpacity style={styles.menuAction} onPress={() => { setReplyTo(selectedMsg); setSelectedMsg(null); }} activeOpacity={0.7}>
              <Ionicons name="return-down-back-outline" size={20} color="#FFFFFF" style={styles.menuActionIcon} />
              <Text style={styles.menuActionText}>Reply</Text>
            </TouchableOpacity>

            {/* Unsend — only for own messages */}
            {selectedMsg?.sender_id === user?.id && (
              <TouchableOpacity
                style={styles.menuAction}
                onPress={() => Alert.alert('Unsend message?', 'This will remove it for everyone.', [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Unsend', style: 'destructive', onPress: () => selectedMsg && unsendMessage(selectedMsg.id) },
                ])}
                activeOpacity={0.7}
              >
                <Ionicons name="trash-outline" size={20} color="#FF453A" style={styles.menuActionIcon} />
                <Text style={[styles.menuActionText, { color: '#FF453A' }]}>Unsend</Text>
              </TouchableOpacity>
            )}
          </View>
        </Pressable>
      </Modal>

      {loadingMsgs ? (
        <ActivityIndicator style={{ flex: 1 }} color="#0084FF" />
      ) : (
        <FlatList
          ref={flatRef}
          data={messages}
          keyExtractor={m => m.id}
          renderItem={renderMessage}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <View style={styles.emptyWrap}>
              <Text style={styles.emptyText}>Say hello to {chatName || 'your chat'}! 👋</Text>
            </View>
          }
        />
      )}

      {/* Typing indicator */}
      {typingUsers.length > 0 && (
        <View style={styles.typingBar}>
          <View style={styles.typingBubble}><Text style={styles.typingDots}>•••</Text></View>
          <Text style={styles.typingLabel}>{typingLabel}</Text>
        </View>
      )}

      {/* Reply preview bar */}
      {replyTo && (
        <View style={styles.replyBar}>
          <View style={styles.replyBarContent}>
            <Text style={styles.replyBarAuthor}>{replyTo.profiles?.username ?? 'Unknown'}</Text>
            <Text style={styles.replyBarText} numberOfLines={1}>
              {replyTo.image_url ? '📷 Photo' : (replyTo.content ?? '')}
            </Text>
          </View>
          <TouchableOpacity onPress={() => setReplyTo(null)} style={styles.replyBarClose}>
            <Ionicons name="close" size={18} color="#A0A0A5" />
          </TouchableOpacity>
        </View>
      )}

      {/* Input bar */}
      <View style={styles.inputBar}>
        <TouchableOpacity style={styles.iconBtn} onPress={pickAndSendImage} disabled={sending}>
          <Ionicons name="image-outline" size={26} color="#0084FF" />
        </TouchableOpacity>
        <View style={styles.textInputWrap}>
          <TextInput
            style={styles.textInput}
            placeholder="Aa"
            placeholderTextColor="#6E6E73"
            multiline
            value={text}
            onChangeText={handleTextChange}
          />
          <TouchableOpacity style={styles.emojiBtn}>
            <MaterialCommunityIcons name="sticker-emoji" size={20} color="#6E6E73" />
          </TouchableOpacity>
        </View>
        {sending ? (
          <ActivityIndicator size="small" color="#0084FF" style={styles.iconBtn} />
        ) : hasText ? (
          <TouchableOpacity style={styles.sendBtn} onPress={sendText}>
            <Ionicons name="send" size={18} color="#fff" />
          </TouchableOpacity>
        ) : (
          <TouchableOpacity style={styles.iconBtn} onPress={sendLike}>
            <Ionicons name="thumbs-up" size={26} color="#0084FF" />
          </TouchableOpacity>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#1A1A1A' },
  list: { paddingHorizontal: 12, paddingVertical: 8, paddingBottom: 4 },

  msgRow: { flexDirection: 'row', alignItems: 'flex-end', marginVertical: 1 },
  msgRowLeft: { justifyContent: 'flex-start' },
  msgRowRight: { justifyContent: 'flex-end' },
  msgAvatar: { marginRight: 6 },
  msgAvatarHidden: { opacity: 0 },
  msgWrapper: { maxWidth: '75%' },
  msgLeft: { alignItems: 'flex-start' },
  msgRight: { alignItems: 'flex-end' },
  senderName: { fontSize: 11, color: '#A0A0A5', marginBottom: 2, marginLeft: 12 },

  // Reply quote inside bubble
  replyQuote: {
    borderLeftWidth: 3, paddingLeft: 8, paddingVertical: 4,
    marginBottom: 4, borderRadius: 4, backgroundColor: 'rgba(0,0,0,0.2)',
  },
  replyQuoteMe: { borderLeftColor: 'rgba(255,255,255,0.5)' },
  replyQuoteThem: { borderLeftColor: '#0084FF' },
  replyQuoteAuthor: { fontSize: 11, fontWeight: '700', color: '#FFFFFF', marginBottom: 1 },
  replyQuoteText: { fontSize: 12, color: 'rgba(255,255,255,0.7)' },

  bubble: { borderRadius: 18, paddingHorizontal: 14, paddingVertical: 9, overflow: 'hidden' },
  bubbleMe: { backgroundColor: '#0084FF', borderBottomRightRadius: 4 },
  bubbleThem: { backgroundColor: '#3A3A3C', borderBottomLeftRadius: 4 },
  msgText: { fontSize: 15, lineHeight: 21 },
  msgTextMe: { color: '#FFFFFF' },
  msgTextThem: { color: '#FFFFFF' },
  msgTime: { fontSize: 10, marginTop: 3, marginHorizontal: 4 },
  msgTimeMe: { color: '#6E6E73', alignSelf: 'flex-end' },
  msgTimeThem: { color: '#6E6E73', alignSelf: 'flex-start' },
  msgImage: { width: 210, height: 210, borderRadius: 14 },

  // Seen row
  seenRow: { flexDirection: 'row', gap: 2, marginTop: 3, alignSelf: 'flex-end', marginRight: 4 },

  // Side reaction button
  reactBtn: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-end', marginHorizontal: 4, marginBottom: 2 },

  // Overlapping reaction badge
  reactionBadge: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#2C2C2E', borderRadius: 12,
    paddingHorizontal: 6, paddingVertical: 3,
    borderWidth: 2, borderColor: '#1A1A1A',
    marginTop: -10, zIndex: 1,
  },
  reactionBadgeLeft: { alignSelf: 'flex-start', marginLeft: 10 },
  reactionBadgeRight: { alignSelf: 'flex-end', marginRight: 10 },
  reactionBadgeEmoji: { fontSize: 13 },
  reactionBadgeCount: { fontSize: 11, color: '#FFFFFF', marginLeft: 3, fontWeight: '600' },

  // Typing
  typingBar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 5 },
  typingBubble: { width: 44, height: 28, borderRadius: 14, backgroundColor: '#3A3A3C', alignItems: 'center', justifyContent: 'center', marginRight: 8 },
  typingDots: { color: '#A0A0A5', fontSize: 14, letterSpacing: 2, lineHeight: 18 },
  typingLabel: { color: '#A0A0A5', fontSize: 12 },

  // Reply bar above input
  replyBar: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#242526', borderTopWidth: 1, borderTopColor: '#3A3A3C',
    paddingHorizontal: 14, paddingVertical: 8,
  },
  replyBarContent: { flex: 1, borderLeftWidth: 3, borderLeftColor: '#0084FF', paddingLeft: 10 },
  replyBarAuthor: { fontSize: 12, fontWeight: '700', color: '#0084FF', marginBottom: 1 },
  replyBarText: { fontSize: 12, color: '#A0A0A5' },
  replyBarClose: { padding: 6 },

  emptyWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 80 },
  emptyText: { textAlign: 'center', color: '#6E6E73', fontSize: 14 },

  // Input bar
  inputBar: {
    flexDirection: 'row', alignItems: 'flex-end',
    backgroundColor: '#242526', paddingHorizontal: 8, paddingVertical: 8,
    borderTopWidth: 1, borderTopColor: '#3A3A3C',
  },
  iconBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  textInputWrap: {
    flex: 1, flexDirection: 'row', alignItems: 'flex-end',
    backgroundColor: '#3A3A3C', borderRadius: 22,
    marginHorizontal: 6, paddingLeft: 14, paddingRight: 6,
    paddingVertical: Platform.OS === 'ios' ? 8 : 2, maxHeight: 110,
  },
  textInput: { flex: 1, fontSize: 15, color: '#FFFFFF', maxHeight: 100, paddingVertical: Platform.OS === 'ios' ? 2 : 6 },
  emojiBtn: { padding: 6, justifyContent: 'flex-end' },
  sendBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#0084FF', alignItems: 'center', justifyContent: 'center', marginLeft: 2 },

  // Action menu (bottom sheet)
  menuOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' },
  menuSheet: {
    backgroundColor: '#242526', borderTopLeftRadius: 20, borderTopRightRadius: 20,
    paddingBottom: Platform.OS === 'ios' ? 34 : 16, paddingTop: 8,
  },
  menuEmojiRow: { flexDirection: 'row', justifyContent: 'space-around', paddingHorizontal: 12, paddingVertical: 12 },
  menuEmoji: { width: 50, height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center' },
  menuEmojiActive: { backgroundColor: 'rgba(0,132,255,0.2)', borderWidth: 2, borderColor: '#0084FF' },
  menuEmojiText: { fontSize: 30 },
  menuDivider: { height: 1, backgroundColor: '#3A3A3C', marginHorizontal: 16, marginBottom: 6 },
  menuAction: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 14 },
  menuActionIcon: { marginRight: 16 },
  menuActionText: { fontSize: 16, color: '#FFFFFF' },
});
