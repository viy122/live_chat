import { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  StyleSheet, KeyboardAvoidingView, Platform, ActivityIndicator,
} from 'react-native';
import { Link } from 'expo-router';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { supabase } from '@/lib/supabase';

export default function SignupScreen() {
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSignup = async () => {
    if (!username || !email || !password) {
      setErrorMsg('All fields are required.');
      return;
    }
    setErrorMsg('');
    setLoading(true);
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { username } },
    });
    setLoading(false);
    if (error) setErrorMsg(error.message);
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.inner}>
        <View style={styles.logoWrap}>
          <View style={styles.logoCircle}>
            <MaterialCommunityIcons name="chat" size={38} color="#fff" />
          </View>
          <Text style={styles.logoText}>Create Account</Text>
          <Text style={styles.subtitle}>Join Talkis today</Text>
        </View>

        <TextInput
          style={styles.input}
          placeholder="Username"
          placeholderTextColor="#6E6E73"
          autoCapitalize="none"
          value={username}
          onChangeText={(t) => { setUsername(t); setErrorMsg(''); }}
        />
        <TextInput
          style={styles.input}
          placeholder="Email"
          placeholderTextColor="#6E6E73"
          autoCapitalize="none"
          keyboardType="email-address"
          value={email}
          onChangeText={(t) => { setEmail(t); setErrorMsg(''); }}
        />

        <View style={styles.inputWrapper}>
          <TextInput
            style={styles.inputInner}
            placeholder="Password"
            placeholderTextColor="#6E6E73"
            secureTextEntry={!showPassword}
            value={password}
            onChangeText={(t) => { setPassword(t); setErrorMsg(''); }}
          />
          <TouchableOpacity onPress={() => setShowPassword(p => !p)} style={styles.eyeBtn}>
            <Ionicons
              name={showPassword ? 'eye-off-outline' : 'eye-outline'}
              size={20}
              color="#A0A0A5"
            />
          </TouchableOpacity>
        </View>

        {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

        <TouchableOpacity
          style={[styles.btn, loading && styles.btnDisabled]}
          onPress={handleSignup}
          disabled={loading}
        >
          {loading
            ? <ActivityIndicator color="#fff" size="small" />
            : <Text style={styles.btnText}>Sign Up</Text>
          }
        </TouchableOpacity>

        <View style={styles.footer}>
          <Text style={styles.footerText}>Already have an account? </Text>
          <Link href="/(auth)/login">
            <Text style={styles.link}>Log In</Text>
          </Link>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#1A1A1A' },
  inner: { flex: 1, justifyContent: 'center', paddingHorizontal: 24 },
  logoWrap: { alignItems: 'center', marginBottom: 36 },
  logoCircle: {
    width: 72, height: 72, borderRadius: 36,
    backgroundColor: '#0084FF', alignItems: 'center',
    justifyContent: 'center', marginBottom: 14,
    shadowColor: '#0084FF', shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5, shadowRadius: 12, elevation: 8,
  },
  logoText: { fontSize: 26, fontWeight: '800', color: '#FFFFFF', marginBottom: 6 },
  subtitle: { fontSize: 14, color: '#A0A0A5' },
  input: {
    borderWidth: 1, borderColor: '#3A3A3C', borderRadius: 12,
    paddingHorizontal: 16, paddingVertical: 14, fontSize: 15,
    marginBottom: 12, color: '#FFFFFF', backgroundColor: '#242526',
  },
  inputWrapper: {
    flexDirection: 'row', alignItems: 'center',
    borderWidth: 1, borderColor: '#3A3A3C', borderRadius: 12,
    backgroundColor: '#242526', marginBottom: 12,
  },
  inputInner: {
    flex: 1, paddingHorizontal: 16, paddingVertical: 14,
    fontSize: 15, color: '#FFFFFF',
  },
  eyeBtn: { paddingHorizontal: 14 },
  errorText: {
    color: '#f87171', fontSize: 13, marginBottom: 10,
    textAlign: 'center', fontWeight: '500',
  },
  btn: {
    backgroundColor: '#0084FF', borderRadius: 12,
    paddingVertical: 15, alignItems: 'center', marginTop: 4,
    shadowColor: '#0084FF', shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4, shadowRadius: 10, elevation: 6,
    minHeight: 50, justifyContent: 'center',
  },
  btnDisabled: { opacity: 0.6 },
  btnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  footer: { flexDirection: 'row', justifyContent: 'center', marginTop: 24 },
  footerText: { color: '#A0A0A5', fontSize: 14 },
  link: { color: '#0084FF', fontSize: 14, fontWeight: '700' },
});
