import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { cancelRestNotification } from './restNotifications';
import {
  askPhonePermission,
  getNotificationUser,
  getPhonePermission,
  inTurn,
  isOn,
  loadSwitches,
  saveSwitch,
  setNotificationUser,
} from './notificationSettings';

// Daily reminders, at a fixed time on the phone's own clock.
// Others can see the lock screen: never put weight, calories or health details in the words.
const REMINDERS = [
  { key: 'today', hour: 9, title: "Today's Plan", body: "Take a look at today's plan." },
  { key: 'food', hour: 19, title: 'Log your food', body: "Take a moment to log today's food." },
];

const CHANNEL_ID = 'reminders'; // Android's own on/off and sound settings for these

// Each on its own, so one that fails doesn't stop the other. Returns whether all worked.
const forEachReminder = async (work) => {
  let worked = true;
  for (const reminder of REMINDERS) {
    try {
      await work(reminder, `reminder-${reminder.key}`);
    } catch (err) {
      worked = false;
      console.error('Reminder update error:', err.message);
    }
  }
  return worked;
};

let setFor; // whose reminders may be on the phone. Only changes once the last user's are cancelled.

// Makes the phone's scheduled reminders match the logged-in user's switches. Safe to call any
// time: each has a fixed id, so setting it again replaces it. Setting them again also matters on
// Android, which forgets them after "Force stop" and keeps the old time after a time zone change.
export const updateReminders = () => inTurn(async () => {
  const userId = getNotificationUser();
  if (userId === undefined) return;

  // Logged out or someone else: cancel before reading anything that could fail
  const cancelFirst = !userId || (setFor && setFor !== userId);
  if (!cancelFirst || (await forEachReminder((_, id) => Notifications.cancelScheduledNotificationAsync(id)))) setFor = userId;
  if (!userId) return;

  const switches = await loadSwitches();
  await forEachReminder(async ({ key, hour, title, body }, identifier) => {
    if (!isOn(switches, key)) {
      await Notifications.cancelScheduledNotificationAsync(identifier);
    } else if ((await getPhonePermission()) === 'granted') {
      if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
          name: 'Reminders',
          importance: Notifications.AndroidImportance.DEFAULT,
        });
      }
      await Notifications.scheduleNotificationAsync({
        identifier,
        content: { title, body, sound: true },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute: 0, channelId: CHANNEL_ID },
      });
    }
  });
}).catch((err) => console.error('Reminders update error:', err.message));

// App.js calls this with the logged-in user's ID, or nothing when nobody is logged in.
// The last user's reminders stop, and this user's own come back.
export const setReminderUser = (id = null) => {
  const last = getNotificationUser();
  if (id === last) return;
  setNotificationUser(id);
  if (!id || last) cancelRestNotification(); // not at launch: a rest may still be running
  updateReminders();
};

// A switch was tapped in Settings > Notifications
export const changeSwitch = async (key, value) => {
  await saveSwitch(key, value);
  if (value) await askPhonePermission();
  if (!isOn(await loadSwitches(), 'rest')) await cancelRestNotification();
  await updateReminders();
};
