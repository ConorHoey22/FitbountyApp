import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { supabase } from '../lib/supabase';
import { getProfile } from '../lib/GetProfile';
import { getTodayTaskSummary } from '../components/MindDumpModal';
import { getActivityDay, getWeeklyTotals } from './activityHistory';
import { isAppleHealthConnected, syncTodayStepsFromHealth } from './appleHealth';
import { checkAndResetDailyMacros } from './dailyMacros';
import { onHealthSynced } from './healthSync';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const EMPTY_TOTALS = { steps: 0, cardio: 0, workouts: 0 };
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
  const [levelUp, setLevelUp] = useState(null); // new level to celebrate (null = none)

  const loadProfile = useCallback(async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const data = session?.user ? await getProfile() : null;
      const redirect = session?.user ? nextSetupScreen(data) : 'Login';
      if (redirect) {
        navigation.reset({ index: 0, routes: [{ name: redirect }] });
        return;
      }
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
  }, []);

  // Shows the saved totals straight away, then again if Apple Health had more steps
  const loadActivity = useCallback(async () => {
    const saved = loadTotals();
    try {
      const health = await syncTodayStepsFromHealth();
      if (health.xpResult?.leveledUp) setLevelUp(health.xpResult.newLevel);
      if (health.xpResult) loadProfile(); // new XP
      if (health.synced) await loadTotals();
    } catch (err) {
      console.error('Error syncing Apple Health steps:', err.message);
    }
    await saved;
    setTodayLoaded(true);
  }, [loadTotals, loadProfile]);

  const refresh = useCallback(() => Promise.all([loadMacros(), loadActivity(), loadTasks()]), [loadMacros, loadActivity, loadTasks]);

  // After something was logged or a goal changed
  const reload = useCallback(() => Promise.all([loadProfile(), loadActivity(), loadTasks()]), [loadProfile, loadActivity, loadTasks]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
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

      loadProfile();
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

      return () => {
        active = false;
        clearTimeout(midnightTimer);
        clearInterval(healthTimer);
        appState.remove();
        stopHealthUpdates();
      };
    }, [loadProfile, refresh])
  );

  return {
    profile, loading, macros, macroSetters, today, todayLoaded, week, weekStatus, tasks, levelUp,
    setLevelUp, retryProfile, loadProfile, loadTotals, loadTasks, refresh, reload,
  };
}
