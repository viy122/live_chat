import { useEffect, useState } from 'react';
import {
  View, Text, TextInput, FlatList, TouchableOpacity,
  StyleSheet, Alert, ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { generateId } from '@/lib/uuid';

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

  if (loading) return <ActivityIndicator style={{ flex: 1, backgroundColor: '#1A1A1A' }} color="#0084FF" />;

  return (
    <View style={styles.container}>
      {/* Group name input */}
      <View style={styles.nameRow}>
        <View style={styles.nameIcon}>
          <Ionicons name="camera-outline" size={20} color="#0084FF" />
        </View>
        <TextInput
          style={styles.input}
          placeholder="Group name"
          placeholderTextColor="#6E6E73"
          value={groupName}
          onChangeText={setGroupName}
        />
      </View>

      {/* Selected chips */}
      {selected.size > 0 && (
        <View style={styles.chips}>
          {Array.from(selected).map(id => {
            const u = users.find(u => u.id === id);
            return (
              <TouchableOpacity key={id} style={styles.chip} onPress={() => toggle(id)}>
                <Text style={styles.chipText}>{u?.username}</Text>
                <Ionicons name="close-circle" size={15} color="#A0A0A5" style={{ marginLeft: 4 }} />
              </TouchableOpacity>
            );
          })}
        </View>
      )}

      <Text style={styles.label}>ADD PEOPLE</Text>

      <FlatList
        data={users}
        keyExtractor={u => u.id}
        renderItem={({ item }) => {
          const isSelected = selected.has(item.id);
          return (
            <TouchableOpacity style={styles.row} onPress={() => toggle(item.id)} activeOpacity={0.7}>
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

      <TouchableOpacity
        style={[styles.btn, creating && { opacity: 0.6 }]}
        onPress={create}
        disabled={creating}
      >
        {creating
          ? <ActivityIndicator color="#fff" size="small" />
          : <Text style={styles.btnText}>Create Group</Text>
        }
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#1A1A1A' },
  nameRow: {
    flexDirection: 'row', alignItems: 'center',
    padding: 16, borderBottomWidth: 1, borderColor: '#3A3A3C',
  },
  nameIcon: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: '#3A3A3C', alignItems: 'center',
    justifyContent: 'center', marginRight: 14,
  },
  input: {
    flex: 1, fontSize: 16, color: '#FFFFFF',
    borderBottomWidth: 1, borderColor: '#0084FF', paddingBottom: 4,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 14, paddingTop: 12 },
  chip: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#3A3A3C', borderRadius: 20,
    paddingHorizontal: 12, paddingVertical: 6, margin: 4,
  },
  chipText: { fontSize: 13, color: '#FFFFFF', fontWeight: '500' },
  label: {
    fontSize: 11, color: '#6E6E73', fontWeight: '700', letterSpacing: 0.8,
    paddingHorizontal: 16, paddingTop: 18, paddingBottom: 8,
  },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 11 },
  avatar: {
    width: 46, height: 46, borderRadius: 23,
    backgroundColor: '#3A3A3C', alignItems: 'center',
    justifyContent: 'center', marginRight: 14,
  },
  avatarText: { fontSize: 17, fontWeight: '700', color: '#FFFFFF' },
  username: { flex: 1, fontSize: 15, color: '#FFFFFF' },
  check: {
    width: 24, height: 24, borderRadius: 12, borderWidth: 2,
    borderColor: '#6E6E73', alignItems: 'center', justifyContent: 'center',
  },
  checkSelected: { backgroundColor: '#0084FF', borderColor: '#0084FF' },
  divider: { height: 1, backgroundColor: '#2C2C2E', marginLeft: 76 },
  btn: {
    margin: 16, backgroundColor: '#0084FF', borderRadius: 12,
    paddingVertical: 15, alignItems: 'center', minHeight: 50, justifyContent: 'center',
  },
  btnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
