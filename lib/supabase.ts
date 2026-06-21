import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://gqjlwbpcvmwumxuiekzt.supabase.co';
const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imdxamx3YnBjdm13dW14dWlla3p0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE5OTQ0MDcsImV4cCI6MjA5NzU3MDQwN30._1DRQy0mIIosnKAOYDW1sCy_didJLIWfoxzGD7I2NlE';

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});
