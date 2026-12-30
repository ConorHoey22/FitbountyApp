import AsyncStorage from '@react-native-async-storage/async-storage';

// Small on-device cache so screens still work with no data / Wi-Fi.
// The last good copy of each Supabase result is saved here; when a request
// fails (e.g. offline), the saved copy is used instead.

const PREFIX = 'offlineCache:';

export const cacheGet = async (key) => {
  try {
    const raw = await AsyncStorage.getItem(PREFIX + key);
    return raw == null ? null : JSON.parse(raw);
  } catch (err) {
    console.error('Offline cache read error:', err.message);
    return null;
  }
};

export const cacheSet = async (key, value) => {
  try {
    await AsyncStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch (err) {
    console.error('Offline cache write error:', err.message);
  }
};

// Run `fetcher`; save and return its result. If it fails, return the saved
// copy instead (or rethrow when nothing has been saved yet).
export const withCache = async (key, fetcher) => {
  try {
    const value = await fetcher();
    await cacheSet(key, value);
    return value;
  } catch (err) {
    const cached = await cacheGet(key);
    if (cached != null) return cached;
    throw err;
  }
};
