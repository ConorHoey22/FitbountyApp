import { supabase } from '../lib/supabase';
import { awardXP } from '../lib/rewards';
import { cacheGet, cacheSet } from './offlineCache';
import { getActivityDateKey, getActivityDay, saveActivityDay } from './activityHistory';
import { checkRingRewards } from './ringRewards';

// Offline support for Workout Mode.
// - PRs are kept on the phone (per user) so placeholders and the PR check
//   work with no internet.
// - A workout finished offline is queued on the phone and uploaded later by
//   syncPendingWorkouts() (on app start, when the app comes back to the
//   foreground, and after each finished workout).

// Same rule as Workout Mode: heavier wins, then more reps at the same weight
const beatsPR = (a, b) =>
  !b || a.weight > b.weight || (a.weight === b.weight && a.reps > b.reps);

const setPRsKey = (userId) => `setPRs:${userId}`;
const personalRecordsKey = (userId) => `personalRecords:${userId}`;
const PENDING_KEY = 'pendingWorkouts';

// ─── PR caches ───────────────────────────────────────────────────────────────

// { [exercise_name]: { [setNumber]: { weight, reps } } }
export const getCachedSetPRs = async (userId) => (await cacheGet(setPRsKey(userId))) || {};

// Merge logged sets ([{ exercise_name, sets, weight, reps }]) into the cached per-set PRs
export const mergeSetPRs = async (userId, logs) => {
  const map = await getCachedSetPRs(userId);
  (logs ?? []).forEach((log) => {
    const entry = { weight: Number(log.weight) || 0, reps: Number(log.reps) || 0 };
    if (!map[log.exercise_name]) map[log.exercise_name] = {};
    if (beatsPR(entry, map[log.exercise_name][log.sets])) map[log.exercise_name][log.sets] = entry;
  });
  await cacheSet(setPRsKey(userId), map);
  return map;
};

// { [exercise_name]: { weight, reps } }
export const getCachedPersonalRecords = async (userId) => (await cacheGet(personalRecordsKey(userId))) || {};

// Merge PRs ([{ exercise_name, weight, reps }]) into the cached overall PRs
export const mergePersonalRecords = async (userId, prs) => {
  const map = await getCachedPersonalRecords(userId);
  (prs ?? []).forEach((pr) => {
    const entry = { weight: Number(pr.weight) || 0, reps: Number(pr.reps) || 0 };
    if (beatsPR(entry, map[pr.exercise_name])) map[pr.exercise_name] = entry;
  });
  await cacheSet(personalRecordsKey(userId), map);
  return map;
};

// ─── Saving a finished workout ───────────────────────────────────────────────

// payload: { id, userId, date, logRows, prRows, logsDone?, prsDone?, activityDone?, xpDone? }
// Each step is marked done as it succeeds, so a retry never saves anything twice.
const uploadWorkout = async (payload) => {
  if (!payload.logsDone) {
    if (payload.logRows.length > 0) {
      const { error } = await supabase.from('exercise_logs').insert(payload.logRows);
      if (error) throw error;
    }
    payload.logsDone = true;
  }

  if (!payload.prsDone) {
    for (const pr of payload.prRows) {
      const { error } = await supabase
        .from('personal_records')
        .upsert(pr, { onConflict: 'user_id, exercise_name' });
      if (error) throw error;
    }
    payload.prsDone = true;
  }

  if (!payload.activityDone) {
    // Count the workout on the day it was done (not the day it uploaded)
    const day = await getActivityDay(payload.date, payload.userId);
    await saveActivityDay({ ...day, workouts: day.workouts + 1 }, payload.userId);
    payload.activityDone = true;
  }

  // Same XP as logging a workout in Record Activity
  if (!payload.xpDone) {
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.user?.id !== payload.userId) throw new Error('Workout belongs to another account');
    const result = await awardXP('workout');
    if (!result.success) throw new Error('Workout XP not added');
    payload.xpDone = true;
    if (payload.date === getActivityDateKey()) todayXP += result.xpChanged;
  }
};

// ─── Telling Home ────────────────────────────────────────────────────────────

// XP just given for today's workouts, for Home's goal popup. Taking it clears it.
let todayXP = 0;
export const takeWorkoutXP = () => {
  const xp = todayXP;
  todayXP = 0;
  return xp;
};

// callback() when workouts finished offline have uploaded
let listener = null;
export const onWorkoutsUploaded = (callback) => {
  listener = callback;
  return () => { if (listener === callback) listener = null; };
};

const getPending = async () => (await cacheGet(PENDING_KEY)) || [];

// Save a finished workout. Uploads now if possible, otherwise queues it.
// Returns { offline: true } when it was queued.
export const saveFinishedWorkout = async (payload) => {
  // Keep the phone's PRs up to date either way
  await mergeSetPRs(payload.userId, payload.logRows);
  await mergePersonalRecords(payload.userId, payload.prRows);

  try {
    await uploadWorkout(payload);
    return { offline: false };
  } catch (err) {
    console.log('Workout saved offline, will upload later:', err.message);
    const pending = await getPending();
    pending.push(payload); // keeps any steps that did finish (logsDone etc.)
    await cacheSet(PENDING_KEY, pending);
    return { offline: true };
  }
};

// Upload any workouts finished offline. Safe to call often.
let syncing = false;
export const syncPendingWorkouts = async () => {
  if (syncing) return;
  syncing = true;
  try {
    const pending = await getPending();
    if (!pending.length) return;

    const uploaded = new Set();
    const tried = {};
    for (const payload of pending) {
      tried[payload.id] = payload; // keeps the done-flags of steps that finished
      try {
        await uploadWorkout(payload);
        uploaded.add(payload.id);
      } catch (err) {
        // still offline (or failed) — try again next time
      }
    }

    if (uploaded.size) {
      checkRingRewards();
      listener?.();
    }

    // Re-read so a workout queued while this was running isn't lost
    const latest = await getPending();
    await cacheSet(
      PENDING_KEY,
      latest.filter((p) => !uploaded.has(p.id)).map((p) => tried[p.id] ?? p)
    );
  } catch (err) {
    console.error('Pending workout sync error:', err.message);
  } finally {
    syncing = false;
  }
};
