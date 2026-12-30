import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useFocusEffect } from '@react-navigation/native';

import { supabase } from '../lib/supabase';
import useTabBarSpace from '../utils/useTabBarSpace';
import { getActiveWorkout, clearActiveWorkout } from '../utils/activeWorkout';
import { getCustomWorkouts, deleteCustomWorkout, MAX_CUSTOM_WORKOUTS } from '../utils/customWorkouts';
import { withCache } from '../utils/offlineCache';
import { IconButton, cardSurface } from '../components/home/Card';
import { Divider, HomeButton, color, radius, space, type } from '../components/homeDesign';
import ScreenBackground from '../components/ScreenBackground';
import ScreenLogo from '../components/ScreenLogo';

const WORKOUT_ICONS = ['bicycle-outline', 'barbell-outline', 'body-outline', 'flash-outline', 'walk-outline', 'fitness-outline'];
const iconFor = (index) => WORKOUT_ICONS[index % WORKOUT_ICONS.length];

const countText = (n) => `${n} exercise${n !== 1 ? 's' : ''}`;

export default function WorkoutsScreen() {
  const insets = useSafeAreaInsets();
  const tabSpace = useTabBarSpace(); // room for the floating tab bar

  const navigation = useNavigation();

  const [workoutNames, setWorkoutNames]     = useState([]);
  const [selectedWorkout, setSelectedWorkout] = useState(null);
  const [exercises, setExercises]           = useState([]);
  const [selectedCustomId, setSelectedCustomId] = useState(null); // set when a custom workout is open
  const selectedCustomIdRef = useRef(null);
  useEffect(() => { selectedCustomIdRef.current = selectedCustomId; }, [selectedCustomId]);
  const [loading, setLoading]               = useState(false);
  const [error, setError]                   = useState(null);

  const [customWorkouts, setCustomWorkouts] = useState([]); // user's own workouts (utils/customWorkouts)
  const [templateRows, setTemplateRows]     = useState([]); // every tempWorkouts row (cached on the phone)

  useEffect(() => { fetchWorkoutNames(); }, []);

  // Custom workouts — reloaded on focus (one may have just been created)
  const loadCustomWorkouts = async () => {
    try {
      const list = await getCustomWorkouts();
      setCustomWorkouts(list);
      // A custom workout is open? Show its latest exercises (it may have been edited in Workout Mode)
      const open = list.find((w) => w.id === selectedCustomIdRef.current);
      if (open) setExercises(open.exercises);
    } catch (e) {
      console.error('Custom workouts load error:', e.message);
    }
  };
  useFocusEffect(useCallback(() => { loadCustomWorkouts(); }, []));

  // + → Create Workout, unless the free limit is reached
  const handleAddPress = () => {
    if (customWorkouts.length >= MAX_CUSTOM_WORKOUTS) {
      Alert.alert(
        'Workout limit reached',
        `You can save up to ${MAX_CUSTOM_WORKOUTS} custom workouts. Delete one to create a new one.`
      );
      return;
    }
    navigation.navigate('CreateWorkoutScreen', {
      takenNames: [...workoutNames, ...customWorkouts.map((w) => w.workout_name)],
    });
  };

  const selectCustomWorkout = (workout) => {
    setError(null);
    setSelectedWorkout(workout.workout_name);
    setSelectedCustomId(workout.id);
    setExercises(workout.exercises);
  };

  const handleDeleteCustom = (workout) => {
    Alert.alert(
      'Delete workout?',
      `"${workout.workout_name}" will be deleted. Your logged sets and PRs are kept.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteCustomWorkout(workout.id);
              // If it was the workout in progress, drop that too
              const session = await getActiveWorkout();
              if (session?.workoutName === workout.workout_name) await clearActiveWorkout();
              await loadCustomWorkouts();
            } catch (e) {
              Alert.alert('Could not delete workout', e.message);
            }
          },
        },
      ]
    );
  };

  // A workout is in progress → skip the list and go straight back to Workout Mode
  useFocusEffect(
    useCallback(() => {
      getActiveWorkout()
        .then((session) => {
          if (session?.workoutName) {
            navigation.navigate('WorkoutModeScreen', {
              workoutName: session.workoutName,
              exercises: session.exercises ?? [],
              customWorkoutId: session.customWorkoutId ?? null,
            });
          }
        })
        .catch((err) => console.error('Active workout load error:', err.message));
    }, [])
  );

  // All template workouts + their exercises, loaded once and kept on the phone
  // (utils/offlineCache) so the list and every workout open with no data / Wi-Fi.
  async function fetchWorkoutNames() {
    setLoading(true);
    setError(null);
    try {
      const rows = await withCache('templateWorkouts', async () => {
        const { data, error: sbError } = await supabase
          .from('tempWorkouts')
          .select('id, workout_name, exercise_name, sets, reps, rest_timer')
          .not('workout_name', 'is', null);
        if (sbError) throw sbError;
        return data;
      });
      setTemplateRows(rows);
      setWorkoutNames([...new Set(rows.map((r) => r.workout_name))]);
    } catch (e) {
      setError('Failed to load workouts. Connect to the internet once to download them.');
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  function selectWorkout(name) {
    setError(null);
    setSelectedWorkout(name);
    setSelectedCustomId(null);
    setExercises(
      templateRows
        .filter((r) => r.workout_name === name && r.exercise_name != null)
        .map(({ workout_name, ...ex }) => ex)
    );
  }

  function goBack() {
    setSelectedWorkout(null);
    setExercises([]);
  }

  const exerciseCounts = useMemo(() => {
    const counts = {};
    templateRows.forEach((r) => {
      if (r.exercise_name != null) counts[r.workout_name] = (counts[r.workout_name] || 0) + 1;
    });
    return counts;
  }, [templateRows]);

  const startWorkout = () =>
    navigation.navigate('WorkoutModeScreen', {
      workoutName: selectedWorkout,
      exercises,
      customWorkoutId: selectedCustomId, // custom workouts can be edited mid-session
    });

  const status = loading ? (
    <ActivityIndicator size="large" color={color.accent} style={styles.loading} />
  ) : error ? (
    <View style={styles.error}>
      <Ionicons name="alert-circle-outline" size={18} color={color.danger} />
      <Text style={[type.label, styles.errorText]}>{error}</Text>
    </View>
  ) : null;

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />
      <ScreenBackground />

      {/* The key gives each view its own scroll position */}
      <ScrollView
        key={selectedWorkout ? 'workout' : 'list'}
        contentContainerStyle={[styles.content, { paddingTop: insets.top + space(1), paddingBottom: space(8) + tabSpace }]}
        showsVerticalScrollIndicator={false}
      >
        <ScreenLogo style={styles.logo} />

        {selectedWorkout ? (
          <>
            <HomeButton size="sm" icon="chevron-back" label="All Workouts" onPress={goBack} style={[styles.quiet, styles.back]} />
            <View>
              <Text style={styles.title} accessibilityRole="header">{selectedWorkout}</Text>
              <Text style={type.body}>{countText(exercises.length)}</Text>
            </View>
            {status}
            {!loading && exercises.length > 0 && (
              <View style={[cardSurface, styles.group]}>
                {exercises.map((ex, index) => (
                  <React.Fragment key={ex.id}>
                    {index > 0 && <Divider style={styles.divider} />}
                    <ExerciseRow number={index + 1} exercise={ex} />
                  </React.Fragment>
                ))}
              </View>
            )}
          </>
        ) : (
          <>
            <View style={styles.header}>
              <View style={styles.headerText}>
                <Text style={styles.title} accessibilityRole="header">Workouts</Text>
                <Text style={type.body}>Choose a workout to begin</Text>
              </View>
              <HomeButton icon="trophy" label="My PRs" style={styles.quiet} onPress={() => navigation.navigate('PRScreen')} />
              <HomeButton variant="primary" iconOnly icon="add" iconSize={22} accessibilityLabel="Create workout" onPress={handleAddPress} />
            </View>
            {status}
            {!loading && (
              <>
                {customWorkouts.length > 0 && (
                  <Section title="My Workouts">
                    {customWorkouts.map((workout, index) => (
                      <WorkoutRow
                        key={workout.id}
                        first={index === 0}
                        icon={iconFor(index)}
                        name={workout.workout_name}
                        count={workout.exercises.length}
                        onPress={() => selectCustomWorkout(workout)}
                        onDelete={() => handleDeleteCustom(workout)}
                      />
                    ))}
                  </Section>
                )}
                {workoutNames.length > 0 ? (
                  <Section title={customWorkouts.length > 0 ? 'FitBounty Workouts' : null}>
                    {workoutNames.map((name, index) => (
                      <WorkoutRow
                        key={name}
                        first={index === 0}
                        icon={iconFor(index)}
                        name={name}
                        count={exerciseCounts[name] || 0}
                        onPress={() => selectWorkout(name)}
                      />
                    ))}
                  </Section>
                ) : (
                  <Text style={[type.body, styles.none]}>No workouts found.</Text>
                )}
              </>
            )}
          </>
        )}
      </ScrollView>

      {/* Stays on screen however long the workout is */}
      {!loading && selectedWorkout && exercises.length > 0 && (
        <View style={[styles.footer, { paddingBottom: space(3) + tabSpace }]}>
          <HomeButton variant="primary" icon="play" label="Start Workout" onPress={startWorkout} />
        </View>
      )}
    </View>
  );
}

const Section = ({ title, children }) => (
  <View style={styles.section}>
    {title && <Text style={type.heading} accessibilityRole="header">{title}</Text>}
    <View style={[cardSurface, styles.group]}>{children}</View>
  </View>
);

const WorkoutRow = ({ first, icon, name, count, onPress, onDelete }) => (
  <>
    {!first && <Divider style={styles.divider} />}
    <View style={styles.row}>
      <Pressable
        style={({ pressed }) => [styles.rowMain, pressed && styles.pressed]}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${name}, ${countText(count)}`}
      >
        <View style={styles.badge}>
          <Ionicons name={icon} size={20} color={color.text} />
        </View>
        <View style={styles.rowText}>
          <Text style={type.heading} numberOfLines={2}>{name}</Text>
          <Text style={type.label}>{countText(count)}</Text>
        </View>
        {!onDelete && <Ionicons name="chevron-forward" size={18} color={color.accent} />}
      </Pressable>
      {onDelete && <IconButton icon="trash-outline" label={`Delete ${name}`} tint={color.danger} onPress={onDelete} />}
    </View>
  </>
);

function ExerciseRow({ number, exercise }) {
  const { exercise_name: name, sets, reps, rest_timer: rest } = exercise;
  const details = [sets && `${sets} sets`, reps && `${reps} reps`, rest != null && `${rest}s rest`].filter(Boolean);
  return (
    <View style={[styles.row, styles.rowMain]}>
      <View style={styles.badge}>
        <Text style={styles.number}>{number}</Text>
      </View>
      <View style={styles.rowText}>
        <Text style={type.heading}>{name}</Text>
        {details.length > 0 && <Text style={type.label}>{details.join('  ·  ')}</Text>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: color.bg },
  content: { paddingHorizontal: space(4), gap: space(3) },
  logo: { marginBottom: 0 },
  pressed: { opacity: 0.6 },

  header: { flexDirection: 'row', alignItems: 'center', gap: space(2) },
  headerText: { flex: 1 },
  title: { ...type.display, fontSize: 28, lineHeight: 34 },
  quiet: { backgroundColor: 'rgba(255,255,255,0.10)', borderColor: 'transparent' }, // same as Home's quiet buttons
  back: { alignSelf: 'flex-start' },

  loading: { marginTop: space(10) },
  error: { flexDirection: 'row', alignItems: 'center', gap: space(2), padding: space(3), borderWidth: 1, borderColor: color.danger, borderRadius: radius.md },
  errorText: { flex: 1, color: color.danger },
  none: { textAlign: 'center', marginTop: space(8) },

  section: { gap: space(2) },
  group: { paddingVertical: space(1) },
  divider: { marginLeft: 52, backgroundColor: 'rgba(255,255,255,0.10)' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space(2) },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space(3), paddingVertical: space(3) },
  rowText: { flex: 1, gap: 2 },
  badge: { width: 40, height: 40, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.10)' },
  number: { ...type.value, color: color.accent },

  footer: { paddingHorizontal: space(4), paddingTop: space(3) },
});
