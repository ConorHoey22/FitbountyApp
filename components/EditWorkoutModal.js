import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Modal,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { M, modalStyles as ms } from './modalTheme';
import { font } from '../utils/fonts';
import { getExerciseNames, parseReps, formatReps } from '../utils/customWorkouts';
import { numpadDoneProps, NumpadDoneBar } from './NumpadDone';

// Edit Workout — change a custom workout mid-session (Workout Mode).
// Edits a draft copy; nothing is saved until "Save Changes", which calls
// onSave(newExercises). Existing exercises keep their `id`, new ones have none.
//
// Props:
//   visible, onClose
//   exercises     — current list ({ id, exercise_name, sets, reps, rest_timer })
//   progressIds   — ids of exercises with sets already ticked this session (warned before removing)
//   onSave(list)  — async; throw to show an error and keep the modal open

const DEFAULT_REST = 120;
const MAX_SETS = 20;

export default function EditWorkoutModal({ visible, onClose, exercises, progressIds = [], onSave }) {
  const [draft, setDraft] = useState([]);
  const [saving, setSaving] = useState(false);

  // New exercise being entered
  const [exerciseName, setExerciseName] = useState('');
  const [sets, setSets] = useState('');
  const [repsMin, setRepsMin] = useState('');
  const [repsMax, setRepsMax] = useState('');
  const [rest, setRest] = useState('');
  const [nameFocused, setNameFocused] = useState(false);

  // Existing exercise names for the dropdown — picking one keeps names identical, so PRs match up
  const [knownExercises, setKnownExercises] = useState([]);

  // Fresh draft each time the modal opens
  useEffect(() => {
    if (!visible) return;
    setDraft(exercises.map((ex) => {
      const { min, max } = parseReps(ex.reps);
      return { ...ex, sets: parseInt(ex.sets, 10) || 1, repsMin: min, repsMax: max };
    }));
    setExerciseName('');
    setSets('');
    setRepsMin('');
    setRepsMax('');
    setRest('');
    getExerciseNames()
      .then(setKnownExercises)
      .catch((err) => console.error('Exercise names load error:', err.message));
  }, [visible]);

  const search = exerciseName.trim().toLowerCase();
  const matches = knownExercises.filter((n) => n.toLowerCase().includes(search)).slice(0, 6);
  const showDropdown =
    nameFocused && matches.length > 0 &&
    !(matches.length === 1 && matches[0].toLowerCase() === search); // hide once picked

  const updateRow = (index, changes) =>
    setDraft((prev) => prev.map((ex, i) => (i === index ? { ...ex, ...changes } : ex)));

  const changeSets = (index, delta) => {
    const next = Math.min(MAX_SETS, Math.max(1, draft[index].sets + delta));
    updateRow(index, { sets: next });
  };

  const removeRow = (index) => {
    const ex = draft[index];
    const doRemove = () => setDraft((prev) => prev.filter((_, i) => i !== index));
    if (ex.id && progressIds.includes(ex.id)) {
      Alert.alert(
        'Remove exercise?',
        `You've already completed sets of ${ex.exercise_name} in this workout. They won't be saved if you remove it.`,
        [{ text: 'Cancel', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: doRemove }]
      );
    } else {
      doRemove();
    }
  };

  const handleAdd = () => {
    // Typed an existing exercise with different capitals/spaces? Use its exact name
    const typed = exerciseName.trim();
    const name = knownExercises.find((n) => n.toLowerCase() === typed.toLowerCase()) ?? typed;
    const setsNum = parseInt(sets, 10);
    const restNum = rest.trim() === '' ? DEFAULT_REST : parseInt(rest, 10);

    if (!name) return Alert.alert('Missing exercise', 'Enter an exercise name.');
    if (name.length > 60) return Alert.alert('Exercise name', 'Keep the name under 60 characters.');
    if (!setsNum || setsNum < 1 || setsNum > MAX_SETS) return Alert.alert('Sets', `Enter between 1 and ${MAX_SETS} sets.`);
    try {
      formatReps(repsMin, repsMax); // just checks them
    } catch (err) {
      return Alert.alert('Reps', err.message);
    }
    if (isNaN(restNum) || restNum < 0 || restNum > 900) return Alert.alert('Rest', 'Enter a rest time between 0 and 900 seconds.');

    setDraft((prev) => [...prev, { exercise_name: name, sets: setsNum, repsMin, repsMax, rest_timer: restNum }]);
    setExerciseName('');
    setSets('');
    setRepsMin('');
    setRepsMax('');
    setRest('');
  };

  const handleSave = async () => {
    if (draft.length === 0) return Alert.alert('No exercises', 'A workout needs at least one exercise.');
    // Min + max → reps text ("8-10", or "10" when they're the same)
    let list;
    try {
      list = draft.map(({ repsMin: min, repsMax: max, ...ex }) => ({ ...ex, reps: formatReps(min, max) }));
    } catch (err) {
      return Alert.alert('Reps', err.message);
    }
    try {
      setSaving(true);
      await onSave(list);
    } catch (err) {
      Alert.alert('Could not save changes', err.message || 'Check your internet connection and try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={ms.sheetOverlay}>
          <View style={styles.sheet}>
            {/* Header */}
            <View style={styles.header}>
              <Text style={ms.title}>Edit Workout</Text>
              <TouchableOpacity onPress={onClose} style={ms.closeBtn} hitSlop={10}>
                <Ionicons name="close" size={20} color={M.INK} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              {/* Current exercises */}
              <Text style={ms.fieldLabel}>EXERCISES</Text>
              {draft.map((ex, index) => (
                <View key={ex.id ?? `new-${index}`} style={styles.row}>
                  <View style={styles.rowTop}>
                    <Text style={styles.rowName} numberOfLines={1}>{ex.exercise_name}</Text>
                    <TouchableOpacity onPress={() => removeRow(index)} hitSlop={8}>
                      <Ionicons name="trash-outline" size={18} color={M.DANGER} />
                    </TouchableOpacity>
                  </View>

                  <View style={styles.rowControls}>
                    {/* Sets stepper */}
                    <View>
                    <Text style={styles.inputLabel}>SETS</Text>
                    <View style={styles.stepper}>
                      <TouchableOpacity onPress={() => changeSets(index, -1)} style={styles.stepBtn} hitSlop={6}>
                        <Ionicons name="remove" size={16} color={M.INK} />
                      </TouchableOpacity>
                      <Text style={styles.stepValue}>{ex.sets} sets</Text>
                      <TouchableOpacity onPress={() => changeSets(index, 1)} style={styles.stepBtn} hitSlop={6}>
                        <Ionicons name="add" size={16} color={M.INK} />
                      </TouchableOpacity>
                    </View>
                    </View>

                    {/* Reps — min and max */}
                    <View style={styles.labelled}>
                    <Text style={styles.inputLabel}>MIN REPS</Text>
                    <TextInput
                      style={styles.repsInput}
                      value={ex.repsMin}
                      onChangeText={(val) => updateRow(index, { repsMin: val })}
                      placeholder="Min reps"
                      placeholderTextColor={M.PLACEHOLDER}
                      keyboardType="number-pad" {...numpadDoneProps}
                      maxLength={3}
                    />
                    </View>
                    <View style={styles.labelled}>
                    <Text style={styles.inputLabel}>MAX REPS</Text>
                    <TextInput
                      style={styles.repsInput}
                      value={ex.repsMax}
                      onChangeText={(val) => updateRow(index, { repsMax: val })}
                      placeholder="Max reps"
                      placeholderTextColor={M.PLACEHOLDER}
                      keyboardType="number-pad" {...numpadDoneProps}
                      maxLength={3}
                    />
                    </View>
                  </View>
                </View>
              ))}

              {/* Add exercise */}
              <Text style={[ms.fieldLabel, { marginTop: 14 }]}>ADD EXERCISE</Text>
              <Text style={styles.inputLabel}>EXERCISE NAME</Text>
              <TextInput
                style={ms.textInput}
                value={exerciseName}
                onChangeText={setExerciseName}
                onFocus={() => setNameFocused(true)}
                onBlur={() => setNameFocused(false)}
                placeholder="Exercise name"
                placeholderTextColor={M.PLACEHOLDER}
                maxLength={60}
              />
              {showDropdown && (
                <View style={styles.dropdown}>
                  {matches.map((name) => (
                    <TouchableOpacity key={name} style={styles.dropdownItem} onPress={() => setExerciseName(name)}>
                      <Text style={styles.dropdownText}>{name}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}

              <View style={styles.addRow}>
                <View style={styles.addField}>
                  <Text style={styles.inputLabel}>SETS</Text>
                  <TextInput style={ms.textInput} value={sets} onChangeText={setSets}
                    placeholder="3" placeholderTextColor={M.PLACEHOLDER} keyboardType="number-pad" {...numpadDoneProps} maxLength={2} />
                </View>
                <View style={styles.addField}>
                  <Text style={styles.inputLabel}>MIN REPS</Text>
                  <TextInput style={ms.textInput} value={repsMin} onChangeText={setRepsMin}
                    placeholder="8" placeholderTextColor={M.PLACEHOLDER} keyboardType="number-pad" {...numpadDoneProps} maxLength={3} />
                </View>
                <View style={styles.addField}>
                  <Text style={styles.inputLabel}>MAX REPS</Text>
                  <TextInput style={ms.textInput} value={repsMax} onChangeText={setRepsMax}
                    placeholder="10" placeholderTextColor={M.PLACEHOLDER} keyboardType="number-pad" {...numpadDoneProps} maxLength={3} />
                </View>
                <View style={styles.addField}>
                  <Text style={styles.inputLabel}>REST (S)</Text>
                  <TextInput style={ms.textInput} value={rest} onChangeText={setRest}
                    placeholder={String(DEFAULT_REST)} placeholderTextColor={M.PLACEHOLDER} keyboardType="number-pad" {...numpadDoneProps} maxLength={3} />
                </View>
              </View>

              <TouchableOpacity style={styles.addButton} onPress={handleAdd} activeOpacity={0.8}>
                <Ionicons name="add" size={18} color={M.INK} />
                <Text style={styles.addButtonText}>Add Exercise</Text>
              </TouchableOpacity>
            </ScrollView>

            {/* Save */}
            <View style={styles.footer}>
              <TouchableOpacity
                style={[ms.saveButton, saving && ms.saveButtonDisabled]}
                onPress={handleSave}
                disabled={saving}
              >
                {saving ? <ActivityIndicator color={M.WHITE} /> : <Text style={ms.saveButtonText}>Save Changes</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    <NumpadDoneBar />
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheet: {
    backgroundColor: M.WHITE,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '90%',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    padding: 22,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: M.SURFACE,
  },
  scroll: { paddingHorizontal: 18, paddingTop: 14 },

  // Existing exercise rows
  row: { backgroundColor: M.SURFACE, borderRadius: 14, padding: 12, marginBottom: 8 },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  rowName: { flex: 1, fontSize: 15, color: M.INK, ...font('700') },
  rowControls: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  stepper: { flexDirection: 'row', alignItems: 'center', backgroundColor: M.WHITE, borderRadius: 10, paddingHorizontal: 6, paddingVertical: 4, gap: 6 },
  stepBtn: { width: 28, height: 28, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: M.SURFACE },
  stepValue: { minWidth: 52, textAlign: 'center', fontSize: 14, color: M.INK, ...font('700') },
  inputLabel: { fontSize: 10, color: M.INK, letterSpacing: 0.8, marginBottom: 4, ...font('700') },
  labelled: { flex: 1 },
  repsInput: { backgroundColor: M.WHITE, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: M.INK, ...font('600') },

  // Add exercise
  dropdown: { backgroundColor: M.WHITE, borderRadius: 12, borderWidth: 1, borderColor: M.SURFACE, marginTop: 4, overflow: 'hidden' },
  dropdownItem: { paddingHorizontal: 14, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: M.SURFACE },
  dropdownText: { fontSize: 14, color: M.INK, ...font('500') },
  addRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  addField: { flex: 1 },
  addButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: M.SURFACE, borderRadius: 999, paddingVertical: 12, marginTop: 10, marginBottom: 18 },
  addButtonText: { fontSize: 13, color: M.INK, ...font('800') },

  footer: { padding: 18, borderTopWidth: 1, borderTopColor: M.SURFACE },
});
