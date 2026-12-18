import React, { useEffect, useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Dimensions,
  TouchableOpacity,
  Modal,
} from 'react-native';
import { M, modalStyles as ms } from './modalTheme';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import ProgressRing from './ProgressRing';
import { HomeButton, space, color, type } from './homeDesign';
import UpdatePlanIndividualSelectionModal from './UpdatePlanIndividualSelectionModal';
import AddTodayPlanModal from './AddTodayPlanModal';
import XPRewardSuccessModal from './XPRewardSuccessModal';
import MindDumpModal, { getTodayTaskSummary } from './MindDumpModal';
import { getActivityDay, getWeeklyTotals } from '../utils/activityHistory';
import { font } from '../utils/fonts';


const { width } = Dimensions.get('window');



const daysOfWeek = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

// ─── Palette — dark charcoal + soft lime (matches Home) ─────────
const TEXT = '#FFFFFF';          // headings / primary text
const STEPS_COLOR = '#30D158';   // bright green (was cyan '#06B6D4')
const CARDIO_COLOR = '#FF3B30';  // bright red (was rose '#F43F5E')
const WORKOUT_COLOR = '#5AC8FA'; // light blue (was amber '#F59E0B')
const DONE_COLOR = '#16A34A';    // green — goal reached
const ROW_BG = 'rgba(255,255,255,0.06)'; // inner rows — dark, easy on the eyes (was white '#FFFFFF' with black text)
const ROW_TEXT = '#FFFFFF';      // text on the rows
const MUTED = '#FFFFFF';         // secondary text
const TODAY_GRADIENT = ['#2C2A48', '#222036', '#19182A']; // dark grey with a midnight blue / purple tint. Tried: grey-blue ['#4B5D78', '#2C3A50', '#161D2A'], purple → black ['#3A2470', '#1A0F33', '#000000']


// Today's Plan popup — shown once each time the app is opened (cold start)
let welcomeShownThisLaunch = false;

export default function TodayPlanCard({ profile, onActivitySaved }) {
  const navigation = useNavigation();

  const [checks, setChecks] = useState({
    cardio: 0,
    steps: 0,
    gym: false,
  });

  const [todayPlan, setTodayPlan] = useState(null);
  const [mindDumpVisible, setMindDumpVisible] = useState(false); // Mind Dump notes modal

  // This week's totals, summed from daily_activity rows
  const [weeklyTotals, setWeeklyTotals] = useState({ steps: 0, cardio: 0, workouts: 0 });

  const [updateTodayPlanValuesModalVisible, SetUpdateTodayPlanValuesModalVisible] = useState(false);

  const [refreshKey, setRefreshKey] = useState(0);
  const [welcomeVisible, setWelcomeVisible] = useState(false);
  const [taskSummary, setTaskSummary] = useState({ done: 0, total: 0 }); // Today's tasks (Mind Dump)
  const taskXPChangedRef = useRef(false);
  useEffect(() => { getTodayTaskSummary().then(setTaskSummary); }, [refreshKey, profile]);

  // New level to celebrate with the level-up popup (null = hidden)
  const [levelUp, setLevelUp] = useState(null);

  const todayName = daysOfWeek[new Date().getDay()];
  // A day can have a workout and cardio; older saved plans only have `type`
  const workoutToday = todayPlan?.workout ?? todayPlan?.type === 'Workout';

  const cardioGoal = todayPlan?.cardio || 0;
  const stepsGoal = todayPlan?.steps
    ? Math.round(todayPlan.steps / 7)
    : (profile.stepGoal || 0);
  const workoutGoal = workoutToday ? 1 : 0;

  // Has the user already hit their WEEKLY cardio goal (e.g. did it on a
  // rest day instead of their scheduled cardio day)? If so, today's
  // scheduled cardio target is no longer needed.
  const weeklyCardioTarget = profile.cardioGoal || 0;
  const weeklyCardioMet =
    weeklyCardioTarget > 0 &&
    weeklyTotals.cardio >= weeklyCardioTarget;

  // Same idea for workouts — if the weekly workout session goal is
  // already met, today's scheduled workout is no longer needed.
  const weeklyWorkoutTarget = profile.workoutSessionsGoal || 0;
  const weeklyWorkoutMet =
    weeklyWorkoutTarget > 0 &&
    weeklyTotals.workouts >= weeklyWorkoutTarget;

  // inside your Home screen component
const [updatePlanVisible, setUpdatePlanVisible] = useState(false);

  const cardioProgress = cardioGoal
    ? checks.cardio / cardioGoal
    : 0;

  // const safeSteps =
  //   typeof checks.steps === 'number'
  //     ? checks.steps
  //     : 0;


  const stepsProgress = stepsGoal
    ? checks.steps / stepsGoal
    : 0;

  const workoutProgress = workoutGoal
    ? checks.gym
      ? 1
      : 0
    : 0;

  // Nothing planned for a goal today:
  // - no workout AND no cardio → "Rest day" (under both)
  // - only one of them planned → the other says "Not today" (it isn't a rest day)
  const isRestDay = !workoutToday && !cardioGoal;
  const OFF_LABEL = isRestDay ? 'Rest day' : 'Not today';

  const goals = [
    {
      title: 'Cardio',
      unitLabel: weeklyCardioMet ? 'Goal reached' : cardioGoal ? 'minutes' : 'Rest day',
      value: weeklyCardioMet
        ? '✓'
        : cardioGoal
          ? `${checks.cardio}/${cardioGoal}`
          : '—',
      progress: weeklyCardioMet ? 1 : cardioProgress,
      offToday: !weeklyCardioMet && !cardioGoal, // no cardio planned today
      icon: weeklyCardioMet ? 'checkmark-circle' : 'heart',
      color: weeklyCardioMet || (cardioGoal && cardioProgress >= 1) ? DONE_COLOR : CARDIO_COLOR,
    },
    {
      title: 'Steps',
      unitLabel: 'Keep Moving!',
      value: `${checks.steps}/${stepsGoal}`, // exact numbers, no commas — matches This Week
      progress: stepsProgress,
      offToday: false, // steps always have a goal
      icon: 'footsteps',
      color: stepsGoal && stepsProgress >= 1 ? DONE_COLOR : STEPS_COLOR,
    },
    {
      title: 'Workout',
      unitLabel: weeklyWorkoutMet ? 'Goal reached' : workoutToday ? 'sessions' : 'Rest day',
      value: weeklyWorkoutMet
        ? '✓'
        : workoutToday
          ? `${checks.gym ? 1 : 0}/1`
          : '—',
      progress: weeklyWorkoutMet ? 1 : workoutProgress,
      offToday: !weeklyWorkoutMet && !workoutToday, // no workout planned today
      icon: weeklyWorkoutMet ? 'checkmark-circle' : 'barbell',
      color: weeklyWorkoutMet || workoutProgress >= 1 ? DONE_COLOR : WORKOUT_COLOR,
    },
  ];

  useEffect(() => {
    const loadChecks = async () => {
      try {
        // Today's totals + this week's totals from daily_activity
        const [today, week] = await Promise.all([getActivityDay(), getWeeklyTotals()]);

        setChecks({
          cardio: today.cardio,
          steps: today.steps,
          gym: today.workouts > 0,
        });
        setWeeklyTotals(week);

        const json = await AsyncStorage.getItem('weeklyPlan');

        if (json) {
          const plan = JSON.parse(json);

          if (plan[todayName]) {
            setTodayPlan(plan[todayName]);
          }
        }
      } catch (error) {
        console.error('Error loading checks:', error);
      }
    };

    loadChecks().then(() => {
      // Show the Today's Plan popup once per app launch, after today's data has loaded
      if (!welcomeShownThisLaunch) {
        welcomeShownThisLaunch = true;
        setWelcomeVisible(true);
      }
    });
  }, [todayName, refreshKey, profile]);

  return (
    <View style={styles.ringsContainer}>

      {/* Heading + action buttons */}
      <View style={styles.headingRow}>
        <Text style={type.title}>Today's Plan</Text>

        {/* Actions — grouped in their own container so they read as buttons */}
        <View style={styles.actionGroup}>
          {/* Update Plan */}
          <HomeButton
            size="sm"
            iconOnly
            icon="options"
            iconSize={16}
            style={styles.actionButton}
            accessibilityLabel="Update Plan"
            onPress={() => setUpdatePlanVisible(true)}
          />
          {/* Record Activity — just a + */}
          <HomeButton
            variant="primary"
            size="sm"
            iconOnly
            icon="add"
            iconSize={18}
            style={styles.actionButton}
            accessibilityLabel="Record Activity"
            onPress={() => SetUpdateTodayPlanValuesModalVisible(true)}
          />
        </View>
      </View>

      {/* WHOOP-style — Steps · Cardio · Workout as 3 rings */}
      <View style={styles.ringsRow}>
        {RING_ORDER.map((title) => goals.find((g) => g.title === title)).map((goal) => {
          const percent = Math.round(Math.min(goal.progress, 1) * 100);
          return (
            <View key={goal.title} style={styles.ringItem}>
              <ProgressRing
                progress={percent / 100}
                color={goal.color}
                size={RING_SIZE}
                stroke={6}
                label={`${percent}%`}
                labelColor={color.text}
                labelStyle={styles.ringLabel}
                trackAlpha="59" // 35% — easier to read at 0%
              />
              <Text style={[type.caption, styles.ringTitle]} numberOfLines={1}>{goal.title}</Text>
              <Text
                style={type.value}
                numberOfLines={1}
                adjustsFontSizeToFit
              >
                {goal.offToday ? OFF_LABEL : goal.value}
              </Text>
            </View>
          );
        })}
      </View>

      <View style={styles.bottomButtons}>
        {/* Weight Tracker */}
        <HomeButton
          icon="scale-outline"
          label="Weight Tracker"
          onPress={() => navigation.navigate('WeightTrackerScreen')}
        />

        {/* Today's tasks (Mind Dump) — full width, with how many are done */}
        <HomeButton
          icon="pencil"
          label={`Mind Dump - Tasks${taskSummary.total > 0 ? ` (${taskSummary.done}/${taskSummary.total})` : ''}`}
          onPress={() => setMindDumpVisible(true)}
        />
      </View>


      <AddTodayPlanModal
        visible={updateTodayPlanValuesModalVisible}
        onClose={() =>
          SetUpdateTodayPlanValuesModalVisible(false)
        }
        onSave={() => {
          setRefreshKey(prev => prev + 1); // refreshes TodayPlanCard locally
          if (onActivitySaved) onActivitySaved(); // refreshes Home
        }}
        onLevelUp={(level) => {
          // wait for the activity modal to finish closing — iOS can't present two modals at once
          setTimeout(() => setLevelUp(level), 500);
        }}
      />

      <MindDumpModal
        visible={mindDumpVisible}
        onClose={() => {
          setMindDumpVisible(false);
          getTodayTaskSummary().then(setTaskSummary);
          if (taskXPChangedRef.current) {
            taskXPChangedRef.current = false;
            if (onActivitySaved) onActivitySaved(); // refreshes Home's XP bar
          }
        }}
        onXPChange={(level) => {
          taskXPChangedRef.current = true;
          if (level) setTimeout(() => setLevelUp(level), 500); // level-up popup (after the sheet closes)
        }}
      />

      {/* Today's Plan popup — on app open */}
      <Modal transparent animationType="fade" visible={welcomeVisible} onRequestClose={() => setWelcomeVisible(false)}>
        <View style={ms.overlay}>
          <View style={ms.card}>
            <View style={ms.header}>
              <View style={ms.headerLeft}>
                <View style={ms.badge}>
                  <Text style={ms.badgeText}>{todayName.toUpperCase()}</Text>
                </View>
                <Text style={ms.title}>Today's Plan</Text>
              </View>
              <TouchableOpacity onPress={() => setWelcomeVisible(false)} style={ms.closeBtn} hitSlop={10}>
                <Ionicons name="close" size={20} color={M.INK} />
              </TouchableOpacity>
            </View>

            <View style={styles.welcomeList}>
              {RING_ORDER.map((title) => goals.find((g) => g.title === title)).map((goal) => (
                <View key={goal.title} style={ms.inputRow}>
                  <View style={styles.welcomeRowLeft}>
                    <View style={[ms.inputIcon, { backgroundColor: goal.offToday ? M.MUTED : goal.color }]}>
                      <Ionicons name={goal.icon} size={16} color={M.WHITE} />
                    </View>
                    <Text style={ms.inputLabel}>{goal.title}</Text>
                  </View>
                  <Text style={[styles.welcomeValue, { color: goal.offToday ? M.MUTED : M.INK }]}>
                    {goal.offToday ? OFF_LABEL : goal.value}
                  </Text>
                </View>
              ))}
            </View>

            <View style={styles.welcomeNote}>
              <Ionicons name="restaurant" size={16} color={M.INK} />
              <Text style={styles.welcomeNoteText}>
                Check out your Nutrition Plan on the Home overview.
              </Text>
            </View>

            <View style={[styles.welcomeNote, styles.welcomeNoteFollow]}>
              <Ionicons name="scale-outline" size={16} color={M.INK} />
              <Text style={styles.welcomeNoteText}>
                Remember to log your weight in the Weight Tracker.
              </Text>
            </View>

            {/* Weight Tracker — closes the popup and opens the screen */}
            <TouchableOpacity
              style={[ms.secondaryButton, styles.welcomeWeightButton]}
              onPress={() => {
                setWelcomeVisible(false);
                navigation.navigate('WeightTrackerScreen');
              }}
              activeOpacity={0.85}
            >
              <Ionicons name="scale-outline" size={18} color={M.INK} />
              <Text style={ms.secondaryButtonText}>Weight Tracker</Text>
            </TouchableOpacity>

            <TouchableOpacity style={ms.saveButton} onPress={() => setWelcomeVisible(false)} activeOpacity={0.85}>
              <Text style={ms.saveButtonText}>Let's go</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <XPRewardSuccessModal
        visible={levelUp !== null}
        level={levelUp}
        onClose={() => setLevelUp(null)}
      />

      <UpdatePlanIndividualSelectionModal
        visible={updatePlanVisible}
        onClose={() => setUpdatePlanVisible(false)}
        onSave={() => {
          setRefreshKey(prev => prev + 1); // refreshes TodayPlanCard locally
          if (onActivitySaved) onActivitySaved(); // refreshes Home
        }}
      />

    </View>
  );
}


// Today's rings — order shown left → right, and ring size
const RING_ORDER = ['Steps', 'Cardio', 'Workout'];
const REST_DAY_COLOR = '#FFFFFF'; // grey — nothing planned for this today
const RING_SIZE = 76;

const styles = StyleSheet.create({
  // Today's Plan popup
  welcomeList: { gap: 10, marginTop: 8 },
  welcomeRowLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  welcomeValue: { fontSize: 15, ...font('700') },
  welcomeNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 14,
    marginBottom: 14,
  },
  welcomeNoteFollow: { marginTop: 0 },
  welcomeWeightButton: { marginBottom: 10 },
  welcomeNoteText: { flex: 1, color: M.INK, fontSize: 14, ...font('600') },


  // ── Today's rings (WHOOP-style, top of Home) ──
  ringsContainer: {},
  ringLabel: { fontWeight: '700' },
  smallButtonRow: {
    flexDirection: 'row',
    justifyContent: 'flex-start', // Mind Dump on the left
  },
  headingLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(2),
  },
  headingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: space(5),
  },
  bottomButtons: { gap: space(2) }, // Weight Tracker + Mind Dump
  actionButton: { width: 38, height: 38 }, // between sm (32) and md (44)
  // Container around Update + Record — a tray inside the card
  actionGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(1),
    padding: space(1),
    borderRadius: 999,
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.lineStrong,
  },
  ringsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: space(5),
  },
  ringItem: {
    flex: 1,
    alignItems: 'center',
    gap: space(1),
  },
  ringTitle: {
    marginTop: space(2),
  },

  // ── Main Card ─────────────────────────────
  // Glass look + edge come from GlassCard
  cardContainer: {
    padding: 14,
  },

  // ── Header ────────────────────────────────
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },

  cardHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },

  cardHeaderIcon: {
    width: 26,
    height: 26,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },

  cardHeaderText: {
    color: TEXT,
    fontSize: 17,
    ...font('700'),
    letterSpacing: 0.3,
  },

  recordButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 7,
    paddingHorizontal: 12,
    gap: 4,
  },

  recordButtonText: {
    color: color.onAccent,
    fontSize: 12,
    ...font('800'),
    letterSpacing: 0.3,
  },

  // ── Goals — one compact row per metric ──
  goalsList: {
    gap: 6,
    marginBottom: 12,
  },
  goalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: ROW_BG,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  goalRowIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  goalRowInfo: {
    flex: 1,
    gap: 3,
  },
  goalRowTitle: {
    flexShrink: 1,
    color: ROW_TEXT,
    fontSize: 14,
    ...font('700'),
  },
  goalRowUnit: {
    color: MUTED,
    fontSize: 12,
    ...font('500'),
  },
  goalRowValue: {
    fontSize: 13,
    ...font('700'),
  },

  // ── Buttons ───────────────────────────────
  buttonRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },

  actionButtonOutline: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',

    paddingVertical: 9,
    paddingHorizontal: 8,
    gap: 5,
  },

  actionTextOutline: {
    color: color.onAccent,
    fontSize: 12,
    ...font('800'),
    letterSpacing: 0.2,
    flexShrink: 1,
  },
  actionIcon: {
    marginRight: 2,
  },
});