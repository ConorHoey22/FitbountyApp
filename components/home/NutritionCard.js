import React, { memo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import ProgressRing from '../ProgressRing';
import { color, space, type } from '../homeDesign';
import Card, { RingRow, formatNumber, progressOf } from './Card';

const RING = 116;
const MACROS = [
  { key: 'protein', label: 'Protein', color: color.protein },
  { key: 'carbohydrates', label: 'Carbs', color: color.carbs },
  { key: 'fats', label: 'Fat', color: color.fat },
];

function NutritionCard({ eaten, profile, onEditMacros, onAddFood }) {
  const [open, setOpen] = useState(false);
  const left = Math.max((profile.calories || 0) - eaten.calories, 0);

  return (
    <Card
      title="Nutrition Plan"
      open={open}
      onToggle={() => setOpen((o) => !o)}
      actions={[
        { icon: 'options', label: 'Edit Macros', onPress: onEditMacros },
        { icon: 'add', label: 'Add Food', onPress: onAddFood, primary: true },
      ]}
    >
      <View style={styles.row}>
        <View style={styles.calories}>
          <View>
            <ProgressRing progress={progressOf(eaten.calories, profile.calories)} color={color.calories} size={RING} stroke={9} />
            <View style={styles.ringCentre} pointerEvents="none">
              <Text style={[type.title, styles.ringValue]} numberOfLines={1} adjustsFontSizeToFit>{formatNumber(left)}</Text>
              <Text style={type.label}>kcal left</Text>
            </View>
          </View>
          <Text style={type.label}>{formatNumber(eaten.calories)}/{formatNumber(profile.calories)} kcal</Text>
        </View>

        <View style={styles.macros}>
          {MACROS.map(({ key, label, color: tint }) => {
            const progress = progressOf(eaten[key], profile[key]);
            return (
              <RingRow
                key={key}
                title={label}
                value={`${formatNumber(eaten[key])}/${formatNumber(profile[key])} g`}
                progress={progress}
                color={progress >= 1 ? color.done : tint}
              />
            );
          })}
        </View>
      </View>
    </Card>
  );
}

export default memo(NutritionCard);

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space(5) },
  calories: { alignItems: 'center', gap: space(2) },
  ringCentre: { position: 'absolute', width: RING, height: RING, alignItems: 'center', justifyContent: 'center' },
  ringValue: { maxWidth: RING - 28 },
  macros: { flex: 1, gap: space(3) },
});
