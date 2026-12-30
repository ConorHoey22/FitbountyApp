import React, { memo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { HomeButton, color, space, type } from '../homeDesign';
import Card, { BarRow, formatNumber, progressOf } from './Card';
import getWeekGoals, { isLeftOut } from './weekGoals';

function WeekCard({ totals, status, profile, onUpdatePlan, onEditWeek, onRetry }) {
  const [open, setOpen] = useState(false);

  const metrics = getWeekGoals(profile, totals);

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
        <View style={styles.bars}>
          {metrics.map((metric) => {
            const { label, unit, value, goal, tint } = metric;
            const leftOut = isLeftOut(metric);
            return (
              <BarRow
                key={label}
                title={`${label} · ${unit}`}
                value={leftOut ? 'N/A' : `${formatNumber(value)}/${formatNumber(goal)}`}
                progress={leftOut ? 1 : progressOf(value, goal)}
                color={tint}
                dim={leftOut}
              />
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
  bars: { gap: space(3) },
  state: { flexDirection: 'row', alignItems: 'center', gap: space(3), minHeight: 44 },
});
