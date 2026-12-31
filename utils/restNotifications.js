import { Alert } from 'react-native';
import * as Notifications from 'expo-notifications';
import { askPhonePermission, getPhonePermission, isOn, loadSwitches, saveSwitch } from './notificationSettings';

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

// Goes up with every new or cancelled rest, so one that was skipped meanwhile isn't scheduled
let latest = 0;

// The Rest timer switch starts on, but the phone has never been asked. Ask the user first, so the
// phone's own question only comes after they turn it on. "Not now" turns the switch off.
const askUser = async () => {
  const yes = await new Promise((resolve) => {
    Alert.alert('Know when your rest is over?', "FitBounty can send you a notification when it's time for your next set.", [
      { text: 'Not now', style: 'cancel', onPress: () => resolve(false) },
      { text: 'Turn on', onPress: () => resolve(true) },
    ]);
  });
  if (yes) return askPhonePermission();
  await saveSwitch('rest', false);
  return 'denied';
};

// Two sets ticked almost together share one question
let asking = null;
const askToTurnOn = () => {
  asking = asking || askUser().finally(() => { asking = null; });
  return asking;
};

// Schedule "Rest over" for `endsAt` (ms timestamp), if its switch is on. Replaces any earlier one.
export const scheduleRestNotification = async (endsAt) => {
  try {
    const cancelled = cancelRestNotification();
    const turn = latest;
    await cancelled;
    if (!isOn(await loadSwitches(), 'rest')) return;
    let permission = await getPhonePermission();
    if (turn !== latest) return;
    if (permission === 'undetermined') permission = await askToTurnOn();
    if (permission !== 'granted' || turn !== latest) return;
    const seconds = Math.round((endsAt - Date.now()) / 1000);
    if (seconds < 1) return;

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

// Cancel the pending "Rest over" (rest skipped, set unticked, workout ended, switched off, logged out)
export const cancelRestNotification = async () => {
  latest += 1;
  try {
    await Notifications.cancelScheduledNotificationAsync(REST_NOTIFICATION_ID);
  } catch (err) {
    console.error('Rest notification cancel error:', err.message);
  }
};
