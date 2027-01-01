import * as Notifications from 'expo-notifications';
import { cancelRestNotification } from './restNotifications';
import {
  REMINDERS_CHANNEL,
  askPhonePermission,
  getNotificationUser,
  getPhonePermission,
  inTurn,
  loadSwitches,
  saveSwitch,
  setNotificationUser,
  setRemindersChannel,
} from './notificationSettings';

// Daily reminders, at a fixed time on the phone's own clock.
// Others can see the lock screen: never put weight, calories or health details in the words.
const REMINDERS = [
  { key: 'today', hour: 9, title: "Today's Plan", body: "Take a look at today's plan." },
  { key: 'food', hour: 19, title: 'Log your food', body: "Take a moment to log today's food." },
];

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
// Never throws: returns false if this user's reminders couldn't all be set.
export const updateReminders = () => inTurn(async () => {
  const userId = getNotificationUser();
  if (userId === undefined) return;

  // Logged out or someone else: cancel before reading anything that could fail
  const cancelFirst = !userId || (setFor && setFor !== userId);
  if (!cancelFirst || (await forEachReminder((_, id) => Notifications.cancelScheduledNotificationAsync(id)))) setFor = userId;
  if (!userId) return;

  const switches = await loadSwitches();
  return forEachReminder(async ({ key, hour, title, body }, identifier) => {
    if (!switches[key]) {
      await Notifications.cancelScheduledNotificationAsync(identifier);
    } else if ((await getPhonePermission()) === 'granted') {
      await setRemindersChannel();
      await Notifications.scheduleNotificationAsync({
        identifier,
        content: { title, body, sound: true },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute: 0, channelId: REMINDERS_CHANNEL },
      });
    }
  });
}).catch((err) => {
  console.error('Reminders update error:', err.message);
  return false;
});

// App.js calls this with the logged-in user's ID, or nothing when nobody is logged in.
// The last user's reminders stop, and this user's own come back.
export const setReminderUser = (id = null) => {
  const last = getNotificationUser();
  if (id === last) return;
  setNotificationUser(id);
  if (!id || last) cancelRestNotification(); // not at launch: a rest may still be running
  updateReminders();
};

// A switch was tapped in Settings > Notifications. Throws if it couldn't be saved, and returns
// false if it was saved but asking the phone or setting the reminders failed.
export const changeSwitch = async (key, value) => {
  const { rest } = await saveSwitch(key, value);
  if (!rest) await cancelRestNotification();
  try {
    if (value) await askPhonePermission();
  } catch (err) {
    console.error('Notification permission error:', err.message);
    return false;
  }
  return updateReminders();
};
