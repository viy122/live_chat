import { useEffect, useState } from 'react';
import {
  View, Text, TextInput, FlatList, TouchableOpacity,
  StyleSheet, Alert, ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/lib/supabase';
import { generateId } from '@/lib/uuid';
import { useAuth } from '@/context/AuthContext';

type Profile = { id: string; username: string };

export default function NewGroupScreen() {
  const { user } = useAuth();
  const router = useRouter();
  const [groupName, setGroupName] = useState('');
  const [users, setUsers] = useState<Profile[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    supabase
      .from('profiles')
      .select('id, username')
      .neq('id', user?.id ?? '')
      .order('username')
      .then(({ data }) => { setUsers(data ?? []); setLoading(false); });
  }, [user]);

  const toggle = (id: string) => {
    setSelected(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const create = async () => {
    if (!groupName.trim()) { Alert.alert('Enter a group name'); return; }
    if (selected.size < 1) { Alert.alert('Select at least 1 member'); return; }
    if (!user) return;

    setCreating(true);
    const chatId = generateId();
    const { error } = await supabase
      .from('chats')
      .insert({ id: chatId, is_group: true, group_name: groupName.trim() });

    if (error) { Alert.alert('Error creating group'); setCreating(false); return; }

    const members = [user.id, ...Array.from(selected)].map(uid => ({
      chat_id: chatId,
      user_id: uid,
    }));
    await supabase.from('chat_members').insert(members);

    router.replace({ pathname: '/(app)/chat/[id]', params: { id: chatId } });
  };

  if (loading) return <ActivityIndicator style={{ flex: 1, backgroundColor: '#120d1e' }} color="#a78bfa" />;

  return (
    <View style={styles.container}>
      <View style={styles.nameRow}>
        <TextInput
          style={styles.input}
          placeholder="Group name"
          placeholderTextColor="#6b5a8e"
          value={groupName}
          onChangeText={setGroupName}
        />
      </View>

      {selected.size > 0 && (
        <View style={styles.chips}>
          {Array.from(selected).map(id => {
            const u = users.find(u => u.id === id);
            return (
              <TouchableOpacity key={id} style={styles.chip} onPress={() => toggle(id)}>
                <Text style={styles.chipText}>{u?.username}</Text>
                <Ionicons name="close" size={12} color="#a78bfa" />
              </TouchableOpacity>
            );
          })}
        </View>
      )}

      <Text style={styles.label}>ADD MEMBERS</Text>
      <FlatList
        data={users}
        keyExtractor={u => u.id}
        renderItem={({ item }) => {
          const isSelected = selected.has(item.id);
          return (
            <TouchableOpacity style={styles.row} onPress={() => toggle(item.id)}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{item.username[0].toUpperCase()}</Text>
              </View>
              <Text style={styles.username}>{item.username}</Text>
              <View style={[styles.check, isSelected && styles.checkSelected]}>
                {isSelected && <Ionicons name="checkmark" size={14} color="#fff" />}
              </View>
            </TouchableOpacity>
          );
        }}
        ItemSeparatorComponent={() => <View style={styles.divider} />}
      />

      <TouchableOpacity style={styles.btn} onPress={create} disabled={creating}>
        <Text style={styles.btnText}>{creating ? 'Creating…' : 'Create Group'}</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#120d1e' },
  nameRow: { padding: 16, borderBottomWidth: 1, borderColor: '#1e1530' },
  input: {
    borderWidth: 1.5, borderColor: '#3d2f6b', borderRadius: 12,
    paddingHorizontal: 16, paddingVertical: 13, fontSize: 15,
    color: '#d4c5f5', backgroundColor: '#1e1530',
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 12, paddingTop: 10 },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: '#2a1f3d', borderRadius: 20, borderWidth: 1, borderColor: '#3d2f6b',
    paddingHorizontal: 11, paddingVertical: 5, margin: 4,
  },
  chipText: { fontSize: 13, color: '#a78bfa', fontWeight: '600' },
  label: {
    fontSize: 11, color: '#8b7aaa', fontWeight: '700', letterSpacing: 1,
    paddingHorizontal: 16, paddingTop: 16, paddingBottom: 8,
  },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 11 },
  avatar: {
    width: 46, height: 46, borderRadius: 23,
    backgroundColor: '#2a1f3d', alignItems: 'center', justifyContent: 'center', marginRight: 13,
    borderWidth: 1.5, borderColor: '#3d2f6b',
  },
  avatarText: { fontSize: 17, fontWeight: '700', color: '#a78bfa' },
  username: { flex: 1, fontSize: 15, color: '#d4c5f5', fontWeight: '500' },
  check: {
    width: 24, height: 24, borderRadius: 12, borderWidth: 2,
    borderColor: '#3d2f6b', alignItems: 'center', justifyContent: 'center',
  },
  checkSelected: { backgroundColor: '#7c3aed', borderColor: '#7c3aed' },
  divider: { height: 1, backgroundColor: '#1e1530', marginLeft: 75 },
  btn: {
    margin: 16, backgroundColor: '#7c3aed', borderRadius: 14,
    paddingVertical: 15, alignItems: 'center',
    shadowColor: '#7c3aed', shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4, shadowRadius: 10, elevation: 6,
  },
  btnText: { color: '#fff', fontSize: 16, fontWeight: '700', letterSpacing: 0.5 },
});
