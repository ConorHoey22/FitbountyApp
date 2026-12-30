import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  Modal,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';

import { supabase } from '../lib/supabase';
import { font } from '../utils/fonts';
import useTabBarSpace from '../utils/useTabBarSpace';
import { getActivityDateKey } from '../utils/activityHistory';
import { getActiveWorkout, saveActiveWorkout, clearActiveWorkout } from '../utils/activeWorkout';
import { updateCustomWorkoutExercises } from '../utils/customWorkouts';
import { getCachedSetPRs, mergeSetPRs, getCachedPersonalRecords, mergePersonalRecords, saveFinishedWorkout, syncPendingWorkouts } from '../utils/offlineWorkouts';
import { scheduleRestNotification, cancelRestNotification } from '../utils/restNotifications';
import { cardSurface } from '../components/home/Card';
import { HomeButton, color, radius, space, type } from '../components/homeDesign';
import { M, modalStyles as ms } from '../components/modalTheme';
import EditWorkoutModal from '../components/EditWorkoutModal';
import DoneInput from '../components/NumpadDone';
import RestTimer from '../components/RestTimer';
import ScreenBackground from '../components/ScreenBackground';
import ScreenLogo from '../components/ScreenLogo';
import Timer from '../components/Timer';

const PR_COLOR = '#F59E0B'; // amber — new personal record
const NOTES_MAX_LENGTH = 100;
const NOTES_MAX_LINES = 3;
const NOTES_STORAGE_KEY = 'exerciseNotes'; // AsyncStorage: { [exercise id]: note } — kept on this device

// Does set `a` beat PR `b`? Heavier weight always wins (101kg × 1 beats 100kg × 5);
// at the same weight, more reps wins (100kg × 6 beats 100kg × 5).
const beatsPR = (a, b) =>
  !b || a.weight > b.weight || (a.weight === b.weight && a.reps > b.reps);

export default function WorkoutModeScreen() {
  const insets = useSafeAreaInsets();
  const tabSpace = useTabBarSpace(); // room for the floating tab bar

  const navigation = useNavigation();
  const route = useRoute();

  const { workoutName, exercises: rawExercises = [], customWorkoutId = null } = route.params ?? {};

  const workouts = rawExercises.map((ex, i) => ({
    id: ex.id ?? i,
    name: ex.exercise_name ?? 'Unknown',
    sets: parseInt(ex.sets) || 3,
    reps: ex.reps ?? '-',
    pr: null,
    restTimer: ex.rest_timer ?? 20,
  }));

  const totalSets = workouts.reduce((acc, w) => acc + w.sets, 0);

  const [loading, setLoading] = useState(false);
  const [profile, setProfile] = useState(null);
  const [profileUnitMeasurement, setProfileUnitMeasurement] = useState('kg');
  const [setPRs, setSetPRs] = useState({}); // exercise_name → { setNumber → { weight, reps } } — best ever for each set, shown as input placeholders
  const [newSetPRs, setNewSetPRs] = useState([]); // sets in this workout that beat that set's PR
  const [completedSets, setCompletedSets] = useState({});
  const [focusedInput, setFocusedInput] = useState(null);
  const [startedAt, setStartedAt] = useState(null); // workout timer start (ms) — set by Start or the first completed set
  const [pausedAt, setPausedAt] = useState(null); // workout timer paused at (ms), null while running
  const [pausedMs, setPausedMs] = useState(0);    // total time paused before that — taken off the workout time
  const [sessionReady, setSessionReady] = useState(false); // saved session checked — don't save over it before then
  const sessionNameRef = useRef(null); // which workout the entered data belongs to
  const [restEndsAt, setRestEndsAt] = useState(null); // when the current rest finishes (ms) — saved with the session
  const isResting = !!restEndsAt; // rest timer replaces the workout timer while counting down

  // Start a rest: countdown from the clock + a phone notification when it's over
  // (arrives even if the app is in the background or the phone is locked)
  const startRest = (seconds) => {
    const endsAt = Date.now() + (seconds || 180) * 1000;
    setRestEndsAt(endsAt);
    scheduleRestNotification(endsAt);
  };
  const stopRest = () => {
    setRestEndsAt(null);
    cancelRestNotification();
  };
  const [currentWorkout, setCurrentWorkout] = useState(null);
  const [currentSetIndex, setCurrentSetIndex] = useState(null);
  const [enteredWeight, setEnteredWeight] = useState({});
  const [enteredReps, setEnteredReps] = useState({});
  const [notes, setNotes] = useState({}); // workout.id → note text (max NOTES_MAX_LENGTH)
  const savedNotesRef = useRef({}); // every exercise's saved note (AsyncStorage copy)
  const [showSummaryModal, setShowSummaryModal] = useState(false);
  const [summaryData, setSummaryData] = useState([]);
  const [newPRs, setNewPRs] = useState([]);
  const [isSaving, setIsSaving] = useState(false);
  const [defaultXPRewardAmount, setDefaultXPRewardAmount] = useState();
  const [showEditModal, setShowEditModal] = useState(false); // Edit Workout (custom workouts only)

  // Count total completed sets for progress
  const totalCompleted = Object.values(completedSets).reduce((acc, sets) => {
    return acc + Object.values(sets).filter(Boolean).length;
  }, 0);
  const progressPct = totalSets > 0 ? Math.round((totalCompleted / totalSets) * 100) : 0;

  // Restore the workout in progress (if it's this workout); a different workout starts fresh
  useEffect(() => {
    let cancelled = false;
    setSessionReady(false);
    sessionNameRef.current = null;
    getActiveWorkout()
      .then((session) => {
        if (cancelled) return;
        const resume = session?.workoutName === workoutName ? session : null;
        setCompletedSets(resume?.completedSets ?? {});
        setEnteredWeight(resume?.enteredWeight ?? {});
        setEnteredReps(resume?.enteredReps ?? {});
        setStartedAt(resume?.startedAt ?? null);
        setPausedAt(resume?.pausedAt ?? null);
        setPausedMs(resume?.pausedMs ?? 0);
        // Rest still running from before (app was closed / in the background)? Carry on with it
        const savedRest = resume?.restEndsAt && resume.restEndsAt > Date.now() ? resume.restEndsAt : null;
        setRestEndsAt(savedRest);
        if (!savedRest) cancelRestNotification();
        sessionNameRef.current = workoutName;
      })
      .catch((err) => console.error('Active workout load error:', err.message))
      .finally(() => { if (!cancelled) setSessionReady(true); });
    return () => { cancelled = true; };
  }, [workoutName]);

  // Exit — discard the workout in progress (e.g. the wrong workout was started)
  const handleExit = () => {
    Alert.alert(
      'Exit workout?',
      'Everything entered for this workout will be discarded.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Discard',
          style: 'destructive',
          onPress: async () => {
            try {
              await clearActiveWorkout();
            } catch (err) {
              console.error('Active workout clear error:', err.message);
            }
            stopRest();
            setCompletedSets({});
            setEnteredWeight({});
            setEnteredReps({});
            setStartedAt(null);
            setPausedAt(null);
            setPausedMs(0);
            navigation.navigate('Workouts');
          },
        },
      ]
    );
  };

  // Save the workout in progress whenever something is entered
  useEffect(() => {
    if (!sessionReady || !workoutName || sessionNameRef.current !== workoutName) return;
    const hasData = startedAt || Object.keys(completedSets).length ||
      Object.keys(enteredWeight).length || Object.keys(enteredReps).length;
    if (!hasData) return;
    saveActiveWorkout({ workoutName, exercises: rawExercises, customWorkoutId, completedSets, enteredWeight, enteredReps, startedAt, pausedAt, pausedMs, restEndsAt })
      .catch((err) => console.error('Active workout save error:', err.message));
  }, [sessionReady, completedSets, enteredWeight, enteredReps, startedAt, pausedAt, pausedMs, restEndsAt, rawExercises]);

  // Workout timer — pause / resume (time paused isn't counted)
  const pauseWorkoutTimer = () => setPausedAt((prev) => prev ?? Date.now());
  const resumeWorkoutTimer = () => {
    if (!pausedAt) return;
    setPausedMs((prev) => prev + (Date.now() - pausedAt));
    setPausedAt(null);
  };

  // Tap the rest timer → end the rest now and carry on with the workout
  // (back to the workout timer, resumed if it was paused)
  const skipRest = () => {
    stopRest();
    resumeWorkoutTimer();
  };

  // Edit Workout (custom only) — save the new exercise list to Supabase, then update this session.
  // PRs match on exercise_name, so newly added exercises get PRs like any other.
  const handleSaveEdit = async (draft) => {
    const saved = await updateCustomWorkoutExercises(customWorkoutId, draft);

    // Drop entered data for removed exercises and for sets that no longer exist
    const setsById = {};
    saved.forEach((ex) => { setsById[ex.id] = parseInt(ex.sets) || 3; });
    const keepSet = (exId, index) => setsById[exId] != null && Number(index) < setsById[exId];

    setCompletedSets((prev) => {
      const next = {};
      Object.entries(prev).forEach(([exId, bySet]) => {
        if (setsById[exId] == null) return;
        next[exId] = Object.fromEntries(Object.entries(bySet).filter(([i]) => keepSet(exId, i)));
      });
      return next;
    });
    const pruneEntered = (prev) => Object.fromEntries(
      Object.entries(prev).filter(([key]) => {
        const cut = key.lastIndexOf('-');
        return keepSet(key.slice(0, cut), key.slice(cut + 1));
      })
    );
    setEnteredWeight(pruneEntered);
    setEnteredReps(pruneEntered);

    navigation.setParams({ exercises: saved });
    setShowEditModal(false);

    // Set PR placeholders for any newly added exercises
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const userId = session?.user?.id;
      if (!userId) return;
      const names = saved.map((ex) => ex.exercise_name);
      try {
        const { data: logs, error: logsError } = await supabase
          .from('exercise_logs')
          .select('exercise_name, sets, weight, reps')
          .eq('user_id', userId)
          .in('exercise_name', names);
        if (logsError) throw logsError;
        setSetPRs(await mergeSetPRs(userId, logs));
      } catch (err) {
        setSetPRs(await getCachedSetPRs(userId));
      }
    } catch (err) {
      console.error('Set PR refresh error:', err.message);
    }
  };

  // Notes saved last time for these exercises
  useEffect(() => {
    AsyncStorage.getItem(NOTES_STORAGE_KEY)
      .then((json) => {
        const saved = json ? JSON.parse(json) : {};
        savedNotesRef.current = saved;
        const forThisWorkout = {};
        workouts.forEach((w) => {
          if (saved[w.id]) forThisWorkout[w.id] = saved[w.id];
        });
        setNotes(forThisWorkout);
      })
      .catch((err) => console.error('Notes load error:', err.message));
  }, [workoutName]); // reload when a different workout is opened

  // Max NOTES_MAX_LINES lines; saved straight away so it's there next time
  const updateNote = async (exerciseId, text) => {
    const note = text.split('\n').slice(0, NOTES_MAX_LINES).join('\n');
    setNotes(prev => ({ ...prev, [exerciseId]: note }));
    try {
      // Update the in-memory copy, then write it — avoids lost keystrokes from overlapping reads
      const saved = savedNotesRef.current;
      if (note.trim()) saved[exerciseId] = note;
      else delete saved[exerciseId];
      await AsyncStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(saved));
    } catch (err) {
      console.error('Notes save error:', err.message);
    }
  };

  useEffect(() => {
    const load = async () => {
      try {
        setLoading(true);
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.user) {
          navigation.reset({ index: 0, routes: [{ name: 'Login' }] });
          return;
        }
        const userId = session.user.id;

        // Profile (saved copy is used offline). If there's none at all, carry on with
        // defaults so the workout can still be done.
        const { getProfile } = await import('../lib/GetProfile');
        const profileData = await getProfile(userId).catch(() => null);
        setProfile(profileData ?? {});
        setProfileUnitMeasurement(profileData?.unitMeasurement ?? 'kg');

        // PR for each set — the best ever logged (exercise_logs) for that exercise + set number.
        // Merged into the phone's copy; offline, the phone's copy is used.
        const names = workouts.map((w) => w.name);
        if (names.length) {
          try {
            const { data: logs, error: logsError } = await supabase
              .from('exercise_logs')
              .select('exercise_name, sets, weight, reps')
              .eq('user_id', userId)
              .in('exercise_name', names);
            if (logsError) throw logsError;
            setSetPRs(await mergeSetPRs(userId, logs));
          } catch (err) {
            console.log('Set PRs offline — using saved copy:', err.message);
            setSetPRs(await getCachedSetPRs(userId));
          }
        }
      } catch (err) {
        console.error('WorkoutModeScreen load error:', err.message);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [workoutName]); // reload when a different workout is opened

  const toggleSetCompletion = (workout, setIndex) => {
    setCurrentWorkout(workout);
    setCurrentSetIndex(setIndex);
    const alreadyCompleted = completedSets[workout.id]?.[setIndex];
    setCompletedSets(prev => ({
      ...prev,
      [workout.id]: { ...prev[workout.id], [setIndex]: !alreadyCompleted },
    }));
    if (!alreadyCompleted) {
      // Set done — close the keyboard so the lime "current set" border moves on to the next set
      Keyboard.dismiss();
      setFocusedInput(null);
      startRest(workout.restTimer);
      setStartedAt(prev => prev ?? Date.now());
    } else {
      stopRest();
    }
  };

  const toggleWorkoutComplete = async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.user) return;
      const userId = session.user.id;

      const completedEntries = [];
      workouts.forEach((workout) => {
        const setsForWorkout = completedSets[workout.id] ?? {};
        Object.entries(setsForWorkout).forEach(([setIndex, isDone]) => {
          if (!isDone) return;
          const key = `${workout.id}-${setIndex}`;
          completedEntries.push({
            workout, setIndex: parseInt(setIndex),
            weight: parseFloat(enteredWeight[key]) || 0,
            reps: parseFloat(enteredReps[key]) || 0,
          });
        });
      });

      const bestPerExercise = {};
      completedEntries.forEach(({ workout, weight, reps }) => {
        const prev = bestPerExercise[workout.name];
        if (beatsPR({ weight, reps }, prev)) {
          bestPerExercise[workout.name] = { workout, weight, reps };
        }
      });

      // Current overall PRs — merged into the phone's copy; offline, the phone's copy is used
      const exerciseNames = Object.keys(bestPerExercise);
      let prMap;
      try {
        const { data: existingPRs, error: prFetchError } = await supabase
          .from('personal_records')
          .select('exercise_name, weight, reps')
          .eq('user_id', userId)
          .in('exercise_name', exerciseNames);
        if (prFetchError) throw prFetchError;
        prMap = await mergePersonalRecords(userId, existingPRs);
      } catch (err) {
        console.log('PRs offline — using saved copy:', err.message);
        prMap = await getCachedPersonalRecords(userId);
      }

      // Overall best per exercise (personal_records)
      const detectedNewPRs = [];
      for (const [name, best] of Object.entries(bestPerExercise)) {
        const existing = prMap[name];
        const isNewPR = beatsPR(best, existing);
        if (isNewPR) detectedNewPRs.push({ exercise_name: name, weight: best.weight, reps: best.reps });
      }

      // Per set — each set compared with that set's own PR (e.g. Set 3 vs your best Set 3)
      const detectedSetPRs = completedEntries
        .filter(({ workout, setIndex, weight, reps }) =>
          beatsPR({ weight, reps }, setPRs[workout.name]?.[setIndex + 1]))
        .map(({ workout, setIndex }) => ({ exercise_name: workout.name, setNumber: setIndex + 1 }));

      const summary = workouts.map((workout) => {
        const setsData = Object.entries(completedSets[workout.id] ?? {})
          .filter(([, done]) => done)
          .map(([setIndex]) => {
            const key = `${workout.id}-${setIndex}`;
            return { setNumber: parseInt(setIndex) + 1, weight: parseFloat(enteredWeight[key]) || 0, reps: parseFloat(enteredReps[key]) || 0 };
          });
        const isNewPR = detectedSetPRs.some((p) => p.exercise_name === workout.name);
        return { workout, setsData, isNewPR };
      });

      setSummaryData(summary);
      setNewPRs(detectedNewPRs);
      setNewSetPRs(detectedSetPRs);
      setShowSummaryModal(true);
    } catch (err) {
      console.error('toggleWorkoutComplete error:', err.message);
    }
  };

  const submitWorkout = async () => {
    try {
      setIsSaving(true);
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.user) return;
      const userId = session.user.id;

      const logRows = [];
      workouts.forEach((workout) => {
        const setsForWorkout = completedSets[workout.id] ?? {};
        Object.entries(setsForWorkout).forEach(([setIndex, isDone]) => {
          if (!isDone) return;
          const key = `${workout.id}-${setIndex}`;
          logRows.push({
            user_id: userId, exercise_name: workout.name,
            sets: parseInt(setIndex) + 1,
            reps: parseFloat(enteredReps[key]) || 0,
            weight: parseFloat(enteredWeight[key]) || 0,
          });
        });
      });

      const prRows = newPRs.map((pr) => {
        const matchedWorkout = workouts.find(w => w.name === pr.exercise_name);
        return { user_id: userId, exerciseID: matchedWorkout?.id, exercise_name: pr.exercise_name, weight: pr.weight, reps: pr.reps };
      });

      // Logs, PRs and +1 to today's workout goal on Home. Uploads now, or — with
      // no data / Wi-Fi — saves on the phone and uploads when back online.
      const { offline } = await saveFinishedWorkout({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        userId,
        date: getActivityDateKey(),
        logRows,
        prRows,
      });

      await clearActiveWorkout(); // saved — nothing left in progress
      stopRest();
      setShowSummaryModal(false);

      if (offline) {
        Alert.alert('Saved offline', "No internet right now. Your workout is saved on your phone and will upload when you're back online.");
      } else {
        syncPendingWorkouts(); // online — upload any older offline workouts too
      }


      // Reward functionality & Update Users Stats/Records 

      setDefaultXPRewardAmount(100);
      navigation.reset({ index: 0, routes: [{ name: 'Home' }] });
    } catch (err) {
      console.error('submitWorkout error:', err.message);
    } finally {
      setIsSaving(false);
    }
  };

  // Handlers that never change, so typing in one set only redraws that set
  const latest = useRef({});
  latest.current = { workouts, toggleSetCompletion, updateNote };
  const on = useMemo(() => ({
    focus: setFocusedInput,
    blur: () => setFocusedInput(null),
    reps: (key, val) => setEnteredReps((prev) => ({ ...prev, [key]: val })),
    weight: (key, val) => setEnteredWeight((prev) => ({ ...prev, [key]: val })),
    note: (id, text) => latest.current.updateNote(id, text),
    toggle: (id, index) => latest.current.toggleSetCompletion(latest.current.workouts.find((w) => w.id === id), index),
  }), []);

  if (!profile) {
    return (
      <View style={[styles.container, styles.center]}>
        <ScreenBackground />
        <ActivityIndicator size="large" color={color.accent} />
      </View>
    );
  }

  // The set the user is on: the row they're typing in, otherwise the first set
  // (in workout order) that isn't ticked yet. Shown with a lime border.
  let focusedRowKey = focusedInput && !focusedInput.endsWith('-notes')
    ? focusedInput.replace(/-(reps|weight)$/, '')
    : null;
  if (focusedRowKey) {
    const [wId, setIdx] = [focusedRowKey.slice(0, focusedRowKey.lastIndexOf('-')), focusedRowKey.slice(focusedRowKey.lastIndexOf('-') + 1)];
    if (completedSets[wId]?.[setIdx]) focusedRowKey = null; // ticked — move on
  }
  let nextSetKey = null;
  for (const w of workouts) {
    for (let i = 0; i < w.sets && !nextSetKey; i++) {
      if (!completedSets[w.id]?.[i]) nextSetKey = `${w.id}-${i}`;
    }
    if (nextSetKey) break;
  }
  const currentSetKey = focusedRowKey ?? nextSetKey;

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />
      <ScreenBackground />

      {/* ── Stays on screen: timer, exit, workout name and progress ── */}
      <View style={[styles.header, { paddingTop: insets.top + space(1) }]}>
        <View style={styles.topRow}>
          <ScreenLogo style={styles.logo} />
          {isResting ? (
            // Tap it to end the rest early
            <Pressable style={({ pressed }) => [styles.pill, pressed && styles.pressed]} onPress={skipRest} hitSlop={6} accessibilityRole="button" accessibilityHint="Ends the rest">
              <RestTimer endsAt={restEndsAt} onTimerComplete={() => setRestEndsAt(null)} />
            </Pressable>
          ) : (
            <Timer
              startedAt={startedAt}
              pausedAt={pausedAt}
              pausedMs={pausedMs}
              onStart={() => setStartedAt(Date.now())}
              onPause={pauseWorkoutTimer}
              onResume={resumeWorkoutTimer}
            />
          )}
          <Pressable style={({ pressed }) => [styles.pill, pressed && styles.pressed]} onPress={handleExit} hitSlop={6} accessibilityRole="button">
            <Ionicons name="close" size={16} color={color.danger} />
            <Text style={styles.exitText}>Exit</Text>
          </Pressable>
        </View>

        <View style={styles.titleRow}>
          <Text style={styles.title} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.7} accessibilityRole="header">
            {workoutName ?? 'Workout'}
          </Text>
          {customWorkoutId && (
            <HomeButton size="sm" icon="create-outline" label="Edit Workout" style={styles.quiet} onPress={() => setShowEditModal(true)} />
          )}
        </View>

        <View style={styles.progress} accessible accessibilityLabel={`Progress ${progressPct}%`}>
          <Text style={type.label}>Progress</Text>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${progressPct}%` }]} />
          </View>
          <Text style={styles.percent}>{progressPct}%</Text>
        </View>
      </View>

      <ScrollView
        style={styles.list}
        keyboardDismissMode="on-drag"
        automaticallyAdjustKeyboardInsets // slides up so the box being typed in stays above the keyboard
        contentContainerStyle={[styles.content, { paddingBottom: space(8) + tabSpace }]}
        showsVerticalScrollIndicator={false}
      >
        {workouts.length === 0 && <Text style={[type.body, styles.none]}>No exercises found for this workout.</Text>}

        {workouts.map((workout) => (
          <View key={workout.id} style={[cardSurface, styles.card]}>
            <View>
              <Text style={type.heading}>{workout.name}</Text>
              <Text style={type.label}>{workout.sets} sets  ·  {workout.reps} reps</Text>
            </View>

            <NoteInput
              id={workout.id}
              name={workout.name}
              value={notes[workout.id] ?? ''}
              focused={focusedInput === `${workout.id}-notes`}
              on={on}
            />

            <View style={styles.sets}>
              <View style={styles.columns}>
                <View style={styles.setNumber} />
                <Text style={styles.column}>Reps</Text>
                <Text style={styles.column}>Weight</Text>
                <Text style={[styles.column, styles.doneColumn]}>Done</Text>
              </View>
              {Array.from({ length: workout.sets }, (_, index) => {
                const key = `${workout.id}-${index}`;
                const best = setPRs[workout.name]?.[index + 1];
                return (
                  <SetRow
                    key={index}
                    id={workout.id}
                    name={workout.name}
                    index={index}
                    done={!!completedSets[workout.id]?.[index]}
                    current={currentSetKey === key}
                    reps={enteredReps[key] ?? ''}
                    weight={enteredWeight[key] ?? ''}
                    repsHint={best ? String(best.reps) : 'Reps'}
                    weightHint={best ? `${best.weight}${profileUnitMeasurement}` : profileUnitMeasurement}
                    repsFocused={focusedInput === `${key}-reps`}
                    weightFocused={focusedInput === `${key}-weight`}
                    on={on}
                  />
                );
              })}
            </View>
          </View>
        ))}

        <HomeButton variant="primary" icon="checkmark-done" iconSize={20} label="Finish Workout" onPress={toggleWorkoutComplete} />
      </ScrollView>


      {/* Edit Workout — custom workouts only */}
      {customWorkoutId && (
        <EditWorkoutModal
          visible={showEditModal}
          onClose={() => setShowEditModal(false)}
          exercises={rawExercises}
          progressIds={Object.keys(completedSets).filter((id) => Object.values(completedSets[id] ?? {}).some(Boolean))}
          onSave={handleSaveEdit}
        />
      )}

      {/* ── Summary ── */}
      <Modal
        visible={showSummaryModal}
        animationType="slide"
        transparent
        onRequestClose={() => setShowSummaryModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContainer}>

            {/* Modal header */}
            <View style={styles.modalHeader}>
              <View>
                <View style={styles.modalBadge}>
                  <Text style={styles.modalBadgeText}>WORKOUT COMPLETE</Text>
                </View>
                <Text style={styles.modalTitle}>Great work!</Text>
                <Text style={styles.modalSubtitle}>{workoutName}</Text>
              </View>
              <TouchableOpacity onPress={() => setShowSummaryModal(false)} style={styles.closeBtn} hitSlop={10}>
                <Ionicons name="close" size={20} color={M.INK} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalScroll} showsVerticalScrollIndicator={false}>

              {newSetPRs.length > 0 && (
                <View style={styles.prBanner}>
                  <Ionicons name="trophy" size={18} color={PR_COLOR} />
                  <Text style={styles.prBannerText}>
                    {newSetPRs.length} New PR{newSetPRs.length > 1 ? 's' : ''} set!
                  </Text>
                </View>
              )}

              {summaryData.map(({ workout, setsData, isNewPR }) => (
                <View key={workout.id} style={styles.summaryCard}>
                  <View style={styles.summaryCardHeader}>
                    <Text style={styles.summaryExerciseName}>{workout.name}</Text>
                    {isNewPR && (
                      <View style={styles.prBadge}>
                        <Ionicons name="trophy" size={11} color={PR_COLOR} />
                        <Text style={styles.prBadgeText}>New PR</Text>
                      </View>
                    )}
                  </View>

                  <View style={styles.summarySetHeaderRow}>
                    <Text style={styles.summarySetHeaderText}>SET</Text>
                    <Text style={styles.summarySetHeaderText}>REPS</Text>
                    <Text style={styles.summarySetHeaderText}>WEIGHT</Text>
                  </View>

                  {setsData.length === 0 ? (
                    <Text style={styles.skippedText}>No sets completed</Text>
                  ) : (
                    setsData.map((s) => (
                      <View key={s.setNumber} style={styles.summarySetRow}>
                        <Text style={styles.summarySetCell}>{s.setNumber}</Text>
                        <Text style={styles.summarySetCell}>{s.reps}</Text>
                        <Text style={styles.summarySetCell}>{s.weight} {profileUnitMeasurement}</Text>
                      </View>
                    ))
                  )}
                </View>
              ))}

            </ScrollView>

            <View style={styles.modalFooter}>
              <TouchableOpacity
                style={[styles.modalSubmitButton, isSaving && { opacity: 0.6 }]}
                onPress={submitWorkout}
                disabled={isSaving}
                activeOpacity={0.85}
              >
                {isSaving ? (
                  <ActivityIndicator color={M.WHITE} size="small" />
                ) : (
                  <>
                    <Ionicons name="checkmark-done" size={18} color={M.WHITE} />
                    <Text style={styles.modalSubmitText}>Save & Finish</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>

          </View>
        </View>
      </Modal>

    </View>
  );
}

const PLACEHOLDER = color.placeholder;

const NoteInput = memo(function NoteInput({ id, name, value, focused, on }) {
  return (
    <DoneInput
      style={[styles.input, styles.note, focused && styles.inputFocused]}
      placeholder="Add a note"
      placeholderTextColor={PLACEHOLDER}
      accessibilityLabel={`Note for ${name}`}
      maxLength={NOTES_MAX_LENGTH}
      multiline
      numberOfLines={NOTES_MAX_LINES}
      value={value}
      onFocus={() => on.focus(`${id}-notes`)}
      onBlur={on.blur}
      onChangeText={(text) => on.note(id, text)}
    />
  );
});

const SetRow = memo(function SetRow({ id, name, index, done, current, reps, weight, repsHint, weightHint, repsFocused, weightFocused, on }) {
  const key = `${id}-${index}`;
  const label = `${name}, set ${index + 1}`;
  return (
    <View style={[styles.set, current && styles.setCurrent, done && styles.setDone]}>
      <Text style={[type.value, styles.setNumber]}>{index + 1}</Text>
      <DoneInput
        style={[styles.input, styles.number, repsFocused && styles.inputFocused]}
        placeholder={repsHint}
        placeholderTextColor={PLACEHOLDER}
        accessibilityLabel={`${label}, reps`}
        keyboardType="numeric"
        value={reps}
        onFocus={() => on.focus(`${key}-reps`)}
        onBlur={on.blur}
        onChangeText={(val) => on.reps(key, val.replace(',', '.'))}
      />
      <DoneInput
        style={[styles.input, styles.number, weightFocused && styles.inputFocused]}
        placeholder={weightHint}
        placeholderTextColor={PLACEHOLDER}
        accessibilityLabel={`${label}, weight`}
        keyboardType="numeric"
        value={weight}
        onFocus={() => on.focus(`${key}-weight`)}
        onBlur={on.blur}
        onChangeText={(val) => on.weight(key, val.replace(',', '.'))} // some regions type decimals with a comma
      />
      <Pressable
        style={({ pressed }) => [styles.tick, pressed && styles.pressed]}
        onPress={() => on.toggle(id, index)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: done }}
        accessibilityLabel={`${label}, done`}
      >
        <Ionicons name={done ? 'checkmark-circle' : 'ellipse-outline'} size={30} color={color.text} />
      </Pressable>
    </View>
  );
});

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: color.bg },
  center: { justifyContent: 'center', alignItems: 'center' },
  pressed: { opacity: 0.6 },

  // Header
  header: { paddingHorizontal: space(4), paddingBottom: space(3), gap: space(2) },
  topRow: { height: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  logo: { position: 'absolute', left: 0, right: 0, marginBottom: 0 },
  pill: { height: 38, flexDirection: 'row', alignItems: 'center', gap: space(1), paddingHorizontal: space(3), borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,0.10)' },
  exitText: { ...type.button, color: color.danger },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space(3) },
  title: { ...type.display, fontSize: 28, lineHeight: 34, flex: 1 },
  quiet: { backgroundColor: 'rgba(255,255,255,0.10)', borderColor: 'transparent' },
  progress: { flexDirection: 'row', alignItems: 'center', gap: space(3) },
  track: { flex: 1, height: 6, borderRadius: 3, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.14)' },
  fill: { height: '100%', borderRadius: 3, backgroundColor: color.accent },
  percent: { ...type.label, minWidth: 34, textAlign: 'right', fontVariant: ['tabular-nums'] },

  // Exercises
  list: { flex: 1 },
  content: { paddingHorizontal: space(4), gap: space(3) },
  none: { textAlign: 'center', marginVertical: space(8) },
  card: { padding: space(3), gap: space(3) },

  // Sets — the column titles use the same widths as the rows
  sets: { gap: space(2) },
  columns: { flexDirection: 'row', gap: space(2), paddingLeft: space(2) + 1, paddingRight: 1 },
  column: { ...type.label, flex: 1, textAlign: 'center', color: color.accent },
  doneColumn: { flex: 0, width: 48 },
  set: { flexDirection: 'row', alignItems: 'center', gap: space(2), paddingLeft: space(2), borderRadius: 14, borderWidth: 1, borderColor: 'transparent', backgroundColor: 'rgba(255,255,255,0.06)' },
  setCurrent: { borderColor: color.accent },
  setDone: { backgroundColor: color.done + '59', borderColor: color.done + 'B3' },
  setNumber: { width: 20, textAlign: 'center' },
  tick: { width: 48, height: 54, alignItems: 'center', justifyContent: 'center' },

  // Inputs
  input: { borderRadius: radius.md, borderWidth: 1, borderColor: 'transparent', backgroundColor: 'rgba(0,0,0,0.40)', color: color.text },
  inputFocused: { borderColor: color.accent },
  number: { flex: 1, height: 42, paddingHorizontal: space(2), paddingVertical: 0, fontSize: 17, fontWeight: '700', textAlign: 'center' },
  // NOTES_MAX_LINES tall at most (line height + padding)
  note: { paddingHorizontal: space(3), paddingTop: 10, paddingBottom: 10, fontSize: 14, lineHeight: 20, fontWeight: '500', maxHeight: 20 * NOTES_MAX_LINES + 22, textAlignVertical: 'top' },

  // Modal — Add Food design (white bottom sheet), see components/modalTheme.js
  modalOverlay:   { ...ms.sheetOverlay },
  modalContainer: { backgroundColor: M.WHITE, borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '92%' },
  modalHeader:    { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', padding: 22, paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: M.SURFACE },
  modalBadge:     { ...ms.badge, marginBottom: 6 },
  modalBadgeText: { ...ms.badgeText },
  modalTitle:     { ...ms.title, marginBottom: 3 },
  modalSubtitle:  { fontSize: 14, color: M.MUTED, ...font('500') },
  closeBtn:       { ...ms.closeBtn },

  modalScroll: { padding: 18, maxHeight: 480 },

  prBanner:     { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: PR_COLOR + '1A', padding: 12, borderRadius: 14, marginBottom: 16 },
  prBannerText: { color: '#B45309', ...font('700'), fontSize: 14 },

  summaryCard:       { backgroundColor: M.SURFACE, borderRadius: 14, padding: 14, marginBottom: 12 },
  summaryCardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  summaryExerciseName: { fontSize: 15, ...font('800'), color: M.INK },
  prBadge:     { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: PR_COLOR + '22', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20 },
  prBadgeText: { color: '#B45309', fontSize: 11, ...font('700') },

  summarySetHeaderRow:  { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6, paddingHorizontal: 4 },
  summarySetHeaderText: { flex: 1, textAlign: 'center', fontSize: 9, ...font('700'), color: M.MUTED, letterSpacing: 1 },
  summarySetRow:  { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: M.WHITE, borderRadius: 10, paddingVertical: 9, paddingHorizontal: 4, marginBottom: 5 },
  summarySetCell: { flex: 1, textAlign: 'center', color: M.INK, fontSize: 14, ...font('600') },
  skippedText:    { color: M.MUTED, fontSize: 13, textAlign: 'center', paddingVertical: 6, ...font('400') },

  modalFooter:        { padding: 18, borderTopWidth: 1, borderTopColor: M.SURFACE },
  modalSubmitButton:  { ...ms.saveButton },
  modalSubmitText:    { ...ms.saveButtonText },
});
