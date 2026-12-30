import { createClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { watchedFetch } from '../utils/connection';
import { keepLoginOffline } from './offlineAuth';

// Replace these placeholders with your actual Supabase project credentials
// from your Supabase dashboard settings.
const SUPABASE_URL = 'https://xuksnudylqrpufpfkgnj.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inh1a3NudWR5bHFycHVmcGZrZ25qIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTU1MjI2NTAsImV4cCI6MjA3MTA5ODY1MH0.e4GYiNUd9nEzjEkigi_KeyUnxBQNsRXD6Ar5P5YXyqE';

// The login is saved on the phone (AsyncStorage), so the user stays signed in
// after closing the app — and the app can open with no data / Wi-Fi.
export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
  // Shows "Device requires Internet connection" when requests can't get through
  global: { fetch: watchedFetch(`${SUPABASE_URL}/auth/v1/health`) },
});

keepLoginOffline(supabase, AsyncStorage);
