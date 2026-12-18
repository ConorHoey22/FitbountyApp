import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  StatusBar,
  ScrollView,
  AppState,
  Pressable,
  ActivityIndicator,
} from 'react-native';

import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';

import { supabase } from '../lib/supabase';
import { getProfile } from '../lib/GetProfile';
import { checkAndResetDailyMacros } from '../utils/dailyMacros';
import { getWeeklyTotals } from '../utils/activityHistory';

import XPBarLevel from '../components/XPBarLevel';
import TodayPlanCard from '../components/TodayPlanCard';
import LockInModeModal from '../components/LockInModeModal';
import AddMacrosModal from '../components/AddMacrosModal';
import AddComingSoonModal from '../components/AddComingSoonModal';
import UpdatePlanIndividualSelectionModal from '../components/UpdatePlanIndividualSelectionModal';
import EditWeeklyActivityModal from '../components/EditWeeklyStatsModal';
import TopActionBar from '../components/TopActionBar';
import LoadingScreen from '../components/LoadingScreen';
import ScreenBackground from '../components/ScreenBackground';
import ProgressRing from '../components/ProgressRing';
import { HomeButton, Divider, space, radius, border, color, type } from '../components/homeDesign';
import useTabBarSpace from '../utils/useTabBarSpace';

export default function Home() {
  const tabSpace = useTabBarSpace(); // room for the floating tab bar

  const navigation = useNavigation();
  const [loading, setLoading] = useState(false);
  const [profile, setProfile] = useState(null);

  // This week's totals, summed from daily_activity rows (weekly_activity view)
  const [weeklyTotals, setWeeklyTotals] = useState({ steps: 0, cardio: 0, workouts: 0 });
  const [weeklyStatus, setWeeklyStatus] = useState('loading'); // 'loading' | 'ready' | 'error'

  // Show the exact number — never shortened (2999 stays 2999, not 3k)
  const formatNumber = (num) => {
    if (num === undefined || num === null) return '—';
    return String(num);
  };

  // Macros Goals
  const [caloriesGoal, SetCaloriesGoal] = useState();
  const [proteinGoal, SetProteinGoal] = useState();
  const [carbohydratesGoal, SetCarbohydratesGoal] = useState();
  const [fatsGoal, SetFatsGoal] = useState();

  // Consumed amounts
  const [caloriesConsumed, SetCaloriesConsumed] = useState(0);
  const [proteinConsumed, SetProteinConsumed] = useState(0);
  const [carbohydratesConsumed, SetCarbohydratesConsumed] = useState(0);
  const [fatsConsumed, SetFatsConsumed] = useState(0);

  // Modal
  const [macrosModalVisible, setMacrosModalVisible] = useState(false);
  const [comingSoonModalVisible, setComingSoonModalVisible] = useState(false);
  const [updatePlanVisible, setUpdatePlanVisible] = useState(false);
  const [editWeekVisible, setEditWeekVisible] = useState(false);

  const [refreshKey, setRefreshKey] = useState(0);
  const [nutritionOpen, setNutritionOpen] = useState(false);
  const [weeklyOpen, setWeeklyOpen] = useState(false);
  const [lockInVisible, setLockInVisible] = useState(false);


const loadProfile = async () => {
  try {
    setLoading(true);
    const { data: { session } } = await supabase.auth.getSession();

    if (!session?.user) {
      navigation.reset({ index: 0, routes: [{ name: 'Login' }] });
      return;
    }

    const profileData = await getProfile(session.user.id);

    // Trigger User Plan Setup , Set Steps, Workouts to populate metrics
    if (!profileData) {
      navigation.reset({ index: 0, routes: [{ name: 'CreateUserPlan' }] });
      return;
    }
    if (!profileData.UserHasEnteredTheirProfileDataTrigger) { // This check whether the Profile has data for metrics,Flag for debugging
      navigation.reset({ index: 0, routes: [{ name: 'CreateUserPlan' }] });
      return;
    }
    if (!profileData.UserHasWeeklyPlanSetup) { // Ensure the User Plans their week , this is puts the same plan each week until the user updates it using the home screen or Navigation
      navigation.reset({ index: 0, routes: [{ name: 'PlanYourWeekScreen' }] });
      return;
    }
    if (profileData.UserHasEnteredTheirProfileDataTrigger && !profileData.UserHasMacros) { // Set Macros if they are not set already, ProfileData must be set first this is ( Workouts ) - THIS ensure the FLOW of the prompts
      navigation.reset({ index: 0, routes: [{ name: 'UpdateMacrosPlan' }] });
      return;
    }

    setProfile(profileData);
    loadWeeklyTotals();

    //Overall Goals
    SetCaloriesGoal(profileData.calories);
    SetProteinGoal(profileData.protein);
    SetCarbohydratesGoal(profileData.carbohydrates);
    SetFatsGoal(profileData.fats);

    checkWeeklySetupTrigger(); // Run Function to check if the Weekly plan is setup

  } catch (err) {
    console.error('Home Screen load error:', err.message);
  } finally {
    setLoading(false);
  }
};


useEffect(() => {
  let isMounted = true;
  let midnightTimer;

  // Load profile and goals
  loadProfile();

  // Check and restore/reset today's consumed macros
  const checkDailyMacros = async () => {
    try {
      await checkAndResetDailyMacros({
        setCaloriesConsumed: (value) => {
          if (isMounted) SetCaloriesConsumed(value);
        },
        setProteinConsumed: (value) => {
          if (isMounted) SetProteinConsumed(value);
        },
        setCarbohydratesConsumed: (value) => {
          if (isMounted) SetCarbohydratesConsumed(value);
        },
        setFatsConsumed: (value) => {
          if (isMounted) SetFatsConsumed(value);
        },
      });
    } catch (err) {
      console.error('Daily macro check failed:', err.message);
    }
  };

  // Schedule the next midnight check
  const scheduleMidnightCheck = () => {
    clearTimeout(midnightTimer);

    const now = new Date();
    const nextMidnight = new Date(now);
    nextMidnight.setHours(24, 0, 0, 0);

    midnightTimer = setTimeout(async () => {
      await checkDailyMacros();

      if (isMounted) {
        scheduleMidnightCheck();
      }
    }, nextMidnight.getTime() - now.getTime());
  };

  // Initial daily check
  checkDailyMacros();
  scheduleMidnightCheck();

  // Check again when the app becomes active
  const subscription = AppState.addEventListener(
    'change',
    (nextAppState) => {
      if (nextAppState === 'active') {
        checkDailyMacros();
        scheduleMidnightCheck();
      } else {
        clearTimeout(midnightTimer);
      }
    }
  );

  return () => {
    isMounted = false;
    clearTimeout(midnightTimer);
    subscription.remove();
  };
}, []);

// Loading → shows a spinner only the first time; later refreshes keep the old numbers on screen.
// Error → inline message with Retry (in the Weekly Plan card).
const loadWeeklyTotals = async () => {
  setWeeklyStatus((s) => (s === 'ready' ? 'ready' : 'loading'));
  try {
    setWeeklyTotals(await getWeeklyTotals());
    setWeeklyStatus('ready');
  } catch (err) {
    console.error('Weekly totals load error:', err.message);
    setWeeklyStatus('error');
  }
};

// Weekly totals — reloaded whenever Home is focused (activity can be logged from other screens)
useFocusEffect(
  useCallback(() => {
    loadWeeklyTotals();
  }, [])
);

  const checkWeeklySetupTrigger = async () => {
    try {
      const profileData = await getProfile();
      if (!profileData.UserHasWeeklyPlanSetup) {
        navigation.reset({ index: 0, routes: [{ name: 'PlanYourWeekScreen' }] });
        return;
      }

    } catch (err) {
      console.error('Weekly setup check error:', err.message);
    }
  };

  if (loading && !profile) {
    return <LoadingScreen />;
  }

  // Empty state — profile couldn't be loaded
  if (!profile) {
    return (
      <View style={[styles.container, styles.center]}>
        <StatusBar barStyle="light-content" />
        <ScreenBackground />
        <Ionicons name="person-circle-outline" size={40} color={color.text} />
        <Text style={[type.heading, styles.emptyTitle]}>No profile found</Text>
        <Text style={[type.body, styles.emptyText]}>We couldn't load your plan. Check your connection and try again.</Text>
        <HomeButton variant="primary" label="Retry" icon="refresh" onPress={loadProfile} style={styles.emptyButton} />
      </View>
    );
  }

const nutritionRows = [
  {
    key: 'calories',
    label: 'Calories',
    icon: 'flame',
    consumed: caloriesConsumed,
    goal: caloriesGoal,
    unit: 'kcal',
    color: color.calories,
    keepColor: true, // calories keep their colour everywhere — even when the goal is reached
  },
  {
    key: 'protein',
    label: 'Protein',
    icon: 'food-drumstick',
    iconSet: 'mci', // MaterialCommunityIcons — Ionicons has no meat icon
    consumed: proteinConsumed,
    goal: proteinGoal,
    unit: 'grams',
    color: color.protein,
  },
  {
    key: 'carbs',
    label: 'Carbs',
    icon: 'nutrition',
    consumed: carbohydratesConsumed,
    goal: carbohydratesGoal,
    unit: 'grams',
    color: color.carbs,
  },
  {
    key: 'fat',
    label: 'Fat',
    icon: 'cheese',
    iconSet: 'mci', // MaterialCommunityIcons
    consumed: fatsConsumed,
    goal: fatsGoal,
    unit: 'grams',
    color: color.fat,
  },
];

const weeklyRows = [
  {
    key: 'cardio',
    label: 'Cardio',
    icon: 'heart',
    consumed: weeklyTotals.cardio,
    goal:  profile.cardioGoal,
    unit: 'minutes',
    color: color.cardio,
  },
  {
    key: 'steps',
    label: 'Steps',
    icon: 'footsteps',
    consumed: weeklyTotals.steps,
    goal: (profile.stepGoal || 0) * 7,   // stepGoal is daily
    unit: 'Keep Moving!',
    color: color.steps,
  },
  {
    key: 'workouts',
    label: 'Workouts',
    icon: 'barbell',
    consumed: weeklyTotals.workouts,
    goal: profile.workoutSessionsGoal,
    unit: 'sessions',
    color: color.workout,
  },
];

  // Nutrition — Calories as one big ring (left) + Protein / Carbs / Fat as bars (right)
  const renderRingAndBars = (rows) => {
    const cal = rows.find((r) => r.key === 'calories');
    const macros = rows.filter((r) => r.key !== 'calories');
    const calPct = cal?.goal ? Math.min(cal.consumed / cal.goal, 1) : 0;
    const calLeft = cal?.goal ? Math.max(cal.goal - cal.consumed, 0) : 0;

    return (
      <View style={styles.rbWrap}>
        {/* Calories ring */}
        <View style={styles.rbRingCol}>
          <ProgressRing progress={calPct} color={cal.color} size={112} stroke={8} label="" trackAlpha={TRACK_ALPHA} />
          <View style={styles.rbRingCenter} pointerEvents="none">
            <Text style={[type.title, styles.rbRingValue]} numberOfLines={1} adjustsFontSizeToFit>{formatNumber(calLeft)}</Text>
            <Text style={type.caption}>kcal left</Text>
          </View>
          <Text style={[type.label, styles.rbRingSub]}>
            {formatNumber(cal.consumed)}/{formatNumber(cal.goal)} kcal
          </Text>
        </View>

        {/* Macro bars */}
        <View style={styles.rbBars}>
          {macros.map((item) => {
            const pct = item.goal ? Math.min(item.consumed / item.goal, 1) : 0;
            const barColor = item.goal && pct >= 1 ? color.done : item.color;
            return (
              <View key={item.key}>
                <View style={styles.rbBarTop}>
                  <Text style={type.label}>{item.label}</Text>
                  <Text style={type.value}>
                    {formatNumber(item.consumed)}/{formatNumber(item.goal)}
                    <Text style={type.label}> g</Text>
                  </Text>
                </View>
                <View style={styles.rbTrack}>
                  <View style={[styles.rbFill, { width: `${pct * 100}%`, backgroundColor: barColor }]} />
                </View>
              </View>
            );
          })}
        </View>
      </View>
    );
  };

  // Nutrition — 2 metrics per row (2×2 grid of tiles). Not used now; swap back in below to return to it.
  const renderGrid = (rows) => (
    <View style={styles.gridList}>
      {rows.map((item) => {
        const pct = item.goal ? Math.min(item.consumed / item.goal, 1) : 0;
        const tileColor = !item.keepColor && item.goal && pct >= 1 ? color.done : item.color;

        return (
          <View key={item.key} style={styles.gridTile}>
            <View style={styles.gridTop}>
              {item.iconSet === 'mci' ? (
                <MaterialCommunityIcons name={item.icon} size={14} color={tileColor} />
              ) : (
                <Ionicons name={item.icon} size={14} color={tileColor} />
              )}
              <Text style={[type.label, styles.flex1]} numberOfLines={1}>{item.label}</Text>
            </View>

            <View style={styles.gridBottom}>
              <View style={styles.flex1}>
                <Text style={type.value} numberOfLines={1} adjustsFontSizeToFit>
                  {formatNumber(item.consumed)}/{formatNumber(item.goal)}
                </Text>
                <Text style={type.label} numberOfLines={1}>{item.unit}</Text>
              </View>
              <ProgressRing progress={pct} color={tileColor} size={40} stroke={4} labelSize={11} labelStyle={styles.ringLabel} label={`${Math.round(pct * 100)}%`} />
            </View>
          </View>
        );
      })}
    </View>
  );

  // Weekly Plan rows — one line per metric, split by 1px dividers.
  // The metric colour is only on the icon + ring, so the row itself stays neutral.
  const renderRows = (rows) => (
    <View style={styles.rowsList}>
      {rows.map((item, i) => {
        const pct = item.goal ? Math.min(item.consumed / item.goal, 1) : 0;
        const rowColor = !item.keepColor && item.goal && pct >= 1 ? color.done : item.color;

        return (
          <View key={item.key}>
            {i > 0 && <Divider />}
            <View style={styles.row}>
              {item.iconSet === 'mci' ? (
                <MaterialCommunityIcons name={item.icon} size={18} color={rowColor} />
              ) : (
                <Ionicons name={item.icon} size={18} color={rowColor} />
              )}

              <View style={styles.rowInfo}>
                <Text style={type.heading} numberOfLines={1}>{item.label}</Text>
                <Text style={type.label} numberOfLines={1}>
                  <Text style={type.value}>{formatNumber(item.consumed)}/{formatNumber(item.goal)}</Text>
                  {'  ·  '}{item.unit}
                </Text>
              </View>

              <ProgressRing
                progress={pct}
                color={rowColor}
                size={44}
                stroke={4}
                labelSize={12}
                labelStyle={styles.ringLabel}
                trackAlpha={TRACK_ALPHA}
                label={`${Math.round(pct * 100)}%`}
              />
            </View>
          </View>
        );
      })}
    </View>
  );

  // Weekly Plan body — loading / error / data
  const renderWeeklyBody = () => {
    if (weeklyStatus === 'loading') {
      return (
        <View style={styles.stateRow}>
          <ActivityIndicator size="small" color={color.text} />
          <Text style={type.body}>Loading this week…</Text>
        </View>
      );
    }
    if (weeklyStatus === 'error') {
      return (
        <View style={styles.errorBox}>
          <View style={styles.stateRow}>
            <Ionicons name="alert-circle" size={18} color={color.danger} />
            <Text style={[type.body, styles.flex1]}>Couldn't load this week's totals.</Text>
          </View>
          <HomeButton size="sm" label="Retry" icon="refresh" onPress={loadWeeklyTotals} />
        </View>
      );
    }
    return renderRows(weeklyRows);
  };

  // Collapsible section header (Nutrition / Weekly Plan)
  const renderSectionHeader = ({ icon, title, open, onToggle, action }) => (
    <View style={styles.sectionHeader}>
      <Pressable
        style={({ pressed }) => [styles.sectionToggle, pressed && styles.sectionTogglePressed]}
        onPress={onToggle}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${title}, ${open ? 'collapse' : 'expand'}`}
      >
        <Ionicons name={icon} size={18} color={color.text} />
        <Text style={type.heading}>{title}</Text>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={color.text} />
      </Pressable>
      {action}
    </View>
  );

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />
      <ScreenBackground />{/* purple → black page gradient (same as the rest of the app) */}

      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: space(10) + tabSpace }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >

        {/* ── Header ── */}
        <View style={styles.padded}>
          <TopActionBar
            navigation={navigation}
            name={profile.first_name}
            left={<XPBarLevel refreshKey={refreshKey} />}
            actions={[
              { key: 'coach', icon: 'person', label: 'Find a Coach', onPress: () => setComingSoonModalVisible(true) },
            ]}
          />
        </View>

        {/* ── Today's Plan — the one dominant surface ── */}
        <View style={[styles.padded, styles.gapLg]}>
          <View style={styles.heroCard}>
            <TodayPlanCard
              profile={profile}
              onActivitySaved={() => {
                loadProfile();
                setRefreshKey((prev) => prev + 1);
              }}
            />
          </View>
        </View>

        {/* ── Lock in Mode ── */}
        <View style={[styles.padded, styles.gapMd]}>
          <HomeButton
            variant="primary"
            icon="lock-closed"
            label="Lock in Mode"
            onPress={() => setLockInVisible(true)}
          />
        </View>

        {/* ── Nutrition ── */}
        <View style={[styles.padded, styles.gapLg]}>
          <View style={styles.section}>
            {renderSectionHeader({
              icon: 'restaurant',
              title: 'Nutrition Plan',
              open: nutritionOpen,
              onToggle: () => setNutritionOpen((o) => !o),
              action: (
                <View style={styles.actionGroup}>
                  <HomeButton size="sm" iconOnly icon="options" iconSize={16} style={styles.actionButton} accessibilityLabel="Edit Macros" onPress={() => navigation.navigate('UpdateMacrosPlan')} />
                  <HomeButton variant="primary" size="sm" iconOnly icon="add" iconSize={18} style={styles.actionButton} accessibilityLabel="Add Food" onPress={() => setMacrosModalVisible(true)} />
                </View>
              ),
            })}

            {nutritionOpen && (
              <View style={styles.sectionBody}>
                {renderRingAndBars(nutritionRows) /* was: renderGrid(nutritionRows) */}
              </View>
            )}
          </View>
        </View>

        {/* ── Weekly Plan ── */}
        <View style={[styles.padded, styles.gapMd]}>
          <View style={styles.section}>
            {renderSectionHeader({
              icon: 'calendar',
              title: 'Weekly Plan',
              open: weeklyOpen,
              onToggle: () => setWeeklyOpen((o) => !o),
              action: (
                <View style={styles.actionGroup}>
                  <HomeButton size="sm" iconOnly icon="options" iconSize={16} style={styles.actionButton} accessibilityLabel="Update Plan" onPress={() => setUpdatePlanVisible(true)} disabled={weeklyStatus === 'loading'} />
                  <HomeButton variant="primary" size="sm" iconOnly icon="create" iconSize={16} style={styles.actionButton} accessibilityLabel="Edit Week" onPress={() => setEditWeekVisible(true)} />
                </View>
              ),
            })}

            {weeklyOpen && (
              <View style={styles.sectionBody}>
                {renderWeeklyBody()}
              </View>
            )}
          </View>
        </View>

      </ScrollView>

      <LockInModeModal
        visible={lockInVisible}
        onClose={() => setLockInVisible(false)}
        onBegin={() => {
          setLockInVisible(false);
          navigation.navigate('LockInModeScreen');
        }}
      />

      <AddMacrosModal
        visible={macrosModalVisible}
        caloriesConsumed={caloriesConsumed}
        proteinConsumed={proteinConsumed}
        carbohydratesConsumed={carbohydratesConsumed}
        fatsConsumed={fatsConsumed}
        setCaloriesConsumed={SetCaloriesConsumed}
        setProteinConsumed={SetProteinConsumed}
        setCarbohydratesConsumed={SetCarbohydratesConsumed}
        setFatsConsumed={SetFatsConsumed}
        onClose={() => setMacrosModalVisible(false)}
      />

      <AddComingSoonModal
        visible={comingSoonModalVisible}
        onClose={() => setComingSoonModalVisible(false)}
      />

      {/* Update Plan (This Week) — same modal as TodayPlanCard's Update Plan */}
      <UpdatePlanIndividualSelectionModal
        visible={updatePlanVisible}
        onClose={() => setUpdatePlanVisible(false)}
        onSave={() => {
          loadProfile();
          setRefreshKey((prev) => prev + 1);
        }}
      />

      {/* Edit Week (This Week) — moved from TodayPlanCard */}
      <EditWeeklyActivityModal
        visible={editWeekVisible}
        onClose={() => setEditWeekVisible(false)}
        onSave={() => {
          loadProfile();
          setRefreshKey((prev) => prev + 1);
        }}
      />
    </View>
  );
}

const TRACK_ALPHA = '59'; // ring tracks at 35% — easier to read at 0%

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: color.bg },
  center: { justifyContent: 'center', alignItems: 'center', paddingHorizontal: space(8), gap: space(2) },
  flex1: { flex: 1 },

  // Empty state
  emptyTitle: { marginTop: space(2) },
  emptyText: { textAlign: 'center' },
  emptyButton: { marginTop: space(4), alignSelf: 'stretch' },

  scrollContent: { paddingTop: space(16) },
  padded: { paddingHorizontal: space(5) },
  gapMd: { marginTop: space(3) },
  gapLg: { marginTop: space(6) },

  // Dominant surface — Today's Plan
  heroCard: {
    backgroundColor: color.surfaceRaised,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: color.cardBorder,
    padding: space(4),
  },

  // Quiet sections — Nutrition / Weekly Plan
  section: {
    backgroundColor: color.surface,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: color.cardBorder,
    padding: space(3),
  },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space(2) },
  // Card buttons in their own container — same as the Today's Plan card
  actionGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(1),
    padding: space(1),
    borderRadius: radius.pill,
    backgroundColor: color.surface,
    borderWidth: border.width,
    borderColor: color.lineStrong,
  },
  actionButton: { width: 38, height: 38 },
  sectionToggle: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(2),
    paddingVertical: space(1),
    paddingHorizontal: space(1),
    borderRadius: radius.sm,
  },
  sectionTogglePressed: { backgroundColor: color.pressed },
  sectionBody: { marginTop: space(4), gap: space(4) },

  // Nutrition — calorie ring + macro bars
  rbWrap: { flexDirection: 'row', alignItems: 'center', gap: space(4) },
  rbRingCol: { alignItems: 'center' },
  rbRingCenter: { position: 'absolute', top: 0, width: 112, height: 112, alignItems: 'center', justifyContent: 'center' },
  rbRingValue: { maxWidth: 88 },
  rbRingSub: { marginTop: space(2) },
  rbBars: { flex: 1, gap: space(3) },
  rbBarTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: space(1) },
  rbTrack: { height: 8, borderRadius: radius.pill, backgroundColor: color.line, overflow: 'hidden' },
  rbFill: { height: '100%', borderRadius: radius.pill },

  // Nutrition — 2×2 grid of tiles (not used now)
  gridList: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: space(2) },
  gridTile: { width: '48.5%', borderRadius: radius.md, borderWidth: border.width, borderColor: color.line, padding: space(3), gap: space(2) },
  gridTop: { flexDirection: 'row', alignItems: 'center', gap: space(2) },
  gridBottom: { flexDirection: 'row', alignItems: 'center', gap: space(2) },

  // Weekly Plan rows
  rowsList: {},
  row: { flexDirection: 'row', alignItems: 'center', gap: space(3), paddingVertical: space(3), paddingHorizontal: space(1) },
  rowInfo: { flex: 1, gap: space(1) },
  ringLabel: { fontWeight: '700' },

  // Loading / error
  stateRow: { flexDirection: 'row', alignItems: 'center', gap: space(3), paddingVertical: space(3), paddingHorizontal: space(1) },
  errorBox: {
    borderRadius: radius.md,
    borderWidth: border.width,
    borderColor: color.danger,
    padding: space(3),
    gap: space(2),
    alignItems: 'flex-start',
  },
});
