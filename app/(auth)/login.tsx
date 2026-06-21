import { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  StyleSheet, KeyboardAvoidingView, Platform,
  ActivityIndicator,
} from 'react-native';
import { Link } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/lib/supabase';

export default function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleLogin = async () => {
    if (!email.trim() || !password.trim()) {
      setErrorMsg('Please enter your email and password.');
      return;
    }
    setErrorMsg('');
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    // Don't navigate here — RootGuard handles it when session updates
    if (error) {
      setLoading(false);
      setErrorMsg(error.message);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.inner}>
        <Text style={styles.logo}>LiveChat</Text>
        <Text style={styles.subtitle}>Sign in to continue</Text>

        <TextInput
          style={[styles.input, errorMsg ? styles.inputError : null]}
          placeholder="Email"
          placeholderTextColor="#6b5a8e"
          autoCapitalize="none"
          keyboardType="email-address"
          value={email}
          onChangeText={(t) => { setEmail(t); setErrorMsg(''); }}
        />

        <View style={[styles.inputWrapper, errorMsg ? styles.inputError : null]}>
          <TextInput
            style={styles.inputInner}
            placeholder="Password"
            placeholderTextColor="#6b5a8e"
            secureTextEntry={!showPassword}
            value={password}
            onChangeText={(t) => { setPassword(t); setErrorMsg(''); }}
          />
          <TouchableOpacity onPress={() => setShowPassword(p => !p)} style={styles.eyeBtn}>
            <Ionicons
              name={showPassword ? 'eye-off-outline' : 'eye-outline'}
              size={20}
              color="#8b7aaa"
            />
          </TouchableOpacity>
        </View>

        {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

        <TouchableOpacity
          style={[styles.btn, loading && styles.btnDisabled]}
          onPress={handleLogin}
          disabled={loading}
        >
          {loading
            ? <ActivityIndicator color="#fff" size="small" />
            : <Text style={styles.btnText}>Sign In</Text>
          }
        </TouchableOpacity>

        <View style={styles.footer}>
          <Text style={styles.footerText}>Don't have an account? </Text>
          <Link href="/(auth)/signup">
            <Text style={styles.link}>Sign Up</Text>
          </Link>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#120d1e' },
  inner: { flex: 1, justifyContent: 'center', paddingHorizontal: 28 },
  logo: { fontSize: 38, fontWeight: '800', color: '#a78bfa', textAlign: 'center', marginBottom: 8, letterSpacing: 1 },
  subtitle: { fontSize: 15, color: '#8b7aaa', textAlign: 'center', marginBottom: 40 },
  input: {
    borderWidth: 1.5, borderColor: '#3d2f6b', borderRadius: 14,
    paddingHorizontal: 18, paddingVertical: 14, fontSize: 15,
    marginBottom: 14, color: '#d4c5f5', backgroundColor: '#1e1530',
  },
  inputWrapper: {
    flexDirection: 'row', alignItems: 'center',
    borderWidth: 1.5, borderColor: '#3d2f6b', borderRadius: 14,
    backgroundColor: '#1e1530', marginBottom: 14,
  },
  inputError: { borderColor: '#f87171' },
  inputInner: {
    flex: 1, paddingHorizontal: 18, paddingVertical: 14,
    fontSize: 15, color: '#d4c5f5',
  },
  eyeBtn: { paddingHorizontal: 14 },
  errorText: {
    color: '#f87171', fontSize: 13, marginBottom: 12,
    textAlign: 'center', fontWeight: '500',
  },
  btn: {
    backgroundColor: '#7c3aed', borderRadius: 14,
    paddingVertical: 15, alignItems: 'center', marginTop: 4,
    shadowColor: '#7c3aed', shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.45, shadowRadius: 10, elevation: 6,
    minHeight: 50, justifyContent: 'center',
  },
  btnDisabled: { opacity: 0.7 },
  btnText: { color: '#fff', fontSize: 16, fontWeight: '700', letterSpacing: 0.5 },
  footer: { flexDirection: 'row', justifyContent: 'center', marginTop: 28 },
  footerText: { color: '#8b7aaa', fontSize: 14 },
  link: { color: '#a78bfa', fontSize: 14, fontWeight: '700' },
});
