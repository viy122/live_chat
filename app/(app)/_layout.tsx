import { Stack } from 'expo-router';
import { TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';

export default function AppLayout() {
  const router = useRouter();

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: '#242526' },
        headerTintColor: '#FFFFFF',
        headerTitleStyle: { fontWeight: '700', color: '#FFFFFF', fontSize: 18 },
        headerShadowVisible: false,
      }}
    >
      <Stack.Screen
        name="index"
        options={{
          title: 'Chats',
          headerRight: () => (
            <View style={{ flexDirection: 'row', gap: 6, marginRight: 8 }}>
              <TouchableOpacity style={headerIconStyle} onPress={() => router.push('/(app)/users')}>
                <Ionicons name="create-outline" size={20} color="#0084FF" />
              </TouchableOpacity>
            </View>
          ),
          headerLeft: () => (
            <TouchableOpacity style={[headerIconStyle, { marginLeft: 8 }]} onPress={() => router.push('/(app)/profile')}>
              <Ionicons name="person-circle-outline" size={22} color="#A0A0A5" />
            </TouchableOpacity>
          ),
        }}
      />
      <Stack.Screen name="users" options={{ title: 'New Chat', headerTintColor: '#0084FF' }} />
      <Stack.Screen name="new-group" options={{ title: 'New Group', headerTintColor: '#0084FF' }} />
      <Stack.Screen
        name="profile"
        options={{ title: 'Profile', headerTintColor: '#0084FF' }}
      />
      <Stack.Screen
        name="chat/[id]"
        options={{
          title: '',
          headerBackTitle: 'Back',
          headerRight: () => (
            <View style={{ flexDirection: 'row', gap: 8, marginRight: 6 }}>
              <TouchableOpacity style={headerIconStyle}>
                <Ionicons name="call-outline" size={20} color="#0084FF" />
              </TouchableOpacity>
              <TouchableOpacity style={headerIconStyle}>
                <Ionicons name="videocam-outline" size={20} color="#0084FF" />
              </TouchableOpacity>
            </View>
          ),
        }}
      />
    </Stack>
  );
}

const headerIconStyle = {
  width: 36, height: 36, borderRadius: 18,
  backgroundColor: '#3A3A3C',
  alignItems: 'center' as const, justifyContent: 'center' as const,
};
