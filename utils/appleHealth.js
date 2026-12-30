import { Platform } from 'react-native';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getActivityDay, getActivityDateKey, saveActivityDay } from './activityHistory';
import { awardXP } from '../lib/rewards';
import { oneDecimal } from './oneDecimal';

// Apple Health (HealthKit) — reads today's:
// - steps (Apple Watch + iPhone) → today's daily_activity row
// - calories, protein, carbs, fat (logged in MyFitnessPal, or any app that shares food
//   to Health) → today's macros on the Nutrition Plan card (see utils/dailyMacros.js)
// - sleep, HRV and resting heart rate (Apple Watch) → My Health
//
// Needs a development / EAS build: HealthKit is a native module that Expo Go
// doesn't include, so everything here quietly does nothing in Expo Go and on Android.

const CONNECTED_KEY = 'fitbounty.appleHealth.connected';
const LAST_READ_KEY = 'fitbounty.appleHealth.lastRead'; // TEMP (Health debug) — when Health was last read
const STEPS = 'HKQuantityTypeIdentifierStepCount';
const NUTRITION = {
  calories: { id: 'HKQuantityTypeIdentifierDietaryEnergyConsumed', unit: 'kcal' },
  protein: { id: 'HKQuantityTypeIdentifierDietaryProtein', unit: 'g' },
  carbohydrates: { id: 'HKQuantityTypeIdentifierDietaryCarbohydrates', unit: 'g' },
  fats: { id: 'HKQuantityTypeIdentifierDietaryFatTotal', unit: 'g' },
};
const READ_TYPES = [STEPS, ...Object.values(NUTRITION).map((n) => n.id)];
export const HEALTH_READ_TYPES = READ_TYPES;

// Shown on My Health. Kept out of READ_TYPES, which also wakes the app to sync steps and food.
const SLEEP = 'HKCategoryTypeIdentifierSleepAnalysis';
const HRV = 'HKQuantityTypeIdentifierHeartRateVariabilitySDNN';
const RESTING_HR = 'HKQuantityTypeIdentifierRestingHeartRate';
const BODY_TYPES = [SLEEP, HRV, RESTING_HR];
const ASLEEP = [1, 3, 4, 5]; // asleep, core, deep, REM (0 = in bed, 2 = awake)

// Expo Go = "storeClient"
const isExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

export const isAppleHealthSupported = () => Platform.OS === 'ios' && !isExpoGo;

// Loaded only when supported — importing it in Expo Go would crash
let healthKit = null;
const getHealthKit = () => {
  if (!isAppleHealthSupported()) return null;
  if (!healthKit) healthKit = require('@kingstinct/react-native-healthkit');
  return healthKit.isHealthDataAvailable() ? healthKit : null;
};

export const isAppleHealthConnected = async () =>
  isAppleHealthSupported() && (await AsyncStorage.getItem(CONNECTED_KEY)) === '1';

// Shows Apple's permission sheet (read only: steps, calories/protein/carbs/fat, sleep, HRV, resting HR).
// Apple never tells apps whether read access was allowed — if a type was turned off,
// Health just returns 0 for it.
export const connectAppleHealth = async () => {
  const hk = getHealthKit();
  if (!hk) throw new Error('Apple Health is not available on this device.');
  await hk.requestAuthorization({ toRead: [...READ_TYPES, ...BODY_TYPES] });
  authorizedThisLaunch = true;
  await AsyncStorage.setItem(CONNECTED_KEY, '1');
  // Background updates: iOS wakes the app when any of these change (see utils/healthSync.js)
  await hk.configureBackgroundTypes(READ_TYPES, hk.UpdateFrequency.immediate);
};

// HealthKit crashes if the app queries a type it never asked permission for.
// Asking again is harmless: Apple only shows the sheet for types not asked about yet
// (e.g. nutrition, for someone who connected when only steps was read).
let authorizedThisLaunch = false;
const ensureAuthorized = async (hk) => {
  if (authorizedThisLaunch) return;
  await hk.requestAuthorization({ toRead: READ_TYPES });
  authorizedThisLaunch = true;
};

// Today's total for one quantity type — the WHOLE day (midnight → next midnight), not
// midnight → now: MyFitnessPal saves each meal at a set time of day (e.g. dinner in the
// evening), so food logged ahead for later meals would otherwise be missed.
const sumToday = async (hk, id, unit) => {
  const now = new Date();
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const stats = await hk.queryStatisticsForQuantity(id, ['cumulativeSum'], {
    filter: { date: { startDate: midnight, endDate: nextMidnight } },
    unit,
  });
  return stats?.sumQuantity?.quantity || 0;
};

export const disconnectAppleHealth = async () => {
  await AsyncStorage.removeItem(CONNECTED_KEY);
  const hk = getHealthKit();
  if (hk) await hk.clearBackgroundTypes(); // stop waking the app
};

// Total steps since midnight, from every source in Health (watch + phone, de-duplicated by Apple)
export const getTodayStepsFromHealth = async () => {
  const hk = getHealthKit();
  if (!hk) return 0;
  await ensureAuthorized(hk);
  const steps = Math.round(await sumToday(hk, STEPS, 'count'));
  AsyncStorage.setItem(LAST_READ_KEY, new Date().toISOString()); // TEMP (Health debug)
  return steps;
};

// Today's food totals in Health: { calories, protein, carbohydrates, fats }, or null
// when Apple Health isn't connected. MyFitnessPal writes these once its Apple Health
// sharing is turned on (MyFitnessPal → Settings → Sharing & Privacy → Apple Health).
export const getTodayNutritionFromHealth = async () => {
  if (!(await isAppleHealthConnected())) return null;
  const hk = getHealthKit();
  if (!hk) return null;
  await ensureAuthorized(hk);

  const keys = Object.keys(NUTRITION);
  const values = await Promise.all(keys.map((k) => sumToday(hk, NUTRITION[k].id, NUTRITION[k].unit)));
  AsyncStorage.setItem(LAST_READ_KEY, new Date().toISOString()); // TEMP (Health debug)
  return Object.fromEntries(keys.map((k, i) => [k, oneDecimal(values[i])]));
};

// Hours asleep last night (6pm yesterday → 6pm today), or null if there's no sleep saved.
// Sleep comes in many pieces, and two apps can save the same night, so overlaps count once.
const getSleepHours = async (hk) => {
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 18);
  const to = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 18);
  const samples = await hk.queryCategorySamples(SLEEP, {
    filter: { date: { startDate: from, endDate: to } },
    limit: 0, // all
    ascending: true,
  });

  let asleep = 0;
  let countedTo = from.getTime();
  samples
    .filter((s) => ASLEEP.includes(s.value))
    .map((s) => [new Date(s.startDate).getTime(), Math.min(new Date(s.endDate).getTime(), to.getTime())])
    .sort((a, b) => a[0] - b[0])
    .forEach(([start, end]) => {
      asleep += Math.max(0, end - Math.max(start, countedTo));
      countedTo = Math.max(countedTo, end);
    });
  return asleep ? Math.round(asleep / 360000) / 10 : null;
};

// Newest reading from the last 7 days, or null
const getLatest = async (hk, id, unit) => {
  const now = new Date();
  const weekAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7);
  const [latest] = await hk.queryQuantitySamples(id, {
    filter: { date: { startDate: weekAgo } },
    limit: 1,
    ascending: false,
    unit,
  });
  return latest ? Math.round(latest.quantity) : null;
};

// { sleepHours, hrv, restingHeartRate } for My Health (each null if Health has none),
// or null when Apple Health isn't connected. Anyone who connected before these were
// added is asked for them here, the first time they open My Health.
export const getBodyDataFromHealth = async () => {
  if (!(await isAppleHealthConnected())) return null;
  const hk = getHealthKit();
  if (!hk) return null;
  await hk.requestAuthorization({ toRead: BODY_TYPES });

  const [sleepHours, hrv, restingHeartRate] = await Promise.all([
    getSleepHours(hk),
    getLatest(hk, HRV, 'ms'),
    getLatest(hk, RESTING_HR, 'count/min'),
  ]);
  return { sleepHours, hrv, restingHeartRate };
};

// ── TEMP: Health debug (Settings → Health debug) ─────────────────────────────
// The raw responses from Apple Health, exactly as received, plus what FitBounty has stored.
// Delete this and components/HealthDebugModal.js when no longer needed.
export const getHealthDebugPayload = async () => {
  const payload = {
    time: new Date().toISOString(),
    supported: isAppleHealthSupported(),
    connected: await isAppleHealthConnected(),
    lastRead: await AsyncStorage.getItem(LAST_READ_KEY),
  };
  const hk = getHealthKit();
  if (!hk || !payload.connected) return payload;
  await ensureAuthorized(hk);

  const now = new Date();
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const types = { steps: { id: STEPS, unit: 'count' }, ...NUTRITION };

  payload.query = { startDate: midnight.toISOString(), endDate: nextMidnight.toISOString() };
  payload.raw = {};
  for (const [key, { id, unit }] of Object.entries(types)) {
    try {
      const res = await hk.queryStatisticsForQuantity(id, ['cumulativeSum'], {
        filter: { date: { startDate: midnight, endDate: nextMidnight } },
        unit,
      });
      // JSON round-trip — turns native objects (e.g. sources) into plain data
      payload.raw[key] = { identifier: id, response: JSON.parse(JSON.stringify(res ?? null)) };
    } catch (err) {
      payload.raw[key] = { identifier: id, error: err.message };
    }
  }
  return payload;
};

// Copies Health's step count into today's row, if it's higher than what's saved
// (so steps typed in by hand are never lowered). Cardio and workouts are kept as they are.
// Awards the steps XP the first time today's steps go from 0 to more than 0 — same rule
// as logging steps by hand. Returns { synced, steps, xpResult }.
// Several places can ask at the same moment, so a sync already running is shared: the XP
// is awarded once, and only the first caller gets xpResult.
let stepsSync = null;
export const syncTodayStepsFromHealth = () => {
  if (stepsSync) return stepsSync.then((result) => ({ ...result, xpResult: null }));
  stepsSync = copyTodayStepsFromHealth().finally(() => { stepsSync = null; });
  return stepsSync;
};

const copyTodayStepsFromHealth = async () => {
  if (!(await isAppleHealthConnected())) return { synced: false };

  const healthSteps = await getTodayStepsFromHealth();
  const today = await getActivityDay(getActivityDateKey());
  if (healthSteps <= today.steps) return { synced: false, steps: today.steps };

  await saveActivityDay({ ...today, steps: healthSteps });

  const xpResult = today.steps === 0 ? await awardXP('steps') : null;
  return { synced: true, steps: healthSteps, xpResult };
};
