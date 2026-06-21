import { Stack } from 'expo-router';
import { TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useAuth } from '@/context/AuthContext';

export default function AppLayout() {
  const { signOut } = useAuth();
  const router = useRouter();

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: '#1a1028' },
        headerTintColor: '#a78bfa',
        headerTitleStyle: { fontWeight: '700', color: '#d4c5f5', fontSize: 17 },
        headerShadowVisible: false,
      }}
    >
      <Stack.Screen
        name="index"
        options={{
          title: 'LiveChat',
          headerRight: () => (
            <TouchableOpacity onPress={() => router.push('/(app)/users')} style={{ marginRight: 16 }}>
              <Ionicons name="create-outline" size={23} color="#a78bfa" />
            </TouchableOpacity>
          ),
          headerLeft: () => (
            <TouchableOpacity onPress={signOut} style={{ marginLeft: 16 }}>
              <Ionicons name="log-out-outline" size={23} color="#a78bfa" />
            </TouchableOpacity>
          ),
        }}
      />
      <Stack.Screen name="users" options={{ title: 'New Chat' }} />
      <Stack.Screen name="new-group" options={{ title: 'New Group' }} />
      <Stack.Screen name="chat/[id]" options={{ title: '' }} />
    </Stack>
  );
}
