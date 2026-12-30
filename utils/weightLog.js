import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../lib/supabase';
import { getProfile } from '../lib/GetProfile';
import { awardXP } from '../lib/rewards';
import { getActivityDateKey } from './activityHistory';
import { isOnline } from './connection';

// Weight Tracker entries, saved on this phone for each account:
//   { entries: [{ date, weight (kg) }] oldest first, xpDay: the last day that earned XP }

const EMPTY = { entries: [], xpDay: null };

const getKey = async () => {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.user) throw new Error('Not signed in');
  return `weights:${session.user.id}`;
};

const read = async (key) => ({ ...EMPTY, ...JSON.parse((await AsyncStorage.getItem(key)) || '{}') });

// One change at a time, so two can't overwrite each other or both earn the day's XP
let queue = Promise.resolve();
const inTurn = (change) => {
  const result = queue.then(change);
  queue = result.catch(() => {});
  return result;
};

// { weights, xpToday } — starts with the weight entered during setup, if there is one
export const loadWeights = async () => {
  const { entries, xpDay } = await read(await getKey());
  const profile = await getProfile().catch(() => null);
  const start = Number(profile?.startingWeight);
  return {
    weights: start > 0 ? [{ date: profile.created_at, weight: start }, ...entries] : entries,
    xpToday: xpDay === getActivityDateKey(),
  };
};

export const addWeight = (weight) => inTurn(async () => {
  const key = await getKey();
  const saved = await read(key);
  await AsyncStorage.setItem(key, JSON.stringify({ ...saved, entries: [...saved.entries, { date: new Date().toISOString(), weight }] }));
});

// XP for logging today's weight, once a day. Safe to call any time: it only counts as earned
// once the XP was added, so with no internet it's tried again. Returns the XP given (0 = none).
export const claimWeightXP = () => inTurn(async () => {
  const key = await getKey();
  const saved = await read(key);
  const today = getActivityDateKey();
  const loggedToday = saved.entries.some((e) => getActivityDateKey(new Date(e.date)) === today);
  if (!loggedToday || saved.xpDay === today || !(await isOnline())) return 0;

  const result = await awardXP('weight');
  if (!result.success) return 0;
  await AsyncStorage.setItem(key, JSON.stringify({ ...saved, xpDay: today }));
  return result.xpChanged;
});
