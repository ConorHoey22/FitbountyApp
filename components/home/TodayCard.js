import React, { memo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { HomeButton, radius, space, type } from '../homeDesign';
import Card from './Card';

// One goal: its icon, today's number, the goal under it and a bar along the bottom.
// Reached → the tile is tinted in its own colour, with a tick.
function GoalTile({ goal }) {
  const { title, color: tint, progress, needed, out, tile } = goal;
  const done = needed && progress >= 1;

  return (
    <View
      style={[styles.tile, done && { backgroundColor: `${tint}26`, borderColor: `${tint}80` }, out && styles.faded]}
      accessible
      accessibilityLabel={`${title} ${goal.value}${done ? ', complete' : ''}`}
    >
      <View style={styles.tileTop}>
        <Ionicons name={tile.icon} size={18} color={tint} />
        {done && <Ionicons name="checkmark-circle" size={18} color={tint} />}
      </View>
      <Text style={type.label} numberOfLines={1}>{title}</Text>
      <Text style={[type.title, styles.big]} numberOfLines={1} adjustsFontSizeToFit>{tile.big}</Text>
      <Text style={type.label} numberOfLines={1} adjustsFontSizeToFit>{tile.small}</Text>
      <View style={styles.track}>
        {progress > 0 && <View style={[styles.fill, { width: `${progress * 100}%`, backgroundColor: tint }]} />}
      </View>
    </View>
  );
}

function TodayCard({ goals, tasks, onUpdatePlan, onRecord, onWeightTracker, onMindDump }) {
  const [open, setOpen] = useState(true);

  return (
    <Card
      title="Today's Plan"
      open={open}
      onToggle={() => setOpen((o) => !o)}
      actions={[
        { icon: 'options', label: 'Update Plan', onPress: onUpdatePlan },
        { icon: 'add', label: 'Record Activity', onPress: onRecord, primary: true },
      ]}
    >
      <View style={styles.tiles}>
        {goals.map((goal) => <GoalTile key={goal.title} goal={goal} />)}
      </View>

      <View style={styles.buttons}>
        <HomeButton size="sm" icon="scale-outline" label="Weight Tracker" onPress={onWeightTracker} style={styles.button} />
        <HomeButton
          size="sm"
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
  tiles: { flexDirection: 'row', gap: space(2) },
  tile: {
    flex: 1,
    padding: space(3),
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: 'transparent',
    backgroundColor: 'rgba(255,255,255,0.07)',
  },
  faded: { opacity: 0.4 },
  tileTop: { flexDirection: 'row', justifyContent: 'space-between', height: 18, marginBottom: space(2) },
  big: { fontSize: 24, lineHeight: 30 },
  track: { height: 6, marginTop: space(3), borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,0.14)', overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.pill },
  buttons: { flexDirection: 'row', gap: space(2), marginTop: space(3) },
  button: { flex: 1, paddingHorizontal: space(2), borderColor: 'rgba(255,255,255,0.22)' },
});
