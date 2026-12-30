import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { supabase } from '../lib/supabase';
import { getProfile } from '../lib/GetProfile';
import { REWARD_TYPES } from '../lib/xpRewardConfig';
import getTodayGoals from '../components/home/todayGoals';
import getWeekGoals from '../components/home/weekGoals';
import { getTodayTaskSummary } from '../components/MindDumpModal';
import { getActivityDateKey, getActivityDay, getWeekStartKey, getWeeklyTotals } from './activityHistory';
import { isAppleHealthConnected, syncTodayStepsFromHealth } from './appleHealth';
import { checkAndResetDailyMacros } from './dailyMacros';
import { onHealthSynced } from './healthSync';
import { onWorkoutsUploaded, takeWorkoutXP } from './offlineWorkouts';
import { checkRingRewards, onRingRewards } from './ringRewards';
import { takeNewHits } from './targetHits';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const EMPTY_TOTALS = { steps: 0, cardio: 0, workouts: 0 };
const RING_TITLES = {
  todayPlan: "Today's Plan",
  nutrition: 'Nutrition',
  weeklyCardioGoalMet: 'Weekly Cardio',
  weeklyStepGoalMet: 'Weekly Steps',
  weeklyWorkoutGoalMet: 'Weekly Workouts',
  weeklyPlan: 'Weekly Plan',
};
const HEALTH_CHECK_MS = 60 * 1000;

// Setup screen the user still has to finish, or null when Home can be shown.
// The order matters: profile → weekly plan → macros.
const nextSetupScreen = (profile) => {
  if (!profile?.UserHasEnteredTheirProfileDataTrigger) return 'CreateUserPlan';
  if (!profile.UserHasWeeklyPlanSetup) return 'PlanYourWeekScreen';
  if (!profile.UserHasMacros) return 'UpdateMacrosPlan';
  return null;
};

// Everything Home shows, loaded in one place:
// - on focus, when the app comes back to the foreground, and at midnight
// - every minute while it's open, if Apple Health is connected
// - when a background Apple Health sync saves new numbers
export default function useHomeData(navigation) {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [macros, setMacros] = useState({ calories: 0, protein: 0, carbohydrates: 0, fats: 0 });
  const [today, setToday] = useState({ name: DAYS[new Date().getDay()], plan: null, ...EMPTY_TOTALS });
  const [todayLoaded, setTodayLoaded] = useState(false);
  const [week, setWeek] = useState(EMPTY_TOTALS);
  const [weekStatus, setWeekStatus] = useState('loading'); // 'loading' | 'ready' | 'error'
  const [tasks, setTasks] = useState({ done: 0, total: 0 });
  const [goalsDone, setGoalsDone] = useState(null); // [{ title, xp }] to celebrate in a popup (null = none)
  const celebrate = useCallback((goals) => setGoalsDone((g) => [...(g || []), ...goals]), []);
  const focused = useRef(false);
  const shownWithXP = useRef(new Set()); // goals the XP popup already covered, so they aren't celebrated twice
  const profileLoad = useRef(null);
  const loaded = useRef({ profile: null, totals: null }); // what the XP check can use without fetching again

  const loadProfile = useCallback(async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const data = session?.user ? await getProfile() : null;
      const redirect = session?.user ? nextSetupScreen(data) : 'Login';
      if (redirect) {
        navigation.reset({ index: 0, routes: [{ name: redirect }] });
        return;
      }
      loaded.current.profile = data;
      setProfile(data);
    } catch (err) {
      console.error('Home load error:', err.message);
    }
    setLoading(false);
  }, [navigation]);

  const retryProfile = useCallback(() => {
    setLoading(true);
    return loadProfile();
  }, [loadProfile]);

  // One setter per macro — the shape checkAndResetDailyMacros and AddMacrosModal expect
  const macroSetters = useMemo(() => {
    const setter = (key) => (value) => setMacros((m) => (m[key] === value ? m : { ...m, [key]: value }));
    return {
      setCaloriesConsumed: setter('calories'),
      setProteinConsumed: setter('protein'),
      setCarbohydratesConsumed: setter('carbohydrates'),
      setFatsConsumed: setter('fats'),
    };
  }, []);

  const loadMacros = useCallback(
    () => checkAndResetDailyMacros(macroSetters).catch((err) => console.error('Daily macros failed:', err.message)),
    [macroSetters]
  );

  const loadTasks = useCallback(() => getTodayTaskSummary().then(setTasks), []);

  // Only the newest load may update the screen
  const latestTotals = useRef(0);

  // Today + this week, from daily_activity. After the first load the old numbers stay up while it refreshes.
  const loadTotals = useCallback(async () => {
    const id = ++latestTotals.current;
    const dateKey = getActivityDateKey();
    const weekKey = getWeekStartKey();
    setWeekStatus((s) => (s === 'ready' ? s : 'loading'));
    const [day, weekly, saved] = await Promise.allSettled([
      getActivityDay(),
      getWeeklyTotals(),
      AsyncStorage.getItem('weeklyPlan').then((json) => (json ? JSON.parse(json) : {})),
    ]);
    if (id !== latestTotals.current) return;

    [day, weekly, saved].forEach((r) => {
      if (r.status === 'rejected') console.error('Activity load error:', r.reason?.message);
    });
    const name = DAYS[new Date().getDay()];
    setToday((t) => ({
      ...t,
      ...(day.status === 'fulfilled' && day.value),
      name,
      plan: saved.status === 'fulfilled' ? saved.value[name] ?? null : t.plan,
    }));
    if (weekly.status === 'fulfilled') setWeek(weekly.value);
    setWeekStatus(weekly.status === 'fulfilled' ? 'ready' : 'error');
    loaded.current.totals = day.status === 'fulfilled' && weekly.status === 'fulfilled'
      ? { dateKey, weekKey, day: day.value, week: weekly.value, plan: saved.status === 'fulfilled' ? saved.value[name] ?? null : null }
      : null;
  }, []);

  // Shows the saved totals straight away, then again if Apple Health had more steps
  const loadActivity = useCallback(async () => {
    const saved = loadTotals();
    const xp = {};
    try {
      const health = await syncTodayStepsFromHealth();
      if (health.xpResult) loadProfile(); // new XP
      if (health.xpResult?.success) xp.Steps = health.xpResult.xpChanged;
      if (health.synced) await loadTotals();
    } catch (err) {
      console.error('Error syncing Apple Health steps:', err.message);
    }
    await saved;
    setTodayLoaded(true);
    return xp;
  }, [loadTotals, loadProfile]);

  // Once today's values have loaded, and after food is added: XP for completed rings
  // (utils/ringRewards.js), then the popup for each daily and weekly goal.
  // xp: what was just given for each, e.g. { Cardio: 50 } — shown in the goal popup
  const checkRewards = useCallback(async (xp = {}) => {
    await profileLoad.current; // when Home opens, the goals come from the profile
    const now = { ...loaded.current };
    await checkRingRewards(now);
    if (!focused.current || !now.profile || !now.totals) return; // not on screen → next time Home opens
    const { day, week: weekly, plan, dateKey, weekKey } = now.totals;
    const workoutXP = takeWorkoutXP(); // from Workout Mode
    if (workoutXP) xp = { ...xp, Workout: (xp.Workout || 0) + workoutXP };
    const hits = await takeNewHits([
      ...getTodayGoals(now.profile, { ...day, plan }, weekly).map(({ title, hit }) => ({ title, hit, period: dateKey })),
      ...getWeekGoals(now.profile, weekly).map(({ label, value, goal }) => ({ title: `Weekly ${label}`, hit: goal > 0 && value >= goal, period: weekKey })),
    ]);
    const fresh = hits.filter((title) => !shownWithXP.current.has(title));
    shownWithXP.current.clear();
    if (fresh.length) celebrate(fresh.map((title) => ({ title, xp: xp[title] || 0 })));
  }, [celebrate]);

  const refresh = useCallback(async () => {
    const [, healthXP] = await Promise.all([loadMacros(), loadActivity(), loadTasks()]);
    checkRewards(healthXP);
  }, [loadMacros, loadActivity, loadTasks, checkRewards]);

  // After something was logged or a goal changed. xp: what logging it gave, e.g. { Cardio: 50 }
  const reload = useCallback(async (xp) => {
    const [, healthXP] = await Promise.all([loadProfile(), loadActivity(), loadTasks()]);
    checkRewards({ ...healthXP, ...xp });
  }, [loadProfile, loadActivity, loadTasks, checkRewards]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      focused.current = true;
      let midnightTimer;
      let healthTimer;

      const scheduleMidnight = () => {
        clearTimeout(midnightTimer);
        const midnight = new Date();
        midnight.setHours(24, 0, 0, 0);
        midnightTimer = setTimeout(() => {
          refresh();
          scheduleMidnight();
        }, midnight.getTime() - Date.now());
      };

      profileLoad.current = loadProfile();
      refresh();
      scheduleMidnight();

      const appState = AppState.addEventListener('change', (state) => {
        if (state !== 'active') {
          clearTimeout(midnightTimer);
          return;
        }
        refresh();
        scheduleMidnight();
      });

      isAppleHealthConnected().then((connected) => {
        if (!connected || !active) return;
        healthTimer = setInterval(() => {
          if (AppState.currentState === 'active') refresh();
        }, HEALTH_CHECK_MS);
      });

      const stopHealthUpdates = onHealthSynced(refresh);
      const stopUploads = onWorkoutsUploaded(() => reload()); // new XP and workouts
      const stopRewards = onRingRewards((earned) => {
        celebrate(earned.types.map((type) => ({ title: RING_TITLES[type], xp: REWARD_TYPES[type].xp })));
        earned.types.forEach((type) => shownWithXP.current.add(RING_TITLES[type]));
        loadProfile(); // new XP
      });

      return () => {
        active = false;
        focused.current = false;
        clearTimeout(midnightTimer);
        clearInterval(healthTimer);
        appState.remove();
        stopHealthUpdates();
        stopUploads();
        stopRewards();
      };
    }, [loadProfile, refresh, reload, celebrate])
  );

  return {
    profile, loading, macros, macroSetters, today, todayLoaded, week, weekStatus, tasks, goalsDone,
    setGoalsDone, checkRewards, retryProfile, loadProfile, loadTotals, loadTasks, refresh, reload,
  };
}
