import React, { useState, useEffect } from 'react';
import ScreenBackground from '../components/ScreenBackground';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  ScrollView,
  StatusBar,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';

import GlassCard from '../components/GlassCard';
import GlassButton, { GLASS_BUTTON_TEXT } from '../components/GlassButton';
import { font } from '../utils/fonts';
import { color, border, radius } from '../components/homeDesign';
import { createCustomWorkout, getExerciseNames, formatReps } from '../utils/customWorkouts';
import { numpadDoneProps, NumpadDoneBar } from '../components/NumpadDone';
import ScreenLogo from '../components/ScreenLogo';

// Create Workout — the user builds their own workout (name + exercises) and
// saves it to Supabase (utils/customWorkouts.js). Opened from the + button on
// the Workouts screen, which passes `takenNames` (template + custom workout
// names) so names stay unique.

const DEFAULT_REST = 120; // seconds, used when Rest is left empty

export default function CreateWorkoutScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const takenNames = (route.params?.takenNames ?? []).map((n) => n.toLowerCase());

  const [workoutName, setWorkoutName] = useState('');
  const [exercises, setExercises] = useState([]);

  // Exercise being entered
  const [exerciseName, setExerciseName] = useState('');
  const [sets, setSets] = useState('');
  const [repsMin, setRepsMin] = useState('');
  const [repsMax, setRepsMax] = useState('');
  const [rest, setRest] = useState('');

  const [focusedInput, setFocusedInput] = useState(null);
  const [saving, setSaving] = useState(false);

  // Existing exercise names for the dropdown (so PRs match up)
  const [knownExercises, setKnownExercises] = useState([]);
  useEffect(() => {
    getExerciseNames()
      .then(setKnownExercises)
      .catch((err) => console.error('Exercise names load error:', err.message));
  }, []);

  const search = exerciseName.trim().toLowerCase();
  const exerciseMatches = knownExercises.filter((n) => n.toLowerCase().includes(search));
  const showExerciseDropdown =
    focusedInput === 'exerciseName' &&
    exerciseMatches.length > 0 &&
    !(exerciseMatches.length === 1 && exerciseMatches[0].toLowerCase() === search); // hide once picked

  const handleAddExercise = () => {
    // Typed an existing exercise with different capitals/spaces? Use its exact name
    const typed = exerciseName.trim();
    const name = knownExercises.find((n) => n.toLowerCase() === typed.toLowerCase()) ?? typed;
    const setsNum = parseInt(sets, 10);
    const restNum = rest.trim() === '' ? DEFAULT_REST : parseInt(rest, 10);

    if (!name) return Alert.alert('Missing exercise', 'Enter an exercise name.');
    if (!setsNum || setsNum < 1 || setsNum > 20) return Alert.alert('Sets', 'Enter between 1 and 20 sets.');
    let repsText;
    try {
      repsText = formatReps(repsMin, repsMax);
    } catch (err) {
      return Alert.alert('Reps', err.message);
    }
    if (isNaN(restNum) || restNum < 0 || restNum > 900) return Alert.alert('Rest', 'Enter a rest time between 0 and 900 seconds.');

    setExercises((prev) => [...prev, { exercise_name: name, sets: setsNum, reps: repsText, rest_timer: restNum }]);
    setExerciseName('');
    setSets('');
    setRepsMin('');
    setRepsMax('');
    setRest('');
  };

  const handleRemoveExercise = (index) =>
    setExercises((prev) => prev.filter((_, i) => i !== index));

  const handleSave = async () => {
    const name = workoutName.trim();
    if (!name) return Alert.alert('Missing name', 'Give your workout a name.');
    if (takenNames.includes(name.toLowerCase())) {
      return Alert.alert('Name taken', 'There is already a workout with that name.');
    }
    if (exercises.length === 0) return Alert.alert('No exercises', 'Add at least one exercise.');

    try {
      setSaving(true);
      await createCustomWorkout(name, exercises);
      navigation.goBack();
    } catch (err) {
      Alert.alert('Could not save workout', err.message);
    } finally {
      setSaving(false);
    }
  };

  const inputProps = (key) => ({
    placeholderTextColor: '#9A9A9E',
    onFocus: () => setFocusedInput(key),
    onBlur: () => setFocusedInput(null),
    style: [styles.input, focusedInput === key && styles.inputFocused],
  });

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />
      <NumpadDoneBar />
      <ScreenBackground />

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* FitBounty logo */}
          <ScreenLogo />

          {/* Header */}
          <View style={styles.header}>
            <GlassButton style={styles.backButton} onPress={() => navigation.goBack()}>
              <Ionicons name="chevron-back" size={22} color={WHITE} />
            </GlassButton>
            <Text style={styles.title}>Create Workout</Text>
          </View>

          {/* Workout name */}
          <Text style={styles.label}>WORKOUT NAME</Text>
          <TextInput
            {...inputProps('workoutName')}
            placeholder="e.g. Push Day"
            value={workoutName}
            onChangeText={setWorkoutName}
            maxLength={40}
          />

          {/* Add an exercise */}
          <GlassCard style={styles.card}>
            <Text style={styles.cardTitle}>Add Exercise</Text>

            <Text style={styles.label}>EXERCISE NAME</Text>
            <TextInput
              {...inputProps('exerciseName')}
              placeholder="Search or type a new exercise"
              value={exerciseName}
              onChangeText={setExerciseName}
              maxLength={60}
              autoCorrect={false}
            />

            {/* Dropdown of existing exercises — filters as you type */}
            {showExerciseDropdown && (
              <View style={styles.dropdown}>
                <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled">
                  {exerciseMatches.map((name) => (
                    <TouchableOpacity
                      key={name}
                      style={styles.dropdownItem}
                      onPress={() => setExerciseName(name)}
                      activeOpacity={0.7}
                    >
                      <Ionicons name="barbell-outline" size={16} color={MUTED} />
                      <Text style={styles.dropdownText}>{name}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>
            )}

            <View style={styles.row}>
              <View style={styles.rowItem}>
                <Text style={styles.label}>SETS</Text>
                <TextInput
                  {...inputProps('sets')}
                  placeholder="3"
                  keyboardType="number-pad" {...numpadDoneProps}
                  value={sets}
                  onChangeText={setSets}
                  maxLength={2}
                />
              </View>
              <View style={styles.rowItem}>
                <Text style={styles.label}>MIN REPS</Text>
                <TextInput
                  {...inputProps('repsMin')}
                  placeholder="8"
                  keyboardType="number-pad" {...numpadDoneProps}
                  value={repsMin}
                  onChangeText={setRepsMin}
                  maxLength={3}
                />
              </View>
              <View style={styles.rowItem}>
                <Text style={styles.label}>MAX REPS</Text>
                <TextInput
                  {...inputProps('repsMax')}
                  placeholder="10"
                  keyboardType="number-pad" {...numpadDoneProps}
                  value={repsMax}
                  onChangeText={setRepsMax}
                  maxLength={3}
                />
              </View>
              <View style={styles.rowItem}>
                <Text style={styles.label}>REST (S)</Text>
                <TextInput
                  {...inputProps('rest')}
                  placeholder={String(DEFAULT_REST)}
                  keyboardType="number-pad" {...numpadDoneProps}
                  value={rest}
                  onChangeText={setRest}
                  maxLength={3}
                />
              </View>
            </View>

            <GlassButton style={styles.addButton} onPress={handleAddExercise}>
              <Ionicons name="add" size={18} color={GLASS_BUTTON_TEXT} />
              <Text style={styles.buttonText}>Add Exercise</Text>
            </GlassButton>
          </GlassCard>

          {/* Exercises added so far */}
          {exercises.length > 0 && (
            <>
              <Text style={[styles.label, { marginTop: 8 }]}>EXERCISES</Text>
              {exercises.map((ex, index) => (
                <GlassCard key={`${ex.exercise_name}-${index}`} style={styles.exerciseCard}>
                  <View style={styles.numberBadge}>
                    <Text style={styles.numberText}>{index + 1}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.exerciseName}>{ex.exercise_name}</Text>
                    <Text style={styles.exerciseMeta}>
                      {ex.sets} sets · {ex.reps} reps · {ex.rest_timer}s rest
                    </Text>
                  </View>
                  <TouchableOpacity onPress={() => handleRemoveExercise(index)} hitSlop={10}>
                    <Ionicons name="trash-outline" size={20} color={DANGER} />
                  </TouchableOpacity>
                </GlassCard>
              ))}
            </>
          )}

          {/* Save */}
          <GlassButton gradient={BUTTON_LIME} style={styles.saveButton} onPress={handleSave} disabled={saving}>
            {saving ? (
              <ActivityIndicator color={color.onAccent} size="small" />
            ) : (
              <>
                <Ionicons name="checkmark-done" size={18} color={color.onAccent} />
                <Text style={[styles.buttonText, { color: color.onAccent }]}>Save Workout</Text>
              </>
            )}
          </GlassButton>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

// ─── Palette — matches Home ──────────────────────────────────────────────────
const BUTTON_LIME = [color.accent, color.accent]; // primary button — Home's lime
const WHITE = '#FFFFFF';
const MUTED = '#FFFFFF';
const ACCENT = '#5AC8FA'; // light blue — workout colour (was amber '#F59E0B')
const DANGER = color.danger;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: color.bg,
  },
  scrollContent: {
    paddingTop: 64,
    paddingHorizontal: 20,
    paddingBottom: 40,
  },

  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 24,
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: {
    color: WHITE,
    fontSize: 28,
    ...font('800'),
    letterSpacing: -0.5,
  },

  // Inputs
  label: {
    color: WHITE,
    fontSize: 10,
    ...font('700'),
    letterSpacing: 1,
    marginBottom: 6,
  },
  input: {
    backgroundColor: color.surfaceRaised,
    borderWidth: border.width,
    borderColor: color.line,
    borderRadius: radius.md,
    paddingHorizontal: 16,
    paddingVertical: 12,
    color: WHITE,
    fontSize: 15,
    ...font('500'),
    marginBottom: 14,
  },
  // Focus — lime border (Home's accent)
  inputFocused: {
    borderColor: color.accent,
  },
  row: {
    flexDirection: 'row',
    gap: 10,
  },

  // Exercise dropdown
  dropdown: {
    maxHeight: 220,
    marginTop: -8,
    marginBottom: 14,
    backgroundColor: color.surfaceRaised,
    borderWidth: border.width,
    borderColor: color.line,
    borderRadius: radius.md,
    overflow: 'hidden',
  },
  dropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.line,
  },
  dropdownText: {
    color: WHITE,
    fontSize: 15,
    ...font('500'),
  },
  rowItem: {
    flex: 1,
  },

  // Add exercise card
  card: {
    padding: 16,
    marginTop: 6,
    marginBottom: 14,
  },
  cardTitle: {
    color: WHITE,
    fontSize: 18,
    ...font('700'),
    marginBottom: 12,
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
  },
  buttonText: {
    color: GLASS_BUTTON_TEXT,
    fontSize: 15,
    ...font('700'),
  },

  // Added exercises
  exerciseCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    marginBottom: 10,
  },
  numberBadge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: color.surfaceRaised,
    borderWidth: border.width,
    borderColor: ACCENT, // workout colour on the edge only
    justifyContent: 'center',
    alignItems: 'center',
  },
  numberText: {
    color: ACCENT,
    fontSize: 14,
    ...font('800'),
  },
  exerciseName: {
    color: WHITE,
    fontSize: 15,
    ...font('700'),
    marginBottom: 2,
  },
  exerciseMeta: {
    color: WHITE,
    fontSize: 12,
    ...font('500'),
  },

  // Save
  saveButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 16,
    marginTop: 10,
  },
});
