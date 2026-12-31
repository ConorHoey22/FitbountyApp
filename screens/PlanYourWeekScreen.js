import React, { useState, useEffect, useCallback } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { supabase } from '../lib/supabase';
import { useOfflineWatch } from '../utils/connection';
import { getProgram } from '../utils/program';
import { REPLAN_MODE_KEY } from '../utils/replanMode';
import useTabBarSpace from '../utils/useTabBarSpace';
import { cardSurface } from '../components/home/Card';
import { Divider, HomeButton, color, radius, space, type } from '../components/homeDesign';
import DoneInput from '../components/NumpadDone';
import InternetRequired from '../components/InternetRequired';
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

// The first part: what to follow. Goals left out are saved as 0 on the profile (utils/program.js);
// { workouts, cardio, steps } keeps them on the phone, so ticking one again later brings it back.
const ACTIVITIES = [
  { key: 'workouts', label: 'Weightlifting' },
  { key: 'cardio', label: 'Cardio' },
  { key: 'steps', label: 'Steps' }, // only offered with a steps goal
];
const NOTHING = { workouts: false, cardio: false, steps: false };
const pausedGoalsKey = (userId) => `planOption:${userId}`;

export default function PlanYourWeekScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const tabSpace = useTabBarSpace(); // room for the floating tab bar

  // 'full' | 'cardio' | 'workouts' — see REPLAN_MODE_KEY
  const [mode, setMode] = useState('full');
  const cardioOnly = mode === 'cardio';
  const workoutsOnly = mode === 'workouts';

  const [step, setStep] = useState(0);
  const [program, setProgram] = useState(NOTHING); // what's ticked
  const [infoOpen, setInfoOpen] = useState(false);

  const [maxGymDays, setMaxGymDays] = useState(0);
  const [cardioGoal, setCardioGoal] = useState(0);
  const [stepGoal, setStepGoal] = useState(0);

  const [selectedGymDays, setSelectedGymDays] = useState([]);
  const [cardioPlan, setCardioPlan] = useState({});

  // The goals come from the internet. Without them the plan would be saved empty over the
  // saved one, so everything is disabled until they've loaded and there's a connection.
  const offline = useOfflineWatch();
  const [goals, setGoals] = useState('loading'); // 'loading' | 'loaded' | 'failed'
  const [attempt, setAttempt] = useState(0);
  const needsInternet = offline || goals === 'failed';
  const disabled = needsInternet || goals !== 'loaded';

  // Couldn't load them → try again once there's a connection
  useEffect(() => {
    if (offline || goals !== 'failed') return undefined;
    const timer = setTimeout(() => setAttempt((n) => n + 1), 2000);
    return () => clearTimeout(timer);
  }, [offline, goals]);

  // This screen is also a tab, so it can stay mounted between visits —
  // reload goals, mode and saved plan every time it comes into focus.
  useFocusEffect(
    useCallback(() => {
      let isActive = true;

      const load = async () => {
        setGoals('loading');
        try {
          const { data: { user } } = await supabase.auth.getUser();

          const [{ data, error }, savedMode, savedPlanJson, pausedJson] = await Promise.all([
            supabase
              .from('userProfiles')
              .select('workoutSessionsGoal, cardioGoal, stepGoal')
              .eq('id', user.id)
              .single(),
            AsyncStorage.getItem(REPLAN_MODE_KEY),
            AsyncStorage.getItem('weeklyPlan'),
            AsyncStorage.getItem(pausedGoalsKey(user.id)),
          ]);

          if (!isActive) return;
          if (error) throw error;

          const nextMode = savedMode === 'cardio' || savedMode === 'workouts' ? savedMode : 'full';
          const savedPlan = savedPlanJson ? JSON.parse(savedPlanJson) : {};

          const paused = pausedJson ? JSON.parse(pausedJson) : null;
          const planned = paused || Object.keys(savedPlan).length > 0;

          const steps = data?.stepGoal || paused?.steps || 0;

          setProgram(planned ? { ...getProgram(data), steps: data?.stepGoal > 0 } : NOTHING);
          // Never more than the 7 days there are to tick, or the plan could never be saved
          setMaxGymDays(Math.min(data?.workoutSessionsGoal || paused?.workouts || 0, daysOfWeek.length));
          setCardioGoal(data?.cardioGoal || paused?.cardio || 0);
          setStepGoal(steps);
          setMode(nextMode);
          setStep(0);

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
          setGoals('loaded');
        } catch (err) {
          console.error('Plan Your Week load error:', err.message);
          if (isActive) setGoals('failed');
        }
      };

      load();
      return () => { isActive = false; };
    }, [attempt])
  );

  const toggleGymDay = (day) => {

    if (selectedGymDays.includes(day)) {
      setSelectedGymDays(
        selectedGymDays.filter(d => d !== day)
      );

    } else if (selectedGymDays.length < (maxGymDays || daysOfWeek.length)) {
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

  // Updating one activity (Home → Update Plan) keeps the rest of the plan as it is
  const hasWorkouts = mode !== 'full' || program.workouts;
  const hasCardio = mode !== 'full' || program.cardio;

  const savePlan = async () => {

    try {

      // A day can have a workout, cardio, or both
      const weeklyPlan = {};

      daysOfWeek.forEach(day => {
        const workout = hasWorkouts && selectedGymDays.includes(day);
        const cardio = hasCardio ? Number(cardioPlan[day]) || 0 : 0;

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
          ...(mode === 'full' && {
            // No goal yet (skipped in setup) → what was just planned becomes the goal. 0 = left out (utils/program.js)
            workoutSessionsGoal: hasWorkouts ? maxGymDays || selectedGymDays.length : 0,
            cardioGoal: hasCardio ? cardioGoal || totalCardioMinutes : 0,
            stepGoal: program.steps ? stepGoal : 0,
          }),
          lastupdate_at: new Date().toISOString(),
        })
        .eq('id', user.id);

      if (error) {
        throw error;
      }

      if (mode === 'full') {
        await AsyncStorage.setItem(pausedGoalsKey(user.id), JSON.stringify({
          workouts: maxGymDays || (hasWorkouts ? selectedGymDays.length : 0),
          cardio: cardioGoal || (hasCardio ? totalCardioMinutes : 0),
          steps: stepGoal,
        }));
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

  // With no goal set, any number of days or minutes will do
  const gymDaysComplete = maxGymDays ? selectedGymDays.length === maxGymDays : selectedGymDays.length > 0;
  const cardioComplete = cardioGoal ? totalCardioMinutes === cardioGoal : totalCardioMinutes > 0;
  const ticked = Object.values(program).some(Boolean);
  const pages = mode !== 'full'
    ? [mode]
    : ['program', (program.workouts || !ticked) && 'workouts', (program.cardio || !ticked) && 'cardio'].filter(Boolean);
  const page = pages[step];
  const onWorkouts = page === 'workouts';
  const lastPage = step === pages.length - 1;
  const complete = !disabled && { program: ticked, workouts: gymDaysComplete, cardio: cardioComplete }[page];
  const goalsKnown = goals === 'loaded';

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />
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

          <View style={styles.info}>
            <Pressable
              style={({ pressed }) => [styles.infoHeader, pressed && styles.pressed]}
              onPress={() => setInfoOpen((o) => !o)}
              accessibilityRole="button"
              accessibilityState={{ expanded: infoOpen }}
            >
              <Ionicons name="information-circle" size={20} color={AMBER} />
              <Text style={[type.body, styles.fill]}>Why plan your week?</Text>
              <Ionicons name={infoOpen ? 'chevron-up' : 'chevron-down'} size={18} color={color.text} />
            </Pressable>
            {infoOpen && (
              <Text style={[type.body, styles.infoText]}>
                Plan your week ahead of time. This allows FitBounty to know when you have scheduled a workout or a cardio session.
              </Text>
            )}
          </View>

          {/* One segment per step (updating only one activity has a single step) */}
          <View style={styles.steps}>
            <View style={styles.segments}>
              {pages.map((name, i) => (
                <View key={name} style={[styles.segment, i <= step && styles.segmentDone]} />
              ))}
            </View>
            <Text style={type.label}>
              {cardioOnly ? 'Update your cardio days' : workoutsOnly ? 'Update your workout days' : `Step ${step + 1} of ${pages.length}`}
            </Text>
          </View>

          {needsInternet && (
            <InternetRequired>
              Plan Your Week requires an Internet Connection. This functionality is disabled until an Internet connection is found.
            </InternetRequired>
          )}

          {page === 'program' ? (
            <View style={cardSurface}>
              <Text style={[type.heading, styles.programTitle]}>What do you want to follow?</Text>
              {ACTIVITIES.filter(({ key }) => key !== 'steps' || stepGoal > 0).map(({ key, label }, index) => (
                <React.Fragment key={key}>
                  {index > 0 && <Divider style={styles.divider} />}
                  <DayRow
                    day={label}
                    selected={program[key]}
                    disabled={disabled}
                    dimmed={needsInternet}
                    onPress={() => setProgram((p) => ({ ...p, [key]: !p[key] }))}
                  />
                </React.Fragment>
              ))}
            </View>
          ) : (
            <View style={cardSurface}>
              <View style={styles.cardHeader}>
                <Ionicons name={onWorkouts ? 'barbell' : 'heart'} size={20} color={onWorkouts ? color.workout : color.cardio} />
                <Text style={[type.heading, styles.fill]}>
                  {onWorkouts ? `Select ${goalsKnown && maxGymDays ? `${maxGymDays} ` : ''}Workout Days` : 'Plan your Cardio Days'}
                </Text>
                {goalsKnown && (
                  <Text style={[styles.count, complete && styles.countDone]}>
                    {onWorkouts ? `${selectedGymDays.length}${maxGymDays ? `/${maxGymDays}` : ''}` : `${totalCardioMinutes}${cardioGoal ? `/${cardioGoal}` : ''} min`}
                  </Text>
                )}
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
                      disabled={disabled}
                      dimmed={needsInternet || (goalsKnown && onWorkouts && maxGymDays > 0 && gymDaysComplete && !selected)} // offline, or all days picked
                      onPress={() => (onWorkouts ? toggleGymDay(day) : toggleCardioDay(day))}
                    >
                      {!onWorkouts && selected && (
                        <View style={styles.minutes}>
                          <DoneInput
                            style={styles.input}
                            editable={!disabled}
                            placeholder="0"
                            placeholderTextColor={color.placeholder}
                            accessibilityLabel={`${day} cardio minutes`}
                            keyboardType="number-pad"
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
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      <View style={[styles.footer, { paddingBottom: space(3) + tabSpace }]}>
        {step > 0 && (
          <HomeButton iconOnly icon="arrow-back" iconSize={20} accessibilityLabel="Back" style={styles.quiet} onPress={() => setStep(step - 1)} />
        )}
        {lastPage ? (
          <HomeButton variant="primary" icon="checkmark" iconSize={18} label="Save Plan" style={styles.fill} disabled={!complete} onPress={savePlan} />
        ) : (
          <HomeButton variant="primary" label="Continue" style={styles.fill} disabled={!complete} onPress={() => setStep(step + 1)} />
        )}
      </View>
    </View>
  );
}

const DayRow = ({ day, selected, disabled, dimmed, onPress, children }) => (
  <View style={[styles.row, dimmed && styles.dimmed]}>
    <Pressable
      style={({ pressed }) => [styles.day, pressed && styles.pressed]}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected, disabled }}
      accessibilityLabel={day}
    >
      <Ionicons name={selected ? 'checkmark-circle' : 'ellipse-outline'} size={26} color={selected ? color.accent : color.text} />
      <Text style={[type.heading, styles.fill]}>{day}</Text>
    </Pressable>
    {children}
  </View>
);

const AMBER = '#F59E0B';

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: color.bg },
  fill: { flex: 1 },
  content: { paddingHorizontal: space(4), paddingBottom: space(3), gap: space(3) },
  logo: { marginBottom: 0 },
  title: { ...type.display, fontSize: 28, lineHeight: 34 },
  pressed: { opacity: 0.6 },

  info: { borderRadius: radius.md, borderWidth: 1, borderColor: AMBER, backgroundColor: 'rgba(245,158,11,0.22)', paddingHorizontal: space(3) },
  infoHeader: { flexDirection: 'row', alignItems: 'center', gap: space(2), minHeight: 44 },
  infoText: { paddingBottom: space(3) },

  programTitle: { marginBottom: space(1) },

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
