import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';

// The switches in Settings > Notifications, saved on this phone for each account as
// "notifications:(user id)", and the phone's own permission.

// What each switch starts as. A new switch only needs a line here and one in NotificationsScreen
// (and one in utils/reminders.js if it's a daily reminder).
const STARTS = { all: true, rest: true, today: false, food: false };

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

export const saveSwitch = (key, value) => {
  const id = userId; // whoever tapped it, even if someone else logs in meanwhile
  return inTurn(async () => {
    if (!id) throw new Error('Not signed in');
    await AsyncStorage.setItem(`notifications:${id}`, JSON.stringify({ ...(await read(id)), [key]: value }));
  });
};

// Turning All off keeps the other choices, so turning it on again brings them back
export const isOn = (switches, key) => switches.all && switches[key];

// Whether this phone's own question was ever answered. For the phone, not for each account.
const ANSWERED_KEY = 'notificationsAnswered';
let answered = false;
const rememberAnswered = async () => {
  if (answered) return;
  answered = true;
  await AsyncStorage.setItem(ANSWERED_KEY, 'true').catch((err) => console.error('Notification answer save error:', err.message));
};

// 'granted', 'denied' or 'undetermined' (the phone has never asked).
// Android 13+ says 'denied' before anyone was asked, so there we also check if it was ever answered.
export const getPhonePermission = async () => {
  const { status, granted, canAskAgain } = await Notifications.getPermissionsAsync();
  if (status === 'granted') await rememberAnswered(); // so blocking it later counts as 'denied'
  if (status !== 'denied' || granted || !canAskAgain) return status;
  return answered || (await AsyncStorage.getItem(ANSWERED_KEY)) ? 'denied' : 'undetermined';
};

// Shows the phone's own question, if it was never asked. Only call it when someone turns a switch on.
// Two calls at once share one question. Not inTurn: logging out mustn't wait for the answer.
let asking = null;
export const askPhonePermission = () => {
  asking = asking || (async () => {
    const status = await getPhonePermission();
    if (status !== 'undetermined') return status;
    await Notifications.requestPermissionsAsync();
    await rememberAnswered();
    return getPhonePermission();
  })().finally(() => { asking = null; });
  return asking;
};
