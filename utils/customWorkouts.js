import { supabase } from '../lib/supabase';
import { withCache } from './offlineCache';

// The user's own workouts — Supabase tables `user_workouts` and
// `user_workout_exercises` (see supabase/custom_workouts.sql).
//
// Exercises are returned in the same shape as `tempWorkouts` rows
// ({ id, exercise_name, sets, reps, rest_timer }) so Workout Mode treats
// custom and template workouts the same. PRs match on exercise_name, so a
// custom "Bench Press" shares PRs with the template "Bench Press".

// Reps are stored as text ("8-10", or "10" when min = max). The Create / Edit
// screens ask for a min and max number instead, so nobody has to type the "-".
export const MAX_REPS = 100;

// "8-10" → { min: '8', max: '10' }, "10" → { min: '10', max: '10' }
export const parseReps = (text) => {
  const [min = '', max] = String(text ?? '').split('-').map((p) => p.trim());
  return { min, max: max ?? min };
};

// Returns the reps text, or throws an Error with a message to show the user
export const formatReps = (min, max) => {
  const lo = parseInt(min, 10);
  const hi = parseInt(max, 10);
  if (!lo || !hi) throw new Error('Enter both a min and max number of reps.');
  if (lo < 1 || hi > MAX_REPS) throw new Error(`Reps must be between 1 and ${MAX_REPS}.`);
  if (hi < lo) throw new Error('Max reps must be the same as or more than min reps.');
  return lo === hi ? String(lo) : `${lo}-${hi}`;
};

// Free limit — more will be a membership feature. Also enforced in the DB
// (trigger in supabase/custom_workouts.sql), so keep both in sync.
export const MAX_CUSTOM_WORKOUTS = 7;

// [{ id, workout_name, exercises: [{ id, exercise_name, sets, reps, rest_timer }] }], oldest first.
// The last good copy is kept on the phone (per user) for when there's no data / Wi-Fi.
export const getCustomWorkouts = async () => {
  const { data: { session } } = await supabase.auth.getSession();
  const userId = session?.user?.id;
  if (!userId) return [];

  return withCache(`customWorkouts:${userId}`, async () => {
    const { data, error } = await supabase
      .from('user_workouts')
      .select('id, workout_name, created_at, user_workout_exercises(id, position, exercise_name, sets, reps, rest_timer)')
      .order('created_at');

    if (error) throw error;
    return (data || []).map((w) => ({
      id: w.id,
      workout_name: w.workout_name,
      exercises: [...(w.user_workout_exercises || [])]
        .sort((a, b) => a.position - b.position)
        .map(({ position, ...ex }) => ex),
    }));
  });
};

// exercises: [{ exercise_name, sets, reps, rest_timer }] in order
export const createCustomWorkout = async (workoutName, exercises) => {
  const { data: workout, error } = await supabase
    .from('user_workouts')
    .insert({ workout_name: workoutName.trim() })
    .select('id')
    .single();

  if (error) {
    if (error.message?.includes('CUSTOM_WORKOUT_LIMIT')) {
      throw new Error(`You can save up to ${MAX_CUSTOM_WORKOUTS} custom workouts. Delete one to add another.`);
    }
    if (error.code === '23505') throw new Error('You already have a workout with that name.');
    throw error;
  }

  const rows = exercises.map((ex, i) => ({
    workout_id: workout.id,
    position: i,
    exercise_name: ex.exercise_name.trim(),
    sets: ex.sets,
    reps: String(ex.reps).trim(),
    rest_timer: ex.rest_timer,
  }));

  const { error: exError } = await supabase.from('user_workout_exercises').insert(rows);
  if (exError) {
    // Don't leave an empty workout behind
    await supabase.from('user_workouts').delete().eq('id', workout.id);
    throw exError;
  }

  return workout.id;
};

// Save an edited exercise list for a custom workout (used by Edit Workout in Workout Mode).
// `exercises` is the new list in order — existing rows keep their `id`, new ones have none.
// Removed rows are deleted, kept rows updated, new rows inserted.
// Returns the saved list ({ id, exercise_name, sets, reps, rest_timer }, in order).
// Logs and PRs aren't touched — they match on exercise_name, so new exercises get PRs too.
export const updateCustomWorkoutExercises = async (workoutId, exercises) => {
  const { data: current, error: currentError } = await supabase
    .from('user_workout_exercises')
    .select('id')
    .eq('workout_id', workoutId);
  if (currentError) throw currentError;

  const keepIds = new Set(exercises.filter((ex) => ex.id).map((ex) => ex.id));
  const removeIds = (current || []).map((r) => r.id).filter((id) => !keepIds.has(id));

  if (removeIds.length) {
    const { error } = await supabase.from('user_workout_exercises').delete().in('id', removeIds);
    if (error) throw error;
  }

  const saved = [];
  for (const [i, ex] of exercises.entries()) {
    const row = {
      position: i,
      exercise_name: ex.exercise_name.trim(),
      sets: ex.sets,
      reps: String(ex.reps).trim(),
      rest_timer: ex.rest_timer,
    };

    if (ex.id) {
      const { error } = await supabase.from('user_workout_exercises').update(row).eq('id', ex.id);
      if (error) throw error;
      saved.push({ id: ex.id, ...row });
    } else {
      const { data, error } = await supabase
        .from('user_workout_exercises')
        .insert({ workout_id: workoutId, ...row })
        .select('id')
        .single();
      if (error) throw error;
      saved.push({ id: data.id, ...row });
    }
  }

  return saved.map(({ position, ...ex }) => ex);
};

// Every exercise name already in use — template workouts (tempWorkouts) plus the
// user's custom workouts — sorted A–Z. Picking from these keeps names identical,
// so PRs (which match on exercise_name) carry over.
export const getExerciseNames = async () => {
  const [{ data: templates, error }, custom] = await Promise.all([
    supabase.from('tempWorkouts').select('exercise_name').not('exercise_name', 'is', null),
    getCustomWorkouts().catch(() => []),
  ]);
  if (error) throw error;

  const names = [
    ...(templates || []).map((r) => r.exercise_name),
    ...custom.flatMap((w) => w.exercises.map((ex) => ex.exercise_name)),
  ];

  // Unique, ignoring case/spaces — first spelling wins
  const byKey = new Map();
  names.forEach((n) => {
    const name = (n || '').trim();
    const key = name.toLowerCase();
    if (name && !byKey.has(key)) byKey.set(key, name);
  });
  return [...byKey.values()].sort((a, b) => a.localeCompare(b));
};

// Deletes the workout and its exercises (logs and PRs are kept)
export const deleteCustomWorkout = async (workoutId) => {
  const { error } = await supabase.from('user_workouts').delete().eq('id', workoutId);
  if (error) throw error;
};
