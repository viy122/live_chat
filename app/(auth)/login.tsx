import { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  StyleSheet, KeyboardAvoidingView, Platform,
  ActivityIndicator,
} from 'react-native';
import { Link } from 'expo-router';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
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
        {/* Messenger-style logo */}
        <View style={styles.logoWrap}>
          <View style={styles.logoCircle}>
            <MaterialCommunityIcons name="chat" size={38} color="#fff" />
          </View>
          <Text style={styles.logoText}>Messenger</Text>
          <Text style={styles.subtitle}>Log in to your account</Text>
        </View>

        <TextInput
          style={[styles.input, errorMsg ? styles.inputError : null]}
          placeholder="Email or phone number"
          placeholderTextColor="#6E6E73"
          autoCapitalize="none"
          keyboardType="email-address"
          value={email}
          onChangeText={(t) => { setEmail(t); setErrorMsg(''); }}
        />

        <View style={[styles.inputWrapper, errorMsg ? styles.inputError : null]}>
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
          onPress={handleLogin}
          disabled={loading}
        >
          {loading
            ? <ActivityIndicator color="#fff" size="small" />
            : <Text style={styles.btnText}>Log In</Text>
          }
        </TouchableOpacity>

        <View style={styles.dividerRow}>
          <View style={styles.dividerLine} />
          <Text style={styles.dividerText}>OR</Text>
          <View style={styles.dividerLine} />
        </View>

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
  logoText: { fontSize: 28, fontWeight: '800', color: '#FFFFFF', letterSpacing: 0.3, marginBottom: 6 },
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
  inputError: { borderColor: '#f87171' },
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
  dividerRow: { flexDirection: 'row', alignItems: 'center', marginVertical: 20 },
  dividerLine: { flex: 1, height: 1, backgroundColor: '#3A3A3C' },
  dividerText: { color: '#6E6E73', marginHorizontal: 12, fontSize: 13, fontWeight: '600' },
  footer: { flexDirection: 'row', justifyContent: 'center' },
  footerText: { color: '#A0A0A5', fontSize: 14 },
  link: { color: '#0084FF', fontSize: 14, fontWeight: '700' },
});
