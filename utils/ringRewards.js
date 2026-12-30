import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../lib/supabase';
import { awardXP } from '../lib/rewards';
import { getProfile } from '../lib/GetProfile';
import getTodayGoals, { isTodayPlanComplete } from '../components/home/todayGoals';
import getWeekGoals, { isWeekComplete } from '../components/home/weekGoals';
import { getActivityDateKey, getActivityDay, getWeekStartKey, getWeeklyTotals } from './activityHistory';
import { isOnline } from './connection';
import { getSavedMacros } from './dailyMacros';

// XP for completing a full ring on Home (amounts in lib/xpRewardConfig.js):
//   todayPlan  — once per day     nutrition — once per day     weeklyPlan — once per week
// and for reaching each weekly goal (cardio, steps, workouts) — once per week.
//
// checkRingRewards() is the only place these are awarded. Call it after anything is saved;
// it's safe to call as often as you like. What's been claimed is saved per user, and only
// after the XP was added, so a failed award is tried again on the next check. A claim is
// never undone, so editing or deleting an entry later doesn't take XP back or give it twice.

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const KEEP_CLAIMS = 14; // per reward
const WEEKLY_GOALS = { Cardio: 'weeklyCardioGoalMet', Steps: 'weeklyStepGoalMet', Workouts: 'weeklyWorkoutGoalMet' };
const WEEKLY = [...Object.values(WEEKLY_GOALS), 'weeklyPlan'];

const claimsKey = (userId) => `ringRewards:${userId}`;
const memory = {}; // userId → claims, in case saving them to the phone fails

const loadClaims = async (userId) => {
  const saved = JSON.parse((await AsyncStorage.getItem(claimsKey(userId))) || '{}');
  const merged = {};
  ['todayPlan', 'nutrition', ...WEEKLY].forEach((type) => {
    merged[type] = [...new Set([...(saved[type] || []), ...(memory[userId]?.[type] || [])])].sort().slice(-KEEP_CLAIMS);
  });
  return merged;
};

const saveClaim = async (userId, claims, type, period) => {
  claims[type] = [...claims[type], period];
  memory[userId] = claims;
  await AsyncStorage.setItem(claimsKey(userId), JSON.stringify(claims));
};

// ─── Telling Home ────────────────────────────────────────────────────────────
// Rewards earned while Home isn't showing (e.g. a background Apple Health sync)
// wait here until it is.

let listener = null;
let waiting = null;

const report = (earned) => {
  waiting = waiting
    ? { types: [...waiting.types, ...earned.types], xp: waiting.xp + earned.xp }
    : earned;
  if (!listener) return;
  const all = waiting;
  waiting = null;
  listener(all);
};

// callback({ types, xp })
export const onRingRewards = (callback) => {
  listener = callback;
  if (waiting) {
    const all = waiting;
    waiting = null;
    callback(all);
  }
  return () => { if (listener === callback) listener = null; };
};

// ─── The check ───────────────────────────────────────────────────────────────

// loaded (optional) — what Home already has, so it isn't fetched again:
//   { profile, totals: { dateKey, weekKey, day, week } }
const runCheck = async ({ profile: loadedProfile, totals } = {}) => {
  const now = new Date();
  const dateKey = getActivityDateKey(now);
  const weekKey = getWeekStartKey(now);
  const periods = { todayPlan: dateKey, nutrition: dateKey, ...Object.fromEntries(WEEKLY.map((type) => [type, weekKey])) };

  const { data: { session } } = await supabase.auth.getSession();
  const userId = session?.user?.id;
  if (!userId) return;

  const claims = await loadClaims(userId);
  const unclaimed = (type) => !claims[type].includes(periods[type]);
  if (!Object.keys(periods).some(unclaimed)) return;
  if (!(await isOnline())) return; // XP can't be added — the next check tries again

  const profile = loadedProfile || (await getProfile());
  if (!profile) return;

  const complete = [];

  if (unclaimed('todayPlan') || WEEKLY.some(unclaimed)) {
    // Home's numbers, unless the day or week has changed since they were loaded
    const fresh = totals?.dateKey === dateKey && totals?.weekKey === weekKey;
    const [day, week] = fresh ? [totals.day, totals.week] : await Promise.all([getActivityDay(dateKey), getWeeklyTotals(now)]);

    if (unclaimed('todayPlan')) {
      const saved = JSON.parse((await AsyncStorage.getItem('weeklyPlan')) || '{}');
      const plan = saved[DAYS[now.getDay()]] ?? null;
      if (isTodayPlanComplete(profile, plan, getTodayGoals(profile, { ...day, plan }, week))) complete.push('todayPlan');
    }
    const weekGoals = getWeekGoals(profile, week);
    weekGoals.forEach(({ label, value, goal }) => {
      const type = WEEKLY_GOALS[label];
      if (unclaimed(type) && goal > 0 && value >= goal) complete.push(type);
    });
    if (unclaimed('weeklyPlan') && isWeekComplete(weekGoals)) complete.push('weeklyPlan');
  }

  if (unclaimed('nutrition') && profile.calories > 0) {
    const macros = await getSavedMacros(dateKey);
    if (macros && Number(macros.calories) >= profile.calories) complete.push('nutrition');
  }

  const earned = { types: [], xp: 0 };
  for (const type of complete) {
    const result = await awardXP(type);
    if (!result.success) continue; // not claimed, so it's tried again next time
    earned.types.push(type);
    earned.xp += result.xpChanged;
    try {
      await saveClaim(userId, claims, type, periods[type]);
    } catch (err) {
      console.error('Ring reward claim save error:', err.message); // still remembered until the app closes
    }
  }
  if (earned.types.length) report(earned);
};

// One at a time, in order — two checks can never both award the same reward
let queue = Promise.resolve();
export const checkRingRewards = (loaded) => {
  queue = queue.then(() => runCheck(loaded)).catch((err) => console.error('Ring reward check error:', err.message));
  return queue;
};
