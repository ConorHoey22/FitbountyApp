import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RefreshControl, ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import useHomeData from '../utils/useHomeData';
import { useLevelUp } from '../utils/levelUp';
import { getProgram } from '../utils/program';
import useTabBarSpace from '../utils/useTabBarSpace';
import { getLevelProgress } from '../lib/xpRewardConfig';

import { HomeButton, color, space, type } from '../components/homeDesign';
import LoadingScreen from '../components/LoadingScreen';
import ProgressRing from '../components/ProgressRing';
import RefreshSpinner from '../components/RefreshSpinner';
import ScreenBackground from '../components/ScreenBackground';
import TopActionBar from '../components/TopActionBar';

import NutritionCard from '../components/home/NutritionCard';
import TodayCard from '../components/home/TodayCard';
import TodayPlanPopup from '../components/home/TodayPlanPopup';
import WeekCard from '../components/home/WeekCard';
import getTodayGoals from '../components/home/todayGoals';

import AddComingSoonModal from '../components/AddComingSoonModal';
import AddMacrosModal from '../components/AddMacrosModal';
import AddTodayPlanModal from '../components/AddTodayPlanModal';
import EditWeeklyActivityModal from '../components/EditWeeklyStatsModal';
import LockInModeModal from '../components/LockInModeModal';
import MindDumpModal from '../components/MindDumpModal';
import UpdatePlanIndividualSelectionModal from '../components/UpdatePlanIndividualSelectionModal';
import XPRewardSuccessModal from '../components/XPRewardSuccessModal';

let popupShownThisLaunch = false;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export default function Home() {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const tabSpace = useTabBarSpace();
  const home = useHomeData(navigation);
  const { profile, today, week, todayLoaded, goalsDone, refresh } = home;
  const levelUp = useLevelUp(); // its popup (components/LevelUpPopup.js) goes first

  // The open modal: 'todayPlan' | 'updatePlan' | 'record' | 'mindDump' | 'lockIn' | 'food' | 'editWeek' | 'coach'
  const [modal, setModal] = useState(null);
  const close = useCallback(() => setModal(null), []);
  const open = useMemo(() => {
    const opener = (name) => () => setModal(name);
    return {
      updatePlan: opener('updatePlan'),
      record: opener('record'),
      mindDump: opener('mindDump'),
      lockIn: opener('lockIn'),
      food: opener('food'),
      editWeek: opener('editWeek'),
      coach: opener('coach'),
    };
  }, []);

  const goals = useMemo(() => (profile ? getTodayGoals(profile, today, week) : []), [profile, today, week]);

  useEffect(() => {
    if (!profile || !todayLoaded || popupShownThisLaunch) return;
    popupShownThisLaunch = true;
    setModal('todayPlan');
  }, [profile, todayLoaded]);

  // Goal-completed popup — after the level-up popup. Waits for any open
  // modal to finish closing (iOS can't show two at once)
  const [goalVisible, setGoalVisible] = useState(false);
  useEffect(() => {
    if (!goalsDone || modal || levelUp !== null) return undefined;
    const timer = setTimeout(() => setGoalVisible(true), 500);
    return () => clearTimeout(timer);
  }, [goalsDone, modal, levelUp]);

  // Pull to refresh ('pull') and the Sync button ('sync') — the spinner shows for at least 1s
  const [syncing, setSyncing] = useState(null);
  const sync = async (from) => {
    if (syncing) return;
    setSyncing(from);
    try {
      await Promise.all([refresh(), wait(1000)]);
    } finally {
      setSyncing(null);
    }
  };

  const openWeightTracker = useCallback(() => {
    setModal(null);
    navigation.navigate('WeightTrackerScreen');
  }, [navigation]);
  const openMacros = useCallback(() => navigation.navigate('UpdateMacrosPlan'), [navigation]);

  const xpChanged = useRef(false); // a Mind Dump task gave or took XP
  const closeMindDump = () => {
    close();
    home.loadTasks();
    if (xpChanged.current) home.loadProfile();
    xpChanged.current = false;
  };

  if (!profile) {
    if (home.loading) return <LoadingScreen />;
    return (
      <View style={[styles.container, styles.empty]}>
        <StatusBar barStyle="light-content" />
        <ScreenBackground />
        <Ionicons name="person-circle-outline" size={40} color={color.text} />
        <Text style={type.heading}>No profile found</Text>
        <Text style={[type.body, styles.emptyText]}>We couldn't load your plan. Check your connection and try again.</Text>
        <HomeButton variant="primary" label="Retry" icon="refresh" onPress={home.retryProfile} style={styles.retry} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />
      <ScreenBackground />

      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + space(1), paddingBottom: space(8) + tabSpace }]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          // The native spinner is hidden; RefreshSpinner shows the lime one
          <RefreshControl
            refreshing={syncing === 'pull'}
            onRefresh={() => sync('pull')}
            tintColor="transparent"
            colors={['transparent']}
            progressBackgroundColor="transparent"
          />
        }
      >
        <RefreshSpinner visible={syncing !== null} />

        <TopActionBar
          navigation={navigation}
          left={<Level totalXP={profile.totalXP} />}
          actions={[
            { key: 'coach', icon: 'person', label: 'Find a Coach', showLabel: true, onPress: open.coach },
            { key: 'sync', icon: 'sync', label: 'Sync', onPress: () => sync('sync'), spinning: syncing !== null, afterSettings: true },
          ]}
        />

        <TodayCard
          goals={goals}
          tasks={home.tasks}
          onUpdatePlan={open.updatePlan}
          onRecord={open.record}
          onWeightTracker={openWeightTracker}
          onMindDump={open.mindDump}
        />

        <NutritionCard eaten={home.macros} profile={profile} onEditMacros={openMacros} onAddFood={open.food} />

        <WeekCard
          totals={week}
          status={home.weekStatus}
          profile={profile}
          onUpdatePlan={open.updatePlan}
          onEditWeek={open.editWeek}
          onRetry={home.loadTotals}
        />
      </ScrollView>

      <TodayPlanPopup
        visible={modal === 'todayPlan'}
        dayName={today.name}
        goals={goals}
        onClose={close}
        onWeightTracker={openWeightTracker}
      />
      <UpdatePlanIndividualSelectionModal visible={modal === 'updatePlan'} onClose={close} onSave={home.reload} />
      <AddTodayPlanModal visible={modal === 'record'} program={getProgram(profile)} onClose={close} onSave={home.reload} />
      <EditWeeklyActivityModal visible={modal === 'editWeek'} program={getProgram(profile)} onClose={close} onSave={home.reload} />
      <MindDumpModal
        visible={modal === 'mindDump'}
        onClose={closeMindDump}
        onXPChange={() => { xpChanged.current = true; }}
      />
      <LockInModeModal
        visible={modal === 'lockIn'}
        onClose={close}
        onBegin={() => {
          close();
          navigation.navigate('LockInModeScreen');
        }}
      />
      <AddMacrosModal
        visible={modal === 'food'}
        caloriesConsumed={home.macros.calories}
        proteinConsumed={home.macros.protein}
        carbohydratesConsumed={home.macros.carbohydrates}
        fatsConsumed={home.macros.fats}
        {...home.macroSetters}
        onSave={home.checkRewards}
        onClose={close}
      />
      <AddComingSoonModal visible={modal === 'coach'} onClose={close} />
      <XPRewardSuccessModal
        visible={goalVisible}
        goals={goalsDone}
        onClose={() => {
          setGoalVisible(false);
          home.setGoalsDone(null);
        }}
      />
    </View>
  );
}

// Level ring + XP for the header, from the profile that's already loaded
function Level({ totalXP }) {
  const { currentXP, levelXP, level } = getLevelProgress(totalXP || 0);
  return (
    <View style={styles.level} accessible accessibilityLabel={`Level ${level}, ${currentXP} of ${levelXP} XP`}>
      <ProgressRing progress={currentXP / levelXP} color={color.accent} size={40} stroke={4} label={String(level)} labelSize={15} labelStyle={styles.levelNumber} />
      <Text style={type.label}>Level {level}</Text>
      <Text style={styles.xp}>{currentXP}/{levelXP} XP</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: color.bg },
  content: { paddingHorizontal: space(4), gap: space(3) },
  level: { alignItems: 'center' },
  xp: { ...type.label, fontSize: 11 },
  levelNumber: { fontWeight: '800' },
  empty: { justifyContent: 'center', alignItems: 'center', paddingHorizontal: space(8), gap: space(2) },
  emptyText: { textAlign: 'center' },
  retry: { marginTop: space(4), alignSelf: 'stretch' },
});
