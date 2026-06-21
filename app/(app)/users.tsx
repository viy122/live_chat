import { useEffect, useState } from 'react';
import {
  View, Text, FlatList, TouchableOpacity,
  StyleSheet, ActivityIndicator, Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { Ionicons } from '@expo/vector-icons';
import { generateId } from '@/lib/uuid';

type Profile = { id: string; username: string };

export default function UsersScreen() {
  const { user } = useAuth();
  const router = useRouter();
  const [users, setUsers] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      const { data } = await supabase
        .from('profiles')
        .select('id, username')
        .neq('id', user?.id ?? '')
        .order('username');
      setUsers(data ?? []);
      setLoading(false);
    };
    load();
  }, [user]);

  const startChat = async (otherId: string) => {
    if (!user) return;

    // Check if a 1-on-1 chat already exists
    const { data: myChats } = await supabase
      .from('chat_members')
      .select('chat_id')
      .eq('user_id', user.id);

    const myIds = myChats?.map(r => r.chat_id) ?? [];

    if (myIds.length > 0) {
      const { data: shared } = await supabase
        .from('chat_members')
        .select('chat_id')
        .eq('user_id', otherId)
        .in('chat_id', myIds);

      for (const row of shared ?? []) {
        const { data: chat } = await supabase
          .from('chats')
          .select('id, is_group')
          .eq('id', row.chat_id)
          .eq('is_group', false)
          .single();
        if (chat) {
          router.replace({ pathname: '/(app)/chat/[id]', params: { id: chat.id } });
          return;
        }
      }
    }

    // Create new chat — generate ID client-side to avoid RLS SELECT blocking RETURNING
    const chatId = generateId();
    const { error } = await supabase
      .from('chats')
      .insert({ id: chatId, is_group: false });
    if (error) { Alert.alert('Error', 'Could not start chat'); return; }

    await supabase.from('chat_members').insert([
      { chat_id: chatId, user_id: user.id },
      { chat_id: chatId, user_id: otherId },
    ]);

    router.replace({ pathname: '/(app)/chat/[id]', params: { id: chatId } });
  };

  if (loading) return <ActivityIndicator style={{ flex: 1, backgroundColor: '#120d1e' }} color="#a78bfa" />;

  return (
    <View style={styles.container}>
      <TouchableOpacity style={styles.groupBtn} onPress={() => router.push('/(app)/new-group')}>
        <View style={styles.groupIcon}>
          <Ionicons name="people" size={22} color="#a78bfa" />
        </View>
        <Text style={styles.groupText}>Create Group Chat</Text>
        <Ionicons name="chevron-forward" size={18} color="#3d2f6b" />
      </TouchableOpacity>

      <View style={styles.separator} />
      <Text style={styles.sectionLabel}>PEOPLE</Text>

      <FlatList
        data={users}
        keyExtractor={u => u.id}
        renderItem={({ item }) => (
          <TouchableOpacity style={styles.row} onPress={() => startChat(item.id)}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{item.username[0].toUpperCase()}</Text>
            </View>
            <Text style={styles.username}>{item.username}</Text>
          </TouchableOpacity>
        )}
        ItemSeparatorComponent={() => <View style={styles.divider} />}
        ListEmptyComponent={<Text style={styles.empty}>No other users found.</Text>}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#120d1e' },
  groupBtn: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 16, paddingVertical: 15,
  },
  groupIcon: {
    width: 46, height: 46, borderRadius: 23,
    backgroundColor: '#2a1f3d', alignItems: 'center',
    justifyContent: 'center', marginRight: 13,
    borderWidth: 1.5, borderColor: '#3d2f6b',
  },
  groupText: { flex: 1, fontSize: 15, fontWeight: '700', color: '#d4c5f5' },
  separator: { height: 1, backgroundColor: '#1e1530' },
  sectionLabel: {
    fontSize: 11, color: '#8b7aaa', fontWeight: '700', letterSpacing: 1,
    paddingHorizontal: 16, paddingTop: 18, paddingBottom: 8,
  },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 11 },
  avatar: {
    width: 46, height: 46, borderRadius: 23,
    backgroundColor: '#2a1f3d', alignItems: 'center',
    justifyContent: 'center', marginRight: 13,
    borderWidth: 1.5, borderColor: '#3d2f6b',
  },
  avatarText: { fontSize: 17, fontWeight: '700', color: '#a78bfa' },
  username: { fontSize: 15, color: '#d4c5f5', fontWeight: '500' },
  divider: { height: 1, backgroundColor: '#1e1530', marginLeft: 75 },
  empty: { textAlign: 'center', color: '#8b7aaa', marginTop: 40, fontSize: 14 },
});
