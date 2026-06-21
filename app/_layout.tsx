import { useEffect, useRef } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { AuthProvider, useAuth } from '@/context/AuthContext';

function RootGuard() {
  const { session, loading } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  // Keep a stable ref to segments so navigation doesn't re-trigger the guard
  const segmentsRef = useRef(segments);
  useEffect(() => { segmentsRef.current = segments; }, [segments]);

  useEffect(() => {
    if (loading) return;
    const inAuthGroup = segmentsRef.current[0] === '(auth)';
    if (!session && !inAuthGroup) {
      router.replace('/(auth)/login');
    } else if (session && inAuthGroup) {
      router.replace('/(app)');
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, loading]); // segments intentionally excluded — only react to auth changes

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#1A1A1A' } }}>
      <Stack.Screen name="(auth)" />
      <Stack.Screen name="(app)" />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <AuthProvider>
        <RootGuard />
        <StatusBar style="light" backgroundColor="#242526" />
      </AuthProvider>
    </GestureHandlerRootView>
  );
}
