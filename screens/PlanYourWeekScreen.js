import React, { useState, useCallback } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StatusBar, StyleSheet, Text, TextInput, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { supabase } from '../lib/supabase';
import { REPLAN_MODE_KEY } from '../utils/replanMode';
import useTabBarSpace from '../utils/useTabBarSpace';
import { cardSurface } from '../components/home/Card';
import { Divider, HomeButton, color, radius, space, type } from '../components/homeDesign';
import { numpadDoneProps, NumpadDoneBar } from '../components/NumpadDone';
import ScreenBackground from '../components/ScreenBackground';
import ScreenLogo from '../components/ScreenLogo';

const daysOfWeek = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

// weeklyPlan[day] = { workout: boolean, cardio: minutes, type } — a day can have
// both a workout and cardio. `type` is kept for older readers ('Workout' if the
// day has a workout, otherwise 'Cardio'). Older saves only have `type`.
const isWorkoutDay = (entry) => entry?.workout ?? entry?.type === 'Workout';
const isCardioDay = (entry) =>
  entry?.workout !== undefined ? Number(entry.cardio) > 0 : entry?.type === 'Cardio';

export default function PlanYourWeekScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const tabSpace = useTabBarSpace(); // room for the floating tab bar

  // 'full' | 'cardio' | 'workouts' — see REPLAN_MODE_KEY
  const [mode, setMode] = useState('full');
  const cardioOnly = mode === 'cardio';
  const workoutsOnly = mode === 'workouts';

  const [step, setStep] = useState(0);

  const [maxGymDays, setMaxGymDays] = useState(0);
  const [cardioGoal, setCardioGoal] = useState(0);

  const [selectedGymDays, setSelectedGymDays] = useState([]);
  const [cardioPlan, setCardioPlan] = useState({});

  // This screen is also a tab, so it can stay mounted between visits —
  // reload goals, mode and saved plan every time it comes into focus.
  useFocusEffect(
    useCallback(() => {
      let isActive = true;

      const load = async () => {
        try {
          const { data: { user } } = await supabase.auth.getUser();

          const [{ data }, savedMode, savedPlanJson] = await Promise.all([
            supabase
              .from('userProfiles')
              .select('workoutSessionsGoal, cardioGoal')
              .eq('id', user.id)
              .single(),
            AsyncStorage.getItem(REPLAN_MODE_KEY),
            AsyncStorage.getItem('weeklyPlan'),
          ]);

          if (!isActive) return;

          const nextMode = savedMode === 'cardio' || savedMode === 'workouts' ? savedMode : 'full';
          const savedPlan = savedPlanJson ? JSON.parse(savedPlanJson) : {};

          setMaxGymDays(data?.workoutSessionsGoal ?? 0);
          setCardioGoal(data?.cardioGoal ?? 0);
          setMode(nextMode);
          setStep(nextMode === 'cardio' ? 1 : 0);

          // Keep the activity that isn't being re-planned, since savePlan rebuilds the whole plan
          setSelectedGymDays(
            nextMode === 'cardio'
              ? Object.keys(savedPlan).filter((day) => isWorkoutDay(savedPlan[day]))
              : []
          );
          setCardioPlan(
            nextMode === 'workouts'
              ? Object.fromEntries(
                  Object.entries(savedPlan)
                    .filter(([, entry]) => isCardioDay(entry))
                    .map(([day, entry]) => [day, Number(entry.cardio) || 0])
                )
              : {}
          );
        } catch (err) {
          console.error('Plan Your Week load error:', err.message);
        }
      };

      load();
      return () => { isActive = false; };
    }, [])
  );

  const toggleGymDay = (day) => {

    if (selectedGymDays.includes(day)) {
      setSelectedGymDays(
        selectedGymDays.filter(d => d !== day)
      );

    } else if (selectedGymDays.length < maxGymDays) {
      setSelectedGymDays([
        ...selectedGymDays,
        day
      ]);
    }
  };

  const toggleCardioDay = (day) => {
    if (cardioPlan[day] !== undefined) {
      const newPlan = { ...cardioPlan };
      delete newPlan[day];
      setCardioPlan(newPlan);
    } else {
      setCardioPlan({ ...cardioPlan, [day]: '' });
    }
  };

  const updateCardioMinutes = (day, minutes) => {

    // allow the field to be fully cleared while typing —
    // only coerce to a number once there's actually a digit
    if (minutes === '') {
      setCardioPlan({ ...cardioPlan, [day]: '' });
      return;
    }

    const parsed = parseInt(minutes, 10);

    setCardioPlan({
      ...cardioPlan,
      [day]: Number.isNaN(parsed) ? '' : parsed,
    });
  };

  const totalCardioMinutes =
    Object.values(cardioPlan)
      .reduce((a, b) => a + (Number(b) || 0), 0);

  const savePlan = async () => {

    try {

      // A day can have a workout, cardio, or both
      const weeklyPlan = {};

      daysOfWeek.forEach(day => {
        const workout = selectedGymDays.includes(day);
        const cardio = Number(cardioPlan[day]) || 0;

        if (!workout && cardio === 0) return;

        weeklyPlan[day] = {
          type: workout ? 'Workout' : 'Cardio',
          workout,
          cardio,
        };
      });

      // Store Weekly Plan - Which days that the user plans todo cardio or their workouts  (STORED LOCALLY)
      await AsyncStorage.setItem(
        'weeklyPlan',
        JSON.stringify(weeklyPlan)
      );

      const { data: { user } } = await supabase.auth.getUser();

      const { error } = await supabase
        .from('userProfiles')
        .update({
          UserHasWeeklyPlanSetup: true,
          lastupdate_at: new Date().toISOString(),
        })
        .eq('id', user.id);

      if (error) {
        throw error;
      }

      await AsyncStorage.removeItem(REPLAN_MODE_KEY);

      navigation.reset({
        index: 0,
        routes: [{ name: 'Home' }],
      });

    } catch (err) {
      console.error(
        'Save plan error:',
        err.message
      );
    }
  };

  const gymDaysComplete = selectedGymDays.length === maxGymDays;
  const cardioComplete = totalCardioMinutes === cardioGoal;
  const onWorkouts = step === 0;
  const complete = onWorkouts ? gymDaysComplete : cardioComplete;

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />
      <NumpadDoneBar />
      <ScreenBackground />

      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView
          contentContainerStyle={[styles.content, { paddingTop: insets.top + space(1) }]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <ScreenLogo style={styles.logo} />

          <View>
            <Text style={styles.title} accessibilityRole="header">Plan Your Week</Text>
            <Text style={type.body}>Fail to Plan, Plan to Fail</Text>
          </View>

          {/* One segment per step (updating only one activity has a single step) */}
          <View style={styles.steps}>
            <View style={styles.segments}>
              {(mode === 'full' ? [0, 1] : [step]).map((i) => (
                <View key={i} style={[styles.segment, i <= step && styles.segmentDone]} />
              ))}
            </View>
            <Text style={type.label}>
              {cardioOnly ? 'Update your cardio days' : workoutsOnly ? 'Update your workout days' : `Step ${step + 1} of 2`}
            </Text>
          </View>

          <View style={cardSurface}>
            <View style={styles.cardHeader}>
              <Ionicons name={onWorkouts ? 'barbell' : 'heart'} size={20} color={onWorkouts ? color.workout : color.cardio} />
              <Text style={[type.heading, styles.fill]}>
                {onWorkouts ? `Select ${maxGymDays} Workout Days` : 'Plan your Cardio Days'}
              </Text>
              <Text style={[styles.count, complete && styles.countDone]}>
                {onWorkouts ? `${selectedGymDays.length}/${maxGymDays}` : `${totalCardioMinutes}/${cardioGoal} min`}
              </Text>
            </View>
            <Text style={[type.label, styles.hint]}>
              {onWorkouts ? 'Tap the days you plan to train.' : 'Tap a day to add cardio, then enter the minutes.'}
            </Text>

            {daysOfWeek.map((day, index) => {
              const selected = onWorkouts ? selectedGymDays.includes(day) : cardioPlan[day] !== undefined;
              return (
                <React.Fragment key={day}>
                  {index > 0 && <Divider style={styles.divider} />}
                  <DayRow
                    day={day}
                    selected={selected}
                    dimmed={onWorkouts && gymDaysComplete && !selected} // all days picked
                    onPress={() => (onWorkouts ? toggleGymDay(day) : toggleCardioDay(day))}
                  >
                    {!onWorkouts && selected && (
                      <View style={styles.minutes}>
                        <TextInput
                          style={styles.input}
                          placeholder="0"
                          placeholderTextColor="#9A9A9E"
                          accessibilityLabel={`${day} cardio minutes`}
                          keyboardType="number-pad"
                          {...numpadDoneProps}
                          value={String(cardioPlan[day])}
                          onChangeText={(val) => updateCardioMinutes(day, val)}
                        />
                        <Text style={type.label}>min</Text>
                      </View>
                    )}
                  </DayRow>
                </React.Fragment>
              );
            })}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <View style={[styles.footer, { paddingBottom: space(3) + tabSpace }]}>
        {!onWorkouts && !cardioOnly && (
          <HomeButton iconOnly icon="arrow-back" iconSize={20} accessibilityLabel="Back to workout days" style={styles.quiet} onPress={() => setStep(0)} />
        )}
        {onWorkouts && !workoutsOnly ? (
          <HomeButton variant="primary" label="Continue" style={styles.fill} disabled={!complete} onPress={() => setStep(1)} />
        ) : (
          <HomeButton variant="primary" icon="checkmark" iconSize={18} label="Save Plan" style={styles.fill} disabled={!complete} onPress={savePlan} />
        )}
      </View>
    </View>
  );
}

const DayRow = ({ day, selected, dimmed, onPress, children }) => (
  <View style={[styles.row, dimmed && styles.dimmed]}>
    <Pressable
      style={({ pressed }) => [styles.day, pressed && styles.pressed]}
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={day}
    >
      <Ionicons name={selected ? 'checkmark-circle' : 'ellipse-outline'} size={26} color={selected ? color.accent : color.text} />
      <Text style={type.heading}>{day}</Text>
    </Pressable>
    {children}
  </View>
);

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: color.bg },
  fill: { flex: 1 },
  content: { paddingHorizontal: space(4), paddingBottom: space(3), gap: space(3) },
  logo: { marginBottom: 0 },
  title: { ...type.display, fontSize: 28, lineHeight: 34 },
  pressed: { opacity: 0.6 },

  steps: { gap: space(2) },
  segments: { flexDirection: 'row', gap: space(2) },
  segment: { flex: 1, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.14)' },
  segmentDone: { backgroundColor: color.accent },

  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: space(2) },
  count: { ...type.heading, fontVariant: ['tabular-nums'] },
  countDone: { color: '#4ADE80' }, // goal reached
  hint: { marginTop: space(1), marginBottom: space(1) },

  row: { flexDirection: 'row', alignItems: 'center', minHeight: 50 },
  dimmed: { opacity: 0.45 },
  day: { flex: 1, minHeight: 50, flexDirection: 'row', alignItems: 'center', gap: space(3) },
  divider: { marginLeft: 38, backgroundColor: 'rgba(255,255,255,0.10)' },
  minutes: { flexDirection: 'row', alignItems: 'center', gap: space(2) },
  input: { width: 72, height: 38, paddingVertical: 0, borderRadius: radius.md, backgroundColor: 'rgba(0,0,0,0.40)', color: color.text, fontSize: 17, fontWeight: '700', textAlign: 'center' },

  footer: { flexDirection: 'row', gap: space(2), paddingHorizontal: space(4), paddingTop: space(3) },
  quiet: { backgroundColor: 'rgba(255,255,255,0.10)', borderColor: 'transparent' },
});
