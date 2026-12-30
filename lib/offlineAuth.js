import { isOnline } from '../utils/connection';

// Keeps the user signed in with no internet.
//
// Supabase's login has to be renewed online about every hour. With no connection it
// retries for ~25 seconds and then acts signed out, even though the login is still saved
// on the phone. So: login expired + no connection → use the saved login straight away.
// Supabase renews it as usual once the connection is back.

const RENEW_MARGIN_MS = 90 * 1000; // Supabase renews this long before it runs out

export const keepLoginOffline = (supabase, storage) => {
  const { auth } = supabase;
  const getSession = auth.getSession.bind(auth);
  const getUser = auth.getUser.bind(auth);

  // The saved login, only if it can't be renewed right now — otherwise null
  const savedLogin = async () => {
    try {
      const saved = JSON.parse(await storage.getItem(auth.storageKey));
      if (!saved?.user || !saved.expires_at) return null;
      const needsRenewing = saved.expires_at * 1000 - Date.now() < RENEW_MARGIN_MS;
      return needsRenewing && !(await isOnline()) ? saved : null;
    } catch (err) {
      return null;
    }
  };

  auth.getSession = async () => {
    const session = await savedLogin();
    return session ? { data: { session }, error: null } : getSession();
  };

  auth.getUser = async (jwt) => {
    const session = jwt ? null : await savedLogin();
    return session ? { data: { user: session.user }, error: null } : getUser(jwt);
  };
};
