import { supabase } from './supabase';
import { cacheGet, cacheSet } from '../utils/offlineCache';

// The signed-in user's profile. The last good copy is kept on the phone, so
// with no data / Wi-Fi the saved profile is returned instead.
export async function getProfile() {
  try {
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError) throw userError;

    const { data, error } = await supabase
      .from('userProfiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    if (error) throw error;

    if (data) await cacheSet(`profile:${user.id}`, data);
    return data;
  } catch (err) {
    // Offline? Use the saved copy for the signed-in user (getSession works offline)
    const { data: { session } } = await supabase.auth.getSession();
    const cached = session?.user ? await cacheGet(`profile:${session.user.id}`) : null;
    if (cached) return cached;

    console.error('getUserProfile error:', err.message);
    throw err;
  }
}
