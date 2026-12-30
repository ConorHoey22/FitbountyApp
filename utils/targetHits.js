import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../lib/supabase';

// Which goals have just been reached: today's Steps / Cardio / Workout and the week's Steps /
// Cardio / Workouts. Each is celebrated once per day or week — not again after reopening the
// app. If it drops below its goal and is reached again, it's celebrated again.

const hitsKey = (userId) => `targetHits:${userId}`;

// goals: [{ title, hit, period }] — period is the day or week the goal is for
const take = async (goals) => {
  const { data: { session } } = await supabase.auth.getSession();
  const userId = session?.user?.id;
  if (!userId) return [];

  // { title: period it was last celebrated for }
  let shown = JSON.parse((await AsyncStorage.getItem(hitsKey(userId))) || '{}');
  if (Array.isArray(shown.goals)) shown = Object.fromEntries(shown.goals.map((title) => [title, shown.date])); // older format

  const next = { ...shown };
  const fresh = [];
  goals.forEach(({ title, hit, period }) => {
    if (!hit) delete next[title];
    else if (next[title] !== period) {
      next[title] = period;
      fresh.push(title);
    }
  });
  if (JSON.stringify(next) !== JSON.stringify(shown)) await AsyncStorage.setItem(hitsKey(userId), JSON.stringify(next));
  return fresh;
};

// One at a time, so two checks can't both play the same goal
let queue = Promise.resolve();
export const takeNewHits = (goals) => {
  queue = queue.then(() => take(goals)).catch((err) => {
    console.error('Target hit check error:', err.message);
    return [];
  });
  return queue;
};
