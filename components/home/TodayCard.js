import React, { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import FitBountyMascot from '../FitBountyMascot';
import { HomeButton, space } from '../homeDesign';
import Card, { RingRow } from './Card';

const Mascot = memo(FitBountyMascot);

function TodayCard({ goals, tasks, onUpdatePlan, onRecord, onWeightTracker, onMindDump }) {
  return (
    <Card
      title="Today's Plan"
      actions={[
        { icon: 'options', label: 'Update Plan', onPress: onUpdatePlan },
        { icon: 'add', label: 'Record Activity', onPress: onRecord, primary: true },
      ]}
    >
      <View style={styles.row}>
        <Mascot size={176} animation="random" />
        <View style={styles.goals}>
          {goals.map((goal) => (
            <RingRow key={goal.title} title={goal.title} value={goal.value} progress={goal.progress} color={goal.color} />
          ))}
        </View>
      </View>

      <View style={styles.buttons}>
        <HomeButton icon="scale-outline" label="Weight Tracker" onPress={onWeightTracker} style={styles.button} />
        <HomeButton
          icon="pencil"
          label={`Mind Dump${tasks.total > 0 ? ` (${tasks.done}/${tasks.total})` : ''}`}
          onPress={onMindDump}
          style={styles.button}
        />
      </View>
    </Card>
  );
}

export default memo(TodayCard);

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space(3) },
  goals: { flex: 1, gap: space(3) },
  buttons: { flexDirection: 'row', gap: space(2), marginTop: space(5) },
  button: { flex: 1, paddingHorizontal: space(2), borderColor: 'rgba(255,255,255,0.22)' },
});
