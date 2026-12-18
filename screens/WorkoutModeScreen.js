import React, { useRef, useEffect, useState } from 'react';
import ScreenBackground from '../components/ScreenBackground';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  StatusBar,
  Modal,
  ActivityIndicator,
  Alert,
  Keyboard,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../lib/supabase';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useNavigation, useRoute } from '@react-navigation/native';
import RestTimer from '../components/RestTimer';
import Timer from '../components/Timer';
import useTabBarSpace from '../utils/useTabBarSpace';
import { M, modalStyles as ms } from '../components/modalTheme';
import { font } from '../utils/fonts';
import { color } from '../components/homeDesign';
import { getActivityDateKey } from '../utils/activityHistory';
import { getCachedSetPRs, mergeSetPRs, getCachedPersonalRecords, mergePersonalRecords, saveFinishedWorkout, syncPendingWorkouts } from '../utils/offlineWorkouts';
import { getActiveWorkout, saveActiveWorkout, clearActiveWorkout } from '../utils/activeWorkout';
import { updateCustomWorkoutExercises } from '../utils/customWorkouts';
import { scheduleRestNotification, cancelRestNotification } from '../utils/restNotifications';
import EditWorkoutModal from '../components/EditWorkoutModal';
import { NumpadDoneBar, numpadDoneProps } from '../components/NumpadDone';
import ScreenLogo from '../components/ScreenLogo';

const PR_COLOR = '#F59E0B'; // amber — new personal record
const CURRENT_SET_COLOR = '#C6F135'; // lime — border on the set the user is on
const NOTES_MAX_LENGTH = 100;
const NOTES_MAX_LINES = 3;
const NOTES_STORAGE_KEY = 'exerciseNotes'; // AsyncStorage: { [exercise id]: note } — kept on this device

// Does set `a` beat PR `b`? Heavier weight always wins (101kg × 1 beats 100kg × 5);
// at the same weight, more reps wins (100kg × 6 beats 100kg × 5).
const beatsPR = (a, b) =>
  !b || a.weight > b.weight || (a.weight === b.weight && a.reps > b.reps);

export default function WorkoutModeScreen() {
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
  const [headerWidths, setHeaderWidths] = useState({ timer: 0, rest: 0, exit: 0 }); // measured header sides
  // Read the width straight away (the layout event is recycled before a state updater runs)
  const setHeaderWidth = (key, width) =>
    setHeaderWidths((w) => (w[key] === width ? w : { ...w, [key]: width }));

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

  if (!profile) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={ACCENT} />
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

  // Header — inset the centred workout name past whichever side is wider, on both
  // sides so it stays in the exact centre (18 = topBar padding, 8 = gap)
  const leftWidth = isResting ? headerWidths.rest : headerWidths.timer;
  const titleInset = 18 + Math.max(leftWidth, headerWidths.exit) + 8;

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />
      <ScreenBackground />

      {/* FitBounty logo */}
      <ScreenLogo style={styles.logo} />

      {/* ── Header: workout timer · workout name · rest timer ── */}
      <View style={styles.topBar}>
        {/* Name is laid over the full row so it sits in the exact centre of the screen */}
        {/* …kept clear of the widest side (the rest timer is wider than the workout timer) */}
        <View style={[styles.titleWrap, { left: titleInset, right: titleInset }]} pointerEvents="none">
          <Text style={styles.headerTitle} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
            {workoutName ?? 'Workout'}
          </Text>
        </View>

        {/* Workout timer — hidden (but still running) while resting */}
        <View
          style={[styles.topSide, isResting && styles.hidden]}
          onLayout={(e) => setHeaderWidth('timer', e.nativeEvent.layout.width)}
        >
          <Timer
            startedAt={startedAt}
            pausedAt={pausedAt}
            pausedMs={pausedMs}
            onStart={() => setStartedAt(Date.now())}
            onPause={pauseWorkoutTimer}
            onResume={resumeWorkoutTimer}
          />
        </View>

        {/* Rest timer — only shown after a set is completed. Tap it to end the rest early. */}
        <View
          style={[styles.topSide, !isResting && styles.hidden]}
          onLayout={(e) => setHeaderWidth('rest', e.nativeEvent.layout.width)}
        >
          <TouchableOpacity style={styles.timerPill} onPress={skipRest} activeOpacity={0.8} hitSlop={6}>
            <RestTimer endsAt={restEndsAt} onTimerComplete={() => setRestEndsAt(null)} />
          </TouchableOpacity>
        </View>

        {/* Exit — discards this workout */}
        <TouchableOpacity
          style={styles.exitPill}
          onPress={handleExit}
          activeOpacity={0.8}
          onLayout={(e) => setHeaderWidth('exit', e.nativeEvent.layout.width)}
        >
          <Ionicons name="close" size={14} color={EXIT_COLOR} />
          <Text style={styles.exitText}>Exit</Text>
        </TouchableOpacity>
      </View>

      {/* ── Progress bar ── */}
      <View style={styles.progressSection}>
        <View style={styles.progressLabelRow}>
          <Text style={styles.progressLabel}>Progress</Text>
          <Text style={styles.progressPct}>{progressPct}%</Text>
        </View>
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${progressPct}%` }]} />
        </View>

        {customWorkoutId && (
          <TouchableOpacity style={styles.editPill} onPress={() => setShowEditModal(true)} activeOpacity={0.8}>
            <Ionicons name="create-outline" size={14} color={CARD_INK} />
            <Text style={styles.editPillText}>Edit Workout</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* ── Exercise list ── */}
      <ScrollView
        style={styles.workoutList}
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ paddingBottom: 40 + tabSpace, paddingHorizontal: 18 }}
        showsVerticalScrollIndicator={false}
      >
        {workouts.length === 0 && (
          <Text style={styles.emptyText}>No exercises found for this workout.</Text>
        )}

        {workouts.map((workout) => (
          <LinearGradient key={workout.id} colors={CARD_GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.workoutCard}>

            {/* Exercise header */}
            <View style={styles.exerciseHeader}>
              <Text style={styles.workoutName}>{workout.name}</Text>
              <View style={styles.repsBadge}>
                <Text style={styles.repsBadgeText}>{workout.sets} Sets : {workout.reps} Reps</Text>
              </View>
            </View>

            {workout.pr != null && (
              <View style={styles.prRow}>
                <Ionicons name="trophy-outline" size={13} color={PR_COLOR} />
                <Text style={styles.prText}>PR — {workout.pr} {profileUnitMeasurement}</Text>
              </View>
            )}

            {/* Notes */}
            <Text style={styles.notesLabel}>NOTES</Text>
            <View style={[
              styles.inputWrap,
              styles.notesWrap,
              focusedInput === `${workout.id}-notes` && styles.inputWrapFocused,
            ]}>
              <TextInput
                style={styles.notesInput}
                placeholder="Add a note"
                placeholderTextColor="#9A9A9E"
                maxLength={NOTES_MAX_LENGTH}
                multiline
                numberOfLines={NOTES_MAX_LINES}
                value={notes[workout.id] ?? ''}
                onFocus={() => setFocusedInput(`${workout.id}-notes`)}
                onBlur={() => setFocusedInput(null)}
                onChangeText={(val) => updateNote(workout.id, val)}
              />
            </View>

            {/* Set rows */}
            {/* Titles line up with the columns below: set number · reps · weight · done */}
            <View style={styles.setHeaderRow}>
              <View style={styles.setHeaderSpacer} />
              <Text style={[styles.setHeaderCell, styles.setHeaderCellHighlight]} numberOfLines={1}>REPS</Text>
              <Text style={[styles.setHeaderCell, styles.setHeaderCellHighlight]} numberOfLines={1}>WEIGHT</Text>
              <Text style={[styles.setHeaderCell, styles.setHeaderCellHighlight, styles.setHeaderDone]} numberOfLines={1} adjustsFontSizeToFit>DONE</Text>
            </View>

            {Array.from({ length: workout.sets }).map((_, index) => {
              const done = completedSets[workout.id]?.[index];
              return (
                <View
                  key={index}
                  style={[styles.setRow, done && styles.setRowCompleted, currentSetKey === `${workout.id}-${index}` && styles.setRowCurrent]}
                >
                  <Text style={[styles.setLabel, done && styles.setLabelDone]}>{index + 1}</Text>

                  <View style={[
                    styles.inputWrap,
                    focusedInput === `${workout.id}-${index}-reps` && styles.inputWrapFocused,
                  ]}>
                    <TextInput
                      style={styles.input}
                      placeholder={setPRs[workout.name]?.[index + 1] ? String(setPRs[workout.name][index + 1].reps) : 'Reps'}
                      placeholderTextColor="#9A9A9E"
                      keyboardType="numeric"
                      {...numpadDoneProps}
                      value={enteredReps[`${workout.id}-${index}`] ?? ''}
                      onFocus={() => setFocusedInput(`${workout.id}-${index}-reps`)}
                      onBlur={() => setFocusedInput(null)}
                      onChangeText={(val) =>
                        setEnteredReps(prev => ({ ...prev, [`${workout.id}-${index}`]: val }))
                      }
                    />
                  </View>

                  <View style={[
                    styles.inputWrap,
                    focusedInput === `${workout.id}-${index}-weight` && styles.inputWrapFocused,
                  ]}>
                    <TextInput
                      style={styles.input}
                      placeholder={setPRs[workout.name]?.[index + 1] ? `${setPRs[workout.name][index + 1].weight}${profileUnitMeasurement}` : profileUnitMeasurement}
                      placeholderTextColor="#9A9A9E"
                      keyboardType="numeric"
                      {...numpadDoneProps}
                      value={enteredWeight[`${workout.id}-${index}`] ?? ''}
                      onFocus={() => setFocusedInput(`${workout.id}-${index}-weight`)}
                      onBlur={() => setFocusedInput(null)}
                      onChangeText={(val) =>
                        setEnteredWeight(prev => ({ ...prev, [`${workout.id}-${index}`]: val }))
                      }
                    />
                  </View>

                  <TouchableOpacity
                    style={styles.checkBtn}
                    onPress={() => toggleSetCompletion(workout, index)}
                  >
                    <Ionicons
                      name={done ? 'checkmark-circle' : 'checkmark-circle-outline'}
                      size={28}
                      color={done ? DONE_COLOR : MUTED}
                    />
                  </TouchableOpacity>
                </View>
              );
            })}
          </LinearGradient>
        ))}

        {/* ── Finish button — end of the list ── */}
        {/* Primary action — solid lime (Home's design) */}
        <TouchableOpacity activeOpacity={0.8} onPress={toggleWorkoutComplete} style={styles.finishButtonWrap}>
          <LinearGradient colors={FINISH_FILL} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.finishButton}>
            <Ionicons name="checkmark-done-outline" size={20} color={color.onAccent} />
            <Text style={styles.finishButtonText}>FINISH WORKOUT</Text>
          </LinearGradient>
        </TouchableOpacity>
      </ScrollView>

      {/* ── Summary Modal ── */}
      {/* "Done" above the number pad (components/NumpadDone.js) */}
      <NumpadDoneBar />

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

// ─── Palette — matches Home ──────────────────────────────────────────────────
const ACCENT   = color.accent;               // lime — Home's accent (was amber '#F59E0B')
const EXIT_COLOR = color.danger;                // red — discard workout
const DONE_COLOR = '#16A34A';                // green — set done (Home's goal reached)
const BG       = color.bg;                        // black page background
const CARD     = color.surface;              // pills on the page
const SURFACE2 = color.line;                 // progress track
const BORDER   = color.line;                 // 1px edge
const WHITE    = '#FFFFFF';
const MUTED    = '#FFFFFF';                  // secondary text
// Exercise cards — dark purple to match the page background (components/ScreenBackground.js),
// dark input boxes (no white), white text.
// Tried: grey '#3A3A3C' with white inputs; graphite slate '#1E293B' + cyan '#22D3EE';
// midnight blue '#191970' + lime '#C6F135'; black; white
// Same grey-black as the Workouts list cards (WorkoutsScreen: CARD '#22222E', SURFACE2 '#2C2C3C', BORDER '#42425A')
const CARD_GRADIENT = [color.surface, color.surface]; // flat card (Home's design). Was ['#2C2A48', '#222036', '#19182A']; // dark grey with a midnight blue / purple tint. Tried: grey-blue ['#4B5D78', '#2C3A50', '#161D2A'], purple → black ['#3A2470', '#1A0F33', '#000000']
// Tried: purple → blue → navy → black ['#3A2470', '#1E3A8A', '#0B1530', '#000000']; blue → navy → black ['#1E3A8A', '#0B1530', '#000000']; purple gradient ['#3A2470', '#24134A']; flat dark purple '#160A2B'
const HEADER_COLOR = '#FFFFFF';              // exercise name + Sets / Reps text
const CARD_INK    = '#FFFFFF';               // text on the card
const CARD_ROW    = color.surfaceRaised;               // set rows / badges inside the card (was black tint 'rgba(0,0,0,0.30)')
const CARD_INPUT  = color.bg;     // input boxes — dark (was white '#FFFFFF')
const INPUT_INK   = '#FFFFFF';               // text typed in the input boxes
const FINISH_FILL = [color.accent, color.accent]; // Finish Workout — primary lime
const CARD_BORDER = color.line;               // row / badge / input edges (was faint purple 'rgba(167,139,250,0.22)')

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: BG },
  center:    { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: BG },

  // Top bar
  logo:   { marginTop: 60, marginBottom: 8 },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 18, paddingTop: 0, paddingBottom: 16, gap: 10 },
  topSide:      { flexDirection: 'row' },
  hidden:       { display: 'none' },
  exitPill: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: CARD, borderWidth: 1, borderColor: EXIT_COLOR, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  exitText: { color: EXIT_COLOR, fontSize: 14, fontWeight: '800' },
  timerPill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: CARD, borderWidth: 1, borderColor: BORDER, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  titleWrap:   { position: 'absolute', left: 0, right: 0, top: 0, bottom: 16, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 22, fontWeight: '800', color: '#FFFFFF', letterSpacing: -0.5, textAlign: 'center' },

  // Progress
  progressSection:  { paddingHorizontal: 18, marginBottom: 16 },
  progressLabelRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  progressLabel:    { fontSize: 11, fontWeight: '700', color: WHITE, letterSpacing: 1 },
  progressPct:      { fontSize: 11, fontWeight: '700', color: WHITE },
  progressTrack:    { height: 4, backgroundColor: SURFACE2, borderRadius: 2, overflow: 'hidden' },
  editPill:         { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-end', marginTop: 10, backgroundColor: CARD, borderWidth: 1, borderColor: BORDER, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8 },
  editPillText:     { color: CARD_INK, fontSize: 12, fontWeight: '700' },
  progressFill:     { height: '100%', backgroundColor: ACCENT, borderRadius: 2 },

  // List
  workoutList: { flex: 1 },
  emptyText:   { color: WHITE, textAlign: 'center', marginTop: 40, fontSize: 15 },

  // Exercise card
  workoutCard:    { padding: 16, marginBottom: 12, overflow: 'hidden', borderRadius: 16, borderWidth: 1.5, borderColor: color.cardBorder }, // 1px card edge (was lime)
  exerciseHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  workoutName:    { fontSize: 16, fontWeight: '800', color: HEADER_COLOR, flex: 1 },
  repsBadge:      { backgroundColor: CARD_ROW, borderWidth: 1, borderColor: CARD_BORDER, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 },
  repsBadgeText:  { color: HEADER_COLOR, fontSize: 12, fontWeight: '700' },
  prRow:  { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 10 },
  prText: { color: CARD_INK, fontSize: 12, fontWeight: '600' },

  // Notes
  notesLabel: { fontSize: 9, fontWeight: '700', color: CARD_INK, letterSpacing: 1, marginTop: 6, marginBottom: 6 },
  notesWrap:  { flex: 0, marginBottom: 12 },
  // 3 lines tall at most (lineHeight 20 × 3 + padding)
  notesInput: { paddingHorizontal: 12, paddingTop: 10, paddingBottom: 10, fontSize: 14, lineHeight: 20, maxHeight: 20 * NOTES_MAX_LINES + 20, color: INPUT_INK, fontWeight: '500', textAlignVertical: 'top' },

  // Set header row
  // Same widths as a set row (padding 10 + 1px border, gap 8, set number 20, inputs flex 1, tick 32)
  setHeaderRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 11, gap: 8, marginBottom: 6 },
  setHeaderSpacer: { width: 20 },
  setHeaderDone: { flex: 0, width: 32 },
  setHeaderCell: { flex: 1, fontSize: 9, fontWeight: '700', color: CARD_INK, letterSpacing: 1, textAlign: 'center' },
  setHeaderCellHighlight: { color: CURRENT_SET_COLOR, fontSize: 11 }, // REPS / WEIGHT — lime, slightly larger

  // Set rows
  setRow:          { flexDirection: 'row', alignItems: 'center', backgroundColor: CARD_ROW, borderRadius: 12, paddingVertical: 8, paddingHorizontal: 10, marginBottom: 8, borderWidth: 1, borderColor: CARD_BORDER, gap: 8 },
  setRowCurrent:   { borderColor: CURRENT_SET_COLOR }, // current set — lime edge
  setRowCompleted: { backgroundColor: DONE_COLOR + '59', borderColor: DONE_COLOR + 'B3' }, // 35% fill, 70% edge (was 12% / 40%)
  setLabel:        { fontSize: 14, fontWeight: '800', color: CARD_INK, width: 20, textAlign: 'center' },
  setLabelDone:    { color: CARD_INK },
  inputWrap:        { flex: 1, backgroundColor: CARD_INPUT, borderRadius: 8, borderWidth: 1, borderColor: CARD_BORDER },
  inputWrapFocused: { borderColor: ACCENT }, // focus — lime edge
  input:            { paddingHorizontal: 8, paddingVertical: 8, fontSize: 14, color: INPUT_INK, textAlign: 'center', fontWeight: '600' },
  checkBtn: { padding: 2 },

  // Finish
  finishButtonWrap: { marginTop: 8, borderRadius: 999, overflow: 'hidden' },
  finishButton:     { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 16, gap: 8 },
  finishButtonText: { color: color.onAccent, fontSize: 14, fontWeight: '800', letterSpacing: 1.5 },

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