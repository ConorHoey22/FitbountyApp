import React, { useState } from 'react';
import { View, Text, StyleSheet, StatusBar, TouchableOpacity, TextInput, Keyboard, TouchableWithoutFeedback } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import ScreenBackground from '../components/ScreenBackground';
import GlassButton from '../components/GlassButton';
import { numpadDoneProps, NumpadDoneBar } from '../components/NumpadDone';
import { font } from '../utils/fonts';
import { color, border } from '../components/homeDesign';
import ScreenLogo from '../components/ScreenLogo';

// Lock in Mode — set-up, one question at a time.
// Question 1: how many days (1–100).
// Question 2: daily reminder notifications (Yes / No).
// Question 3: your 3 non-negotiables.
const MIN_DAYS = 1;
const MAX_DAYS = 100;
const clampDays = (n) => Math.min(MAX_DAYS, Math.max(MIN_DAYS, n));
const TOTAL_STEPS = 3;

export default function LockInModeScreen() {
  const navigation = useNavigation();
  const [days, setDays] = useState(30);
  const [daysText, setDaysText] = useState('30'); // what's in the box while typing
  const [step, setStep] = useState(1);
  const [dailyReminders, setDailyReminders] = useState(null); // true / false once picked
  const [nonNegotiables, setNonNegotiables] = useState(['', '', '']);
  const setNonNegotiable = (i, text) =>
    setNonNegotiables((prev) => prev.map((v, idx) => (idx === i ? text : v)));

  const goPrevious = () => { Keyboard.dismiss(); setStep((s) => Math.max(1, s - 1)); };
  const goNext = () => {
    Keyboard.dismiss();
    if (step === 1) setDaysValue(parseInt(daysText, 10) || MIN_DAYS);
    setStep((s) => Math.min(TOTAL_STEPS, s + 1));
  };

  const setDaysValue = (n) => {
    const v = clampDays(n);
    setDays(v);
    setDaysText(String(v));
  };

  // Typing: digits only, up to 3; clamped to 1–100 when the keyboard closes
  const onChangeDays = (text) => {
    const digits = text.replace(/[^0-9]/g, '').slice(0, 3);
    setDaysText(digits);
    const n = parseInt(digits, 10);
    if (!isNaN(n)) setDays(clampDays(n));
  };

  return (
    <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
      <View style={styles.container}>
        <StatusBar barStyle="light-content" />
        <ScreenBackground />

        {/* FitBounty logo */}
        <ScreenLogo style={styles.logo} />

        {/* Header */}
        <View style={styles.header}>
          <GlassButton style={styles.backButton} onPress={() => navigation.goBack()}>
            <Ionicons name="chevron-back" size={22} color={WHITE} />
          </GlassButton>
          <Text style={styles.title}>Lock in Mode</Text>
        </View>

        {/* Question 1 — how many days */}
        {step === 1 && (
        <View style={styles.body}>
          <Text style={styles.question}>How many days do you want to lock in for?</Text>
          <Text style={styles.hint}>Pick between {MIN_DAYS} and {MAX_DAYS} days.</Text>

          <View style={styles.stepperRow}>
            <TouchableOpacity
              style={[styles.stepBtn, days <= MIN_DAYS && styles.stepBtnDisabled]}
              onPress={() => setDaysValue(days - 1)}
              disabled={days <= MIN_DAYS}
              activeOpacity={0.8}
            >
              <Ionicons name="remove" size={28} color={ON_LIME} />
            </TouchableOpacity>

            <View style={styles.daysBox}>
              <TextInput
                style={styles.daysInput}
                value={daysText}
                onChangeText={onChangeDays}
                onBlur={() => setDaysValue(parseInt(daysText, 10) || MIN_DAYS)}
                keyboardType="number-pad"
                {...numpadDoneProps}
                maxLength={3}
                selectTextOnFocus
              />
              <Text style={styles.daysLabel}>{days === 1 ? 'day' : 'days'}</Text>
            </View>

            <TouchableOpacity
              style={[styles.stepBtn, days >= MAX_DAYS && styles.stepBtnDisabled]}
              onPress={() => setDaysValue(days + 1)}
              disabled={days >= MAX_DAYS}
              activeOpacity={0.8}
            >
              <Ionicons name="add" size={28} color={ON_LIME} />
            </TouchableOpacity>
          </View>
        </View>
        )}

        {/* Question 2 — daily reminder notifications */}
        {step === 2 && (
          <View style={styles.body}>
            <Text style={styles.question}>Do you want daily reminder notifications?</Text>
            <Text style={styles.hint}>We'll remind you each day to do your tasks.</Text>

            <View style={styles.choiceRow}>
              {[{ label: 'Yes', value: true }, { label: 'No', value: false }].map((opt) => {
                const selected = dailyReminders === opt.value;
                return (
                  <TouchableOpacity
                    key={opt.label}
                    style={[styles.choiceBtn, selected && styles.choiceBtnSelected]}
                    onPress={() => setDailyReminders(opt.value)}
                    activeOpacity={0.8}
                  >
                    <Text style={[styles.choiceText, selected && styles.choiceTextSelected]}>{opt.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        )}

        {/* Question 3 — 3 non-negotiables */}
        {step === 3 && (
          <View style={styles.body}>
            <Text style={styles.question}>Set your 3 non-negotiables</Text>
            <Text style={styles.hint}>The things you'll do every day, no matter what.</Text>

            <View style={styles.nonNegList}>
              {nonNegotiables.map((value, i) => (
                <View key={i} style={styles.nonNegRow}>
                  <View style={styles.nonNegNumber}>
                    <Text style={styles.nonNegNumberText}>{i + 1}</Text>
                  </View>
                  <TextInput
                    style={styles.nonNegInput}
                    value={value}
                    onChangeText={(t) => setNonNegotiable(i, t)}
                    placeholder={`Non-negotiable ${i + 1}`}
                    placeholderTextColor="#9A9A9E"
                    returnKeyType="done"
                    maxLength={60}
                  />
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Previous / Next */}
        <View style={styles.navRow}>
          <TouchableOpacity
            style={[styles.navBtn, styles.prevBtn, step === 1 && styles.navBtnDisabled]}
            onPress={goPrevious}
            disabled={step === 1}
            activeOpacity={0.8}
          >
            <Ionicons name="chevron-back" size={20} color={WHITE} />
            <Text style={styles.prevText}>Previous</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.navBtn, styles.nextBtn, step === TOTAL_STEPS && styles.navBtnDisabled]}
            onPress={goNext}
            disabled={step === TOTAL_STEPS}
            activeOpacity={0.8}
          >
            <Text style={styles.nextText}>Next</Text>
            <Ionicons name="chevron-forward" size={20} color={ON_LIME} />
          </TouchableOpacity>
        </View>

        <NumpadDoneBar />
      </View>
    </TouchableWithoutFeedback>
  );
}

const WHITE = '#FFFFFF';
const LIME = color.accent; // same lime as the app's buttons
const ON_LIME = '#000000';

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: color.bg },

  logo: { marginTop: 64 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20 },
  backButton: { width: 44, height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center' },
  title: { color: WHITE, fontSize: 28, ...font('800'), letterSpacing: -0.5 },

  body: { flex: 1, paddingHorizontal: 24, paddingTop: 48 },
  question: { color: WHITE, fontSize: 26, ...font('800'), letterSpacing: -0.5, lineHeight: 32 },
  hint: { color: WHITE, fontSize: 15, ...font('500'), marginTop: 8 },

  stepperRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 40 },
  stepBtn: { width: 60, height: 60, borderRadius: 30, backgroundColor: LIME, alignItems: 'center', justifyContent: 'center' },
  stepBtnDisabled: { opacity: 0.4 },
  daysBox: { alignItems: 'center', flex: 1 },
  daysInput: { color: WHITE, fontSize: 72, ...font('800'), textAlign: 'center', minWidth: 140, fontVariant: ['tabular-nums'] },
  daysLabel: { color: WHITE, fontSize: 16, ...font('600'), marginTop: -4 },

  choiceRow: { flexDirection: 'row', gap: 12, marginTop: 40 },
  choiceBtn: { flex: 1, height: 60, borderRadius: 999, borderWidth: border.width, borderColor: color.lineStrong, alignItems: 'center', justifyContent: 'center' },
  choiceBtnSelected: { backgroundColor: LIME, borderColor: LIME },
  choiceText: { color: WHITE, fontSize: 18, ...font('700') },
  choiceTextSelected: { color: ON_LIME },

  nonNegList: { marginTop: 32, gap: 14 },
  nonNegRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  nonNegNumber: { width: 40, height: 40, borderRadius: 20, backgroundColor: LIME, alignItems: 'center', justifyContent: 'center' },
  nonNegNumberText: { color: ON_LIME, fontSize: 18, ...font('800') },
  nonNegInput: { flex: 1, height: 56, borderRadius: 16, borderWidth: border.width, borderColor: color.lineStrong, paddingHorizontal: 16, color: WHITE, fontSize: 17, ...font('600') },

  navRow: { flexDirection: 'row', gap: 12, paddingHorizontal: 24, paddingBottom: 44 },
  navBtn: { flex: 1, height: 56, borderRadius: 999, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  navBtnDisabled: { opacity: 0.4 },
  prevBtn: { borderWidth: border.width, borderColor: color.lineStrong },
  prevText: { color: WHITE, fontSize: 17, ...font('700') },
  nextBtn: { backgroundColor: LIME },
  nextText: { color: ON_LIME, fontSize: 17, ...font('800') },
});
