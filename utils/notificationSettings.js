import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Application from 'expo-application';
import * as Notifications from 'expo-notifications';

// The switches in Settings > Notifications, saved on this phone for each account as
// "notifications:(user id)", and the phone's own permission.

// What each switch starts as. A new switch only needs a line here and one in NotificationsScreen
// (and one in utils/reminders.js if it's a daily reminder).
const STARTS = { rest: true, today: false, food: false };

// What tapping a switch changes. "All notifications" isn't saved itself: it changes every other one.
export const changesFor = (key, value) =>
  Object.fromEntries((key === 'all' ? Object.keys(STARTS) : [key]).map((each) => [each, value]));

// Who is logged in: undefined = not known yet, null = nobody. Set by utils/reminders.js.
let userId;
export const getNotificationUser = () => userId;
export const setNotificationUser = (id) => { userId = id; };

// One change at a time, so quick taps can't overwrite each other
let queue = Promise.resolve();
export const inTurn = (change) => {
  const result = queue.then(change);
  queue = result.catch(() => {});
  return result;
};

const read = async (id) => ({ ...STARTS, ...JSON.parse((await AsyncStorage.getItem(`notifications:${id}`)) || '{}') });

export const loadSwitches = async () => {
  if (!userId) throw new Error('Not signed in');
  return read(userId);
};

// Returns all the switches as they're now saved
export const saveSwitch = (key, value) => {
  const id = userId; // whoever tapped it, even if someone else logs in meanwhile
  return inTurn(async () => {
    if (!id) throw new Error('Not signed in');
    const switches = { ...(await read(id)), ...changesFor(key, value) };
    await AsyncStorage.setItem(`notifications:${id}`, JSON.stringify(switches));
    return switches;
  });
};

// The daily reminders' own on/off and sound settings on Android. iPhone has no channels.
export const REMINDERS_CHANNEL = 'reminders';
export const setRemindersChannel = async () => {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(REMINDERS_CHANNEL, {
    name: 'Reminders',
    importance: Notifications.AndroidImportance.DEFAULT,
  });
};

// When the app was installed (updates don't change it), or null if the phone can't say
const getInstallTime = async () => {
  try {
    return String((await Application.getInstallationTimeAsync()).getTime());
  } catch (err) {
    console.error('Install time error:', err.message);
    return null;
  }
};

// Whether this phone's own question was ever answered. For the phone, not for each account.
// Saved with the install time: Google's backup can bring the note back after a reinstall or on a
// new phone, where nobody was asked yet. Without an install time, any note counts.
const ANSWERED_KEY = 'notificationsAnswered';
let answered = false;
const rememberAnswered = async () => {
  if (answered) return;
  answered = true;
  const installTime = await getInstallTime();
  await AsyncStorage.setItem(ANSWERED_KEY, installTime || 'true').catch((err) => console.error('Notification answer save error:', err.message));
};
const wasAnswered = async () => {
  if (answered) return true;
  const note = await AsyncStorage.getItem(ANSWERED_KEY);
  if (!note) return false;
  const installTime = await getInstallTime();
  return !installTime || note === installTime;
};

// 'granted', 'denied' or 'undetermined' (the phone has never asked).
// Android 13+ says 'denied' before anyone was asked, so there we also check if it was ever answered.
// Its canAskAgain is no help: Google's backup can bring that back from another install too.
export const getPhonePermission = async () => {
  const { status, granted } = await Notifications.getPermissionsAsync();
  if (status === 'granted') await rememberAnswered(); // so blocking it later counts as 'denied'
  const isAndroid13 = Platform.OS === 'android' && Platform.Version >= 33;
  if (status !== 'denied' || granted || !isAndroid13) return status;
  return (await wasAnswered()) ? 'denied' : 'undetermined';
};

// Shows the phone's own question, if it was never asked. Only call it when someone turns a switch on.
// Two calls at once share one question. Not inTurn: logging out mustn't wait for the answer.
let asking = null;
export const askPhonePermission = () => {
  asking = asking || (async () => {
    const status = await getPhonePermission();
    if (status !== 'undetermined') return status;
    await setRemindersChannel(); // Android 13+ may not show its question without one
    await Notifications.requestPermissionsAsync();
    await rememberAnswered();
    return getPhonePermission();
  })().finally(() => { asking = null; });
  return asking;
};
