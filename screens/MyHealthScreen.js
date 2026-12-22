import React from 'react';
import { ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import ProgressRing from '../components/ProgressRing';
import ScreenBackground from '../components/ScreenBackground';
import ScreenLogo from '../components/ScreenLogo';
import { cardSurface, progressOf } from '../components/home/Card';
import { color, space, type } from '../components/homeDesign';
import useTabBarSpace from '../utils/useTabBarSpace';

// My Health — dashboard for health metrics (HRV, resting heart rate, recovery,
// sleep, water intake, VO₂ max).
//
// No data source is connected yet, so every value is null and shows "—".
// To display real data, fill in `health` below (e.g. from Apple Health / a
// wearable) — the cards update automatically.
const health = {
  recovery: null,      // %   (0–100)
  hrv: null,           // ms
  restingHeartRate: null, // bpm
  sleepHours: null,    // hours
  sleepGoal: 8,        // hours
  vo2Max: null,        // ml/kg/min
  waterLitres: null,   // litres today
  waterGoal: 2.5,      // litres
};

// Metrics with a daily goal — shown as rings
const GOALS = [
  { key: 'sleepHours',  goalKey: 'sleepGoal', label: 'Sleep',        icon: 'moon',  unit: 'hrs', color: '#818CF8' },
  { key: 'waterLitres', goalKey: 'waterGoal', label: 'Water Intake', icon: 'water', unit: 'L',   color: '#06B6D4' },
];

// Latest readings — just a number
const READINGS = [
  { key: 'hrv',              label: 'HRV',        icon: 'pulse',       unit: 'ms',        color: '#8B5CF6' },
  { key: 'restingHeartRate', label: 'Resting HR', icon: 'heart',       unit: 'bpm',       color: '#F43F5E' },
  { key: 'vo2Max',           label: 'VO₂ Max',    icon: 'speedometer', unit: 'ml/kg/min', color: '#F59E0B' },
];

const hasValue = (v) => v !== null && v !== undefined;
const show = (v) => (hasValue(v) ? String(v) : '—');

const recoveryCaption = (recovery) => {
  if (!hasValue(recovery)) return 'No data yet';
  if (recovery >= 67) return 'Ready to train hard';
  return recovery >= 34 ? 'Train moderately' : 'Prioritise rest';
};

const spoken = (label, value, unit) => `${label}, ${hasValue(value) ? `${value} ${unit}` : 'no data yet'}`;

export default function MyHealthScreen() {
  const insets = useSafeAreaInsets();
  const tabSpace = useTabBarSpace(); // room for the floating tab bar
  const { recovery } = health;

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />
      <ScreenBackground />

      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + space(1), paddingBottom: space(8) + tabSpace }]}
        showsVerticalScrollIndicator={false}
      >
        <ScreenLogo style={styles.logo} />

        <View style={styles.header}>
          <Text style={styles.title} accessibilityRole="header">Your Health</Text>
          <Text style={type.body}>Recovery, heart, sleep and hydration at a glance.</Text>
        </View>

        <View style={[cardSurface, styles.recovery]} accessible accessibilityLabel={spoken('Recovery', recovery, '%')}>
          <View style={styles.recoveryText}>
            <MetricLabel icon="battery-charging" tint={color.done} label="Recovery" textStyle={type.title} />
            <Text style={type.body}>{recoveryCaption(recovery)}</Text>
          </View>
          <ProgressRing
            progress={progressOf(recovery, 100)}
            color={color.done}
            size={104}
            stroke={9}
            trackAlpha="59"
            label={hasValue(recovery) ? `${recovery}%` : '—'}
            labelStyle={styles.ringNumber}
          />
        </View>

        <View style={styles.row}>
          {GOALS.map((m) => (
            <View key={m.key} style={[cardSurface, styles.tile, styles.goal]} accessible accessibilityLabel={`${spoken(m.label, health[m.key], m.unit)}, goal ${health[m.goalKey]} ${m.unit}`}>
              <MetricLabel icon={m.icon} tint={m.color} label={m.label} />
              <ProgressRing
                progress={progressOf(health[m.key], health[m.goalKey])}
                color={m.color}
                size={88}
                stroke={8}
                label={show(health[m.key])}
                labelStyle={styles.ringNumber}
              />
              <Text style={type.label}>Goal {health[m.goalKey]} {m.unit}</Text>
            </View>
          ))}
        </View>

        <View style={styles.row}>
          {READINGS.map((m) => (
            <View key={m.key} style={[cardSurface, styles.tile, styles.reading]} accessible accessibilityLabel={spoken(m.label, health[m.key], m.unit)}>
              <Ionicons name={m.icon} size={20} color={m.color} />
              <Text style={type.label} numberOfLines={1} adjustsFontSizeToFit>{m.label}</Text>
              <Text style={styles.number} numberOfLines={1} adjustsFontSizeToFit>{show(health[m.key])}</Text>
              <Text style={styles.small} numberOfLines={1}>{m.unit}</Text>
            </View>
          ))}
        </View>

        <Text style={[styles.small, styles.footnote]}>
          Health data will appear here once a data source is connected.
        </Text>
      </ScrollView>
    </View>
  );
}

const MetricLabel = ({ icon, tint, label, textStyle = type.label }) => (
  <View style={styles.metricLabel}>
    <Ionicons name={icon} size={18} color={tint} />
    <Text style={[textStyle, styles.shrink]} numberOfLines={1}>{label}</Text>
  </View>
);

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: color.bg },
  content: { paddingHorizontal: space(4), gap: space(3) },
  logo: { marginBottom: 0 },
  header: { gap: space(1), marginBottom: space(1) },
  title: { ...type.display, fontSize: 28, lineHeight: 34 },

  recovery: { flexDirection: 'row', alignItems: 'center', gap: space(3) },
  recoveryText: { flex: 1, gap: space(2) },
  metricLabel: { flexDirection: 'row', alignItems: 'center', gap: space(2) },
  shrink: { flexShrink: 1 },
  ringNumber: { fontWeight: '800' },

  row: { flexDirection: 'row', gap: space(3) },
  tile: { flex: 1 },
  goal: { alignItems: 'center', gap: space(3) },
  reading: { paddingHorizontal: space(3), gap: space(1) },
  number: { ...type.display, fontSize: 26, lineHeight: 32, fontVariant: ['tabular-nums'] },
  small: { ...type.label, fontSize: 12 },
  footnote: { textAlign: 'center', marginTop: space(1) },
});
