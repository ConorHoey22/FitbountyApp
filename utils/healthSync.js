import { checkAndResetDailyMacros } from './dailyMacros';
import {
  isAppleHealthConnected,
  isAppleHealthSupported,
  syncTodayStepsFromHealth,
  HEALTH_READ_TYPES,
} from './appleHealth';
import { checkRingRewards } from './ringRewards';

// Background updates from Apple Health.
//
// When Health gets new steps or food (Apple Watch, MyFitnessPal…), iOS wakes FitBounty —
// even if it was closed — and the listeners below copy today's numbers in, so they're
// already up to date when the app is opened. Apple decides how often this happens
// (steps: at most about once an hour; food: usually soon after it's saved).
//
// The native side remembers which types to watch (configureBackgroundTypes, called when
// connecting in Settings); this file only has to listen, once, when the app starts.

const listeners = new Set();

// Home subscribes so it can refresh what's on screen after a sync
export const onHealthSynced = (callback) => {
  listeners.add(callback);
  return () => listeners.delete(callback);
};

const noop = () => {};

// Copy today's steps and food from Health into FitBounty (no screen needed)
export const syncAllFromHealth = async () => {
  await syncTodayStepsFromHealth();
  await checkAndResetDailyMacros({
    setCaloriesConsumed: noop,
    setProteinConsumed: noop,
    setCarbohydratesConsumed: noop,
    setFatsConsumed: noop,
  });
  listeners.forEach((cb) => cb());
  await checkRingRewards();
};

// Several types often change together (one meal = calories + protein + carbs + fat),
// so wait a moment and sync once.
let timer = null;
let running = false;
const scheduleSync = () => {
  clearTimeout(timer);
  timer = setTimeout(async () => {
    if (running) return scheduleSync();
    running = true;
    try {
      await syncAllFromHealth();
    } catch (err) {
      console.error('Apple Health background sync failed:', err.message);
    } finally {
      running = false;
    }
  }, 1500);
};

let subscriptions = [];

// Call once when the app starts (App.js), and again after connecting in Settings
export const startHealthBackgroundSync = async () => {
  if (!isAppleHealthSupported() || subscriptions.length) return;
  if (!(await isAppleHealthConnected())) return;

  const hk = require('@kingstinct/react-native-healthkit');
  // Also covers anyone who connected before background updates existed (safe to repeat)
  await hk.configureBackgroundTypes(HEALTH_READ_TYPES, hk.UpdateFrequency.immediate);
  subscriptions = HEALTH_READ_TYPES.map((type) => hk.subscribeToChanges(type, scheduleSync));
};

export const stopHealthBackgroundSync = () => {
  subscriptions.forEach((s) => s.remove());
  subscriptions = [];
};
