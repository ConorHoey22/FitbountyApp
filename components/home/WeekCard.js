import React, { memo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import ProgressRing from '../ProgressRing';
import { HomeButton, color, space, type } from '../homeDesign';
import Card, { formatNumber, progressOf } from './Card';

function WeekCard({ totals, status, profile, onUpdatePlan, onEditWeek, onRetry }) {
  const [open, setOpen] = useState(false);

  const metrics = [
    { label: 'Cardio', unit: 'minutes', value: totals.cardio, goal: profile.cardioGoal, tint: color.cardio },
    { label: 'Steps', unit: 'Keep Moving!', value: totals.steps, goal: (profile.stepGoal || 0) * 7, tint: color.steps }, // stepGoal is daily
    { label: 'Workouts', unit: 'sessions', value: totals.workouts, goal: profile.workoutSessionsGoal, tint: color.workout },
  ];

  return (
    <Card
      title="Weekly Plan"
      open={open}
      onToggle={() => setOpen((o) => !o)}
      actions={[
        { icon: 'options', label: 'Update Plan', onPress: onUpdatePlan, disabled: status === 'loading' },
        { icon: 'create', label: 'Edit Week', onPress: onEditWeek, primary: true },
      ]}
    >
      {status === 'loading' && (
        <View style={styles.state}>
          <ActivityIndicator size="small" color={color.text} />
          <Text style={type.body}>Loading this week…</Text>
        </View>
      )}

      {status === 'error' && (
        <View style={styles.state}>
          <Ionicons name="alert-circle" size={18} color={color.danger} />
          <Text style={[type.body, styles.flex1]}>Couldn't load this week's totals.</Text>
          <HomeButton size="sm" label="Retry" icon="refresh" onPress={onRetry} />
        </View>
      )}

      {status === 'ready' && (
        <View style={styles.row}>
          {metrics.map(({ label, unit, value, goal, tint }) => {
            const progress = progressOf(value, goal);
            return (
              <View key={label} style={styles.metric}>
                <ProgressRing
                  progress={progress}
                  color={progress >= 1 ? color.done : tint}
                  size={76}
                  stroke={7}
                  label={`${Math.round(progress * 100)}%`}
                  labelStyle={styles.percent}
                />
                <Text style={[type.label, styles.label]}>{label}</Text>
                <Text style={type.value} numberOfLines={1} adjustsFontSizeToFit>{formatNumber(value)}/{formatNumber(goal)}</Text>
                <Text style={[type.label, styles.unit]} numberOfLines={1}>{unit}</Text>
              </View>
            );
          })}
        </View>
      )}
    </Card>
  );
}

export default memo(WeekCard);

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  row: { flexDirection: 'row', gap: space(2) },
  metric: { flex: 1, alignItems: 'center', gap: 2 },
  percent: { fontWeight: '700' },
  label: { marginTop: space(2) },
  unit: { fontWeight: '500' },
  state: { flexDirection: 'row', alignItems: 'center', gap: space(3), minHeight: 44 },
});
