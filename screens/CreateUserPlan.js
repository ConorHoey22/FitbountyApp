import React, { useState, useRef } from 'react';
import ScreenBackground from '../components/ScreenBackground';
import { useNavigation } from '@react-navigation/native';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  StatusBar,
  ScrollView,
  Alert,
} from 'react-native';

import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../lib/supabase';
import ActivityInputNumberPad from '../components/ActivityInputNumber';
import DoneInput from '../components/NumpadDone';
import { color as ui, border as uiBorder, HomeButton, radius, space, type } from '../components/homeDesign';
import OfflineMessage from '../components/OfflineMessage';
import ScreenLogo from '../components/ScreenLogo';

const questions = [
  { key: 'name',          label: "What's your name?",                                required: true,  type: 'text' },
  { key: 'goal',          label: 'What is your goal?',                               required: true,  type: 'options', options: ['Lose Weight', 'Maintenance', 'Gain Muscle', 'Just keep Fit'] },
  { key: 'unit',          label: 'Which unit of measurement would you like to use?', required: true,  type: 'options', options: ['KG', 'Stone', 'Pounds'] },
  { key: 'weight',        label: 'What is your current weight?',                     required: false, type: 'weight' },
  { key: 'workoutDays',   label: 'How many days a week would you like to work out?', required: false, type: 'workoutDays' },
  { key: 'steps',         label: 'How many steps would you like to aim for daily?',  required: false, type: 'steps' },
  { key: 'cardioMinutes', label: 'How many minutes of cardio per week?',             required: false, type: 'cardioMinutes' },
];

const LAST_STEP = questions.length - 1;

export default function CreateUserPlan() {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState(0);
  const [validationError, setValidationError] = useState('');

  // Use a ref for the submitting guard — ref changes don't trigger re-renders
  // so it can't be accidentally reset by a state update mid-flight
  const submittingRef = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false); // separate, so the button doesn't say "SAVING…"

  const [answers, setAnswers] = useState({
    name: '',
    goal: '',
    unit: '',
    weightKg: '',
    weightStone: '',
    weightLbs: '',
    weightPounds: '',
    workoutDays: '',
    steps: '',
    cardioMinutes: '',
  });

  const currentQ  = questions[step];
  const isLast    = step === LAST_STEP;
  const progress  = (step + 1) / questions.length;

  const handleChange = (key, value) =>
    setAnswers((prev) => ({ ...prev, [key]: value }));

  const validate = () => {
    if (!currentQ.required) return true;
    const val = answers[currentQ.key];
    if (!val || val.toString().trim() === '') {
      setValidationError('This field is required');
      return false;
    }
    setValidationError('');
    return true;
  };

  const advance = () => {
    // Never go past LAST_STEP — clamp defensively
    setStep((s) => Math.min(s + 1, LAST_STEP));
  };

  const handleNext = () => {
    if (submittingRef.current) return;
    if (!validate()) return;
    setValidationError('');
    if (isLast) {
      handleSubmit();
    } else {
      advance();
    }
  };

  // Shares the submitting guard, so nothing else can run while logging out
  const handleLogOut = async () => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setLoggingOut(true);

    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      // App.js sees the log out and shows Login — no navigation needed
    } catch (err) {
      console.error('Log out error:', err.message);
      Alert.alert("Couldn't log out", 'Please check your internet and try again.');
      submittingRef.current = false;
      setLoggingOut(false);
    }
  };

  const handleBack = () => {
    if (submittingRef.current) return;
    // Nothing before step 1, so offer to log out instead
    if (step === 0) {
      Alert.alert('Leave setup?', "Your account is saved. You'll start setup again when you log in.", [
        { text: 'Stay', style: 'cancel' },
        { text: 'Log out', onPress: handleLogOut },
      ]);
      return;
    }
    setValidationError('');
    setStep((s) => Math.max(s - 1, 0));
  };

  const handleSkip = () => {
    if (submittingRef.current) return;
    setValidationError('');
    if (isLast) {
      handleSubmit();
    } else {
      advance();
    }
  };

  const handleSubmit = async () => {
    // Double-guard: ref (sync) + state (visual)
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);

    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) throw new Error('Not authenticated');

      let weightInKg = null;
      if (answers.unit === 'KG') {
        weightInKg = parseFloat(answers.weightKg) || null;
      } else if (answers.unit === 'Stone') {
        const stone = parseInt(answers.weightStone, 10) || 0;
        const lbs   = parseFloat(answers.weightLbs) || 0; // half pounds count
        weightInKg  = stone * 6.35029 + lbs * 0.453592 || null;
      } else if (answers.unit === 'Pounds') {
        weightInKg = (parseFloat(answers.weightPounds) || 0) * 0.453592 || null;
      }

      const { error: updateError } = await supabase
        .from('userProfiles')
        .update({
          first_name:          answers.name,
          goal:                answers.goal,
          unitMeasurement:     answers.unit,
          startingWeight:      weightInKg,
          currentWeight:       weightInKg,
          workoutSessionsGoal: answers.workoutDays || null,
          stepGoal:            answers.steps || null,
          cardioGoal:          answers.cardioMinutes || null,
          UserHasEnteredTheirProfileDataTrigger: true,
          UserHasWeeklyPlanSetup: false,
          lastupdate_at: new Date().toISOString(),
        })
        .eq('id', user.id);

      if (updateError) throw updateError;

      // Navigate away — component unmounts, so no state cleanup needed
      navigation.reset({
        index: 0,
        routes: [{ name: 'AppTabs', state: { index: 0, routes: [{ name: 'Home' }] } }],
      });

    } catch (err) {
      console.error('Submit error:', err.message);
      Alert.alert('Error', 'Something went wrong. Please try again.');
      // Only reset the guard on failure so the user can retry
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />
      <ScreenBackground />

      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingTop: insets.top + space(1), paddingBottom: insets.bottom + space(6) }]}
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View>
          <ScreenLogo style={styles.logo} />
          <HomeButton iconOnly icon="chevron-back" iconSize={22} accessibilityLabel="Back" onPress={handleBack} disabled={submitting || loggingOut} style={styles.back} />
        </View>
        <Text style={styles.title} accessibilityRole="header">Start your Journey</Text>

        {/* Progress */}
        <View style={styles.progress}>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${progress * 100}%` }]} />
          </View>
          <Text style={type.label}>{step + 1} of {questions.length}</Text>
        </View>

        {/* Question */}
        <Text style={styles.question}>{currentQ.label}</Text>

        {/* Validation error */}
        {validationError ? (
          <View style={styles.errorBox}>
            <Ionicons name="alert-circle-outline" size={15} color="#F87171" />
            <Text style={styles.errorText}>{validationError}</Text>
          </View>
        ) : null}

        {/* Pick one (goal, unit) */}
        {currentQ.type === 'options' && (
          <View style={styles.optionGroup}>
            {currentQ.options.map((option) => {
              const selected = answers[currentQ.key] === option;
              return (
                <TouchableOpacity
                  key={option}
                  style={[styles.optionCard, selected && styles.optionCardSelected]}
                  onPress={() => handleChange(currentQ.key, option)}
                  activeOpacity={0.8}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                >
                  <Text style={[styles.optionText, selected && styles.optionTextSelected]}>{option}</Text>
                  {selected && <Ionicons name="checkmark-circle" size={18} color={ACCENT} />}
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        {/* Weight — no unit selected yet */}
        {currentQ.type === 'weight' && !answers.unit && (
          <View style={styles.infoBox}>
            <Ionicons name="information-circle-outline" size={16} color="#FFFFFF" />
            <Text style={styles.infoText}>Please go back and select a unit first.</Text>
          </View>
        )}

        {/* Weight — KG */}
        {currentQ.type === 'weight' && answers.unit === 'KG' && (
          <View style={styles.inputGroup}>
            <ActivityInputNumberPad
              label="Weight"
              icon="scale-outline"
              iconColor={ACCENT}
              decimal
              value={answers.weightKg}
              onChange={(val) =>
                handleChange('weightKg', val.replace(',', '.').replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1'))
              }
              plain
            />
          </View>
        )}

        {/* Weight — Stone */}
        {currentQ.type === 'weight' && answers.unit === 'Stone' && (
          <View style={styles.inputGroup}>
            <ActivityInputNumberPad
              label="Stone"
              iconColor={ACCENT}
              icon="scale-outline"
              value={answers.weightStone}
              onChange={(val) =>
                handleChange('weightStone', val.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1'))
              }
              plain
            />
            <ActivityInputNumberPad
              label="lb"
              iconColor={ACCENT}
              icon="scale-outline"
              decimal
              value={answers.weightLbs}
              onChange={(val) =>
                handleChange('weightLbs', val.replace(',', '.').replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1'))
              }
              plain
            />
          </View>
        )}

        {/* Weight — Pounds */}
        {currentQ.type === 'weight' && answers.unit === 'Pounds' && (
          <View style={styles.inputGroup}>
            <ActivityInputNumberPad
              label="Pounds"
              iconColor={ACCENT}
              icon="scale-outline"
              decimal
              value={answers.weightPounds}
              onChange={(val) =>
                handleChange('weightPounds', val.replace(',', '.').replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1'))
              }
              plain
            />
          </View>
        )}

        {/* Workout days */}
        {currentQ.type === 'workoutDays' && (
          <View style={styles.inputGroup}>
            <ActivityInputNumberPad
              label="Between 1 - 7 days "
              iconColor={ACCENT}
              icon="barbell-outline"
              value={answers.workoutDays}
              onChange={(val) => {
                const n = val.replace(/[^0-9]/g, '');
                if (n === '' || (+n >= 0 && +n <= 7)) handleChange('workoutDays', n);
              }}
              plain
            />
          </View>
        )}

        {/* Steps */}
        {currentQ.type === 'steps' && (
          <View style={styles.inputGroup}>
            <ActivityInputNumberPad
              label="Daily Step Count"
              iconColor={ACCENT}
              icon="footsteps-outline"
              value={answers.steps}
              onChange={(val) => handleChange('steps', val.replace(/[^0-9]/g, ''))}
              plain
            />
          </View>
        )}

        {/* Cardio minutes */}
        {currentQ.type === 'cardioMinutes' && (
          <View style={styles.inputGroup}>
            <ActivityInputNumberPad
              label="Cardio"
              iconColor={ACCENT}
              icon="bicycle-outline"
              style={styles.input}
              value={answers.cardioMinutes}
              onChange={(val) => handleChange('cardioMinutes', val.replace(/[^0-9]/g, ''))}
              plain
            />
          </View>
        )}

        {/* Default text */}
        {currentQ.type === 'text' && (
          <DoneInput
            style={styles.input}
            placeholder="Type here…"
            placeholderTextColor={ui.placeholder}
            value={String(answers[currentQ.key])}
            onChangeText={(val) => handleChange(currentQ.key, val)}
          />
        )}

        {/* Next / Finish */}
        <TouchableOpacity
          style={[styles.nextButton, (submitting || loggingOut) && styles.nextButtonDisabled]}
          onPress={handleNext}
          disabled={submitting || loggingOut}
          activeOpacity={0.85}
        >
          <Text style={styles.nextButtonText}>
            {submitting ? 'SAVING…' : isLast ? 'FINISH →' : 'NEXT →'}
          </Text>
        </TouchableOpacity>

        {/* Skip */}
        {!currentQ.required && !submitting && (
          <TouchableOpacity style={styles.skipButton} onPress={handleSkip} activeOpacity={0.75}>
            <Text style={styles.skipButtonText}>Skip this step</Text>
          </TouchableOpacity>
        )}
      </ScrollView>
      <OfflineMessage fullScreen />
    </View>
  );
}

const ACCENT = ui.accent;

// Dark boxes: inputs, options and the info box
const box = { backgroundColor: ui.surface, borderWidth: uiBorder.width, borderColor: ui.lineStrong, borderRadius: radius.md };

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: ui.bg },
  scroll:    { flexGrow: 1, paddingHorizontal: space(6) },

  logo:  { marginBottom: space(1) },
  back:  { position: 'absolute', left: 0, top: 2, borderColor: 'rgba(255,255,255,0.35)' },
  title: { ...type.display, fontSize: 28, lineHeight: 34, textAlign: 'center' },

  progress:      { flexDirection: 'row', alignItems: 'center', gap: space(3), marginTop: space(5), marginBottom: space(8) },
  progressTrack: { flex: 1, height: 6, backgroundColor: ui.surface, borderRadius: radius.pill, overflow: 'hidden' },
  progressFill:  { height: '100%', backgroundColor: ACCENT, borderRadius: radius.pill },

  question: { ...type.title, marginBottom: space(4) },

  errorBox:  { flexDirection: 'row', alignItems: 'center', gap: space(2), borderWidth: uiBorder.width, borderColor: ui.danger, backgroundColor: ui.danger + '18', borderRadius: radius.md, padding: space(3), marginBottom: space(4) },
  errorText: { ...type.label, color: ui.text },

  infoBox:  { ...box, flexDirection: 'row', alignItems: 'center', gap: space(2), padding: space(3), marginBottom: space(5) },
  infoText: type.label,

  inputGroup: { gap: space(3), marginBottom: space(5) },
  input:      { ...box, padding: space(4), marginBottom: space(5), color: ui.text, fontSize: 16, fontWeight: '500' },

  optionGroup:        { gap: space(3), marginBottom: space(5) },
  optionCard:         { ...box, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', height: 54, paddingHorizontal: space(4) },
  optionCardSelected: { borderColor: ACCENT },
  optionText:         { color: ui.text, fontSize: 16, fontWeight: '600' },
  optionTextSelected: { fontWeight: '700' },

  nextButton:         { backgroundColor: ui.button, paddingVertical: space(4), borderRadius: radius.pill, alignItems: 'center', marginBottom: space(3) },
  nextButtonDisabled: { opacity: 0.4 },
  nextButtonText:     { color: ui.onButton, fontSize: 14, fontWeight: '800', letterSpacing: 2 },

  skipButton:     { alignItems: 'center', paddingVertical: space(3), borderRadius: radius.pill, borderWidth: uiBorder.width, borderColor: ui.lineStrong },
  skipButtonText: { ...type.button, color: ui.text },
});
