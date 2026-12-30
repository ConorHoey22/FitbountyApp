import { useCallback, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';

// Knows whether the phone can reach the internet, with no extra native package
// (so it can ship with `eas update`). It's checked when a Supabase request fails,
// when the app comes back to the foreground and when a tab is opened. While
// offline it's re-checked every few seconds, so the message clears by itself.

const RETRY_MS = 5000;
const TIMEOUT_MS = 8000;
const FRESH_MS = 10000; // a request got through this recently → no need to check again

let checkUrl = null;
let offline = false;
let checking = null; // the check in progress
let lastOnlineAt = 0;
let retryTimer = null;
const listeners = new Set();

const setOffline = (value) => {
  if (!value) lastOnlineAt = Date.now();
  clearTimeout(retryTimer);
  if (value) retryTimer = setTimeout(checkConnection, RETRY_MS);
  if (value === offline) return;
  offline = value;
  listeners.forEach((listener) => listener());
};

const runCheck = async () => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    await fetch(checkUrl, { signal: controller.signal, cache: 'no-store' }); // any answer means we're online
    setOffline(false);
  } catch (err) {
    setOffline(true);
  } finally {
    clearTimeout(timeout);
    checking = null;
  }
};

export function checkConnection() {
  if (!checkUrl || (!offline && Date.now() - lastOnlineAt < FRESH_MS)) return Promise.resolve();
  if (!checking) checking = runCheck();
  return checking;
}

export const isOnline = async () => {
  if (!offline) await checkConnection(); // already known to be offline → no wait
  return !offline;
};

// The fetch Supabase uses (lib/supabase.js) — works as normal, and notices when requests fail
export const watchedFetch = (url) => {
  checkUrl = url;
  return async (...args) => {
    try {
      const response = await fetch(...args);
      setOffline(false);
      return response;
    } catch (err) {
      if (err?.name !== 'AbortError') {
        lastOnlineAt = 0;
        checkConnection();
      }
      throw err;
    }
  };
};

AppState.addEventListener('change', (state) => {
  if (state !== 'active') return;
  lastOnlineAt = 0;
  checkConnection();
});

const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const useOffline = () => useSyncExternalStore(subscribe, () => offline);

// Same, and keeps checking while the screen is open — for screens that need the internet
export const useOfflineWatch = () => {
  useFocusEffect(
    useCallback(() => {
      const timer = setInterval(checkConnection, 5000);
      return () => clearInterval(timer);
    }, [])
  );
  return useOffline();
};
