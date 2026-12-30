import * as Notifications from 'expo-notifications';

// Phone notification when a rest timer finishes (Workout Mode).
// It's scheduled with iOS / Android for the exact end time, so it arrives even
// when the app is in the background or the phone is locked.

// Show it even while the app is open (the user may be on another tab)
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

// Fixed id, so it can be cancelled even after the app was closed and reopened
const REST_NOTIFICATION_ID = 'rest-timer';

// Asks for permission the first time; returns false if the user said no
const ensurePermission = async () => {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  const asked = await Notifications.requestPermissionsAsync();
  return asked.granted;
};

// Schedule "Rest over" for `endsAt` (ms timestamp). Replaces any earlier one.
export const scheduleRestNotification = async (endsAt) => {
  try {
    await cancelRestNotification();
    const seconds = Math.round((endsAt - Date.now()) / 1000);
    if (seconds < 1) return;
    if (!(await ensurePermission())) return;

    await Notifications.scheduleNotificationAsync({
      identifier: REST_NOTIFICATION_ID,
      content: {
        title: 'Rest over',
        body: 'Time for your next set.',
        sound: true,
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds, repeats: false },
    });
  } catch (err) {
    console.error('Rest notification schedule error:', err.message);
  }
};

// Cancel the pending "Rest over" (rest skipped, set unticked, workout ended)
export const cancelRestNotification = async () => {
  try {
    await Notifications.cancelScheduledNotificationAsync(REST_NOTIFICATION_ID);
  } catch (err) {
    console.error('Rest notification cancel error:', err.message);
  }
};
