import { useEffect, useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  StyleSheet, Alert, ActivityIndicator, Image, ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';

export default function ProfileScreen() {
  const { user, signOut } = useAuth();
  const [username, setUsername] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [newUsername, setNewUsername] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    supabase.from('profiles').select('username, avatar_url').eq('id', user.id).single()
      .then(({ data, error }) => {
        if (data) {
          setUsername((data as any).username ?? '');
          setNewUsername((data as any).username ?? '');
          setAvatarUrl((data as any).avatar_url ?? null);
        } else if (error) {
          // Fallback if avatar_url not yet added
          supabase.from('profiles').select('username').eq('id', user.id).single()
            .then(({ data: d }) => {
              if (d) { setUsername((d as any).username ?? ''); setNewUsername((d as any).username ?? ''); }
            });
        }
        setLoading(false);
      });
  }, [user]);

  const saveUsername = async () => {
    const trimmed = newUsername.trim();
    if (!trimmed) { Alert.alert('Username cannot be empty'); return; }
    if (trimmed === username) return;
    setSaving(true);
    const { error } = await supabase.from('profiles').update({ username: trimmed }).eq('id', user!.id);
    if (error) {
      Alert.alert('Error', error.message);
    } else {
      setUsername(trimmed);
      Alert.alert('Saved!', 'Username updated.');
    }
    setSaving(false);
  };

  const pickAvatar = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) { Alert.alert('Permission required', 'Allow access to your photos.'); return; }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'], quality: 0.8, allowsEditing: true, aspect: [1, 1],
    });
    if (result.canceled || !result.assets?.[0]) return;

    const asset = result.assets[0];
    const ext = asset.uri.split('.').pop() ?? 'jpg';
    const fileName = `avatar_${user?.id}.${ext}`;

    setUploading(true);
    try {
      const response = await fetch(asset.uri);
      const blob = await response.blob();
      const arrayBuffer = await new Response(blob).arrayBuffer();
      const { error: uploadError } = await supabase.storage
        .from('chat-images')
        .upload(fileName, arrayBuffer, { contentType: asset.mimeType ?? 'image/jpeg', upsert: true });
      if (uploadError) throw uploadError;

      const { data: urlData } = supabase.storage.from('chat-images').getPublicUrl(fileName);
      const url = `${urlData.publicUrl}?t=${Date.now()}`; // cache-bust
      await supabase.from('profiles').update({ avatar_url: url }).eq('id', user!.id);
      setAvatarUrl(url);
      Alert.alert('Done!', 'Profile photo updated.');
    } catch (e: any) {
      Alert.alert('Upload failed', e.message);
    } finally {
      setUploading(false);
    }
  };

  if (loading) return <ActivityIndicator style={{ flex: 1, backgroundColor: '#1A1A1A' }} color="#0084FF" />;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Avatar */}
      <TouchableOpacity style={styles.avatarWrap} onPress={pickAvatar} disabled={uploading}>
        {avatarUrl ? (
          <Image source={{ uri: avatarUrl }} style={styles.avatar} />
        ) : (
          <View style={styles.avatarPlaceholder}>
            <Text style={styles.avatarInitial}>{(username[0] ?? '?').toUpperCase()}</Text>
          </View>
        )}
        <View style={styles.cameraBtn}>
          {uploading
            ? <ActivityIndicator size="small" color="#fff" />
            : <Ionicons name="camera" size={16} color="#fff" />
          }
        </View>
      </TouchableOpacity>

      <Text style={styles.currentName}>{username}</Text>
      <Text style={styles.email}>{user?.email}</Text>

      {/* Username edit */}
      <View style={styles.section}>
        <Text style={styles.label}>USERNAME</Text>
        <View style={styles.inputRow}>
          <TextInput
            style={styles.input}
            value={newUsername}
            onChangeText={setNewUsername}
            placeholder="Enter username"
            placeholderTextColor="#6E6E73"
            autoCapitalize="none"
          />
          <TouchableOpacity
            style={[styles.saveBtn, (saving || newUsername.trim() === username) && styles.saveBtnDisabled]}
            onPress={saveUsername}
            disabled={saving || newUsername.trim() === username}
          >
            {saving
              ? <ActivityIndicator size="small" color="#fff" />
              : <Text style={styles.saveBtnText}>Save</Text>
            }
          </TouchableOpacity>
        </View>
      </View>

      {/* Sign out */}
      <TouchableOpacity style={styles.signOutBtn} onPress={signOut}>
        <Ionicons name="log-out-outline" size={20} color="#FF453A" style={{ marginRight: 10 }} />
        <Text style={styles.signOutText}>Sign Out</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#1A1A1A' },
  content: { alignItems: 'center', paddingTop: 36, paddingHorizontal: 24, paddingBottom: 40 },

  avatarWrap: { position: 'relative', marginBottom: 14 },
  avatar: { width: 100, height: 100, borderRadius: 50 },
  avatarPlaceholder: {
    width: 100, height: 100, borderRadius: 50,
    backgroundColor: '#3A3A3C', alignItems: 'center', justifyContent: 'center',
  },
  avatarInitial: { fontSize: 38, fontWeight: '700', color: '#FFFFFF' },
  cameraBtn: {
    position: 'absolute', bottom: 2, right: 2,
    width: 30, height: 30, borderRadius: 15,
    backgroundColor: '#0084FF', alignItems: 'center', justifyContent: 'center',
    borderWidth: 2, borderColor: '#1A1A1A',
  },

  currentName: { fontSize: 22, fontWeight: '700', color: '#FFFFFF', marginBottom: 4 },
  email: { fontSize: 13, color: '#6E6E73', marginBottom: 36 },

  section: { width: '100%', marginBottom: 24 },
  label: { fontSize: 11, color: '#6E6E73', fontWeight: '700', letterSpacing: 0.8, marginBottom: 10 },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  input: {
    flex: 1, backgroundColor: '#3A3A3C', borderRadius: 12,
    paddingHorizontal: 14, paddingVertical: 12,
    fontSize: 15, color: '#FFFFFF',
  },
  saveBtn: {
    backgroundColor: '#0084FF', borderRadius: 12,
    paddingHorizontal: 18, paddingVertical: 12, minWidth: 70, alignItems: 'center',
  },
  saveBtnDisabled: { backgroundColor: '#3A3A3C' },
  saveBtnText: { color: '#fff', fontWeight: '700', fontSize: 14 },

  signOutBtn: {
    flexDirection: 'row', alignItems: 'center',
    marginTop: 20, paddingVertical: 14, paddingHorizontal: 20,
    backgroundColor: '#2C2C2E', borderRadius: 14, width: '100%',
  },
  signOutText: { fontSize: 16, color: '#FF453A', fontWeight: '600' },
});
