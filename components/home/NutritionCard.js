import React, { memo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';
import { color, space, type } from '../homeDesign';
import Card, { BarRow, formatNumber, progressOf } from './Card';

const MACROS = [
  { key: 'protein', label: 'Protein', color: color.protein },
  { key: 'carbohydrates', label: 'Carbs', color: color.carbs },
  { key: 'fats', label: 'Fat', color: color.fat },
];

// The calories ring: a quarter each for protein, carbs, fat and calories, clockwise from the top.
// Each quarter fills on its own as that one gets closer to its goal.
const RING = 124;
const STROKE = 11;
const GAP = 5; // between quarters
const RADIUS = (RING - STROKE) / 2;
const LENGTH = 2 * Math.PI * RADIUS;
const QUARTER = LENGTH / 4 - GAP;
const QUARTERS = [...MACROS, { key: 'calories', color: color.calories }];

const Arc = ({ index, length, stroke }) => (
  <Circle
    r={RADIUS}
    stroke={stroke}
    strokeWidth={STROKE}
    fill="none"
    strokeDasharray={[length, LENGTH]}
    strokeDashoffset={-(index * LENGTH) / 4 - GAP / 2}
  />
);

const CaloriesRing = ({ eaten, profile }) => (
  <Svg width={RING} height={RING} viewBox={`${-RING / 2} ${-RING / 2} ${RING} ${RING}`}>
    <G transform="rotate(-90)">
      {QUARTERS.map(({ key, color: tint }, index) => {
        const progress = progressOf(eaten[key], profile[key]);
        return (
          <React.Fragment key={key}>
            <Arc index={index} length={QUARTER} stroke="rgba(255,255,255,0.14)" />
            {progress > 0 && <Arc index={index} length={QUARTER * progress} stroke={tint} />}
          </React.Fragment>
        );
      })}
    </G>
  </Svg>
);

// Rounded on the card only (87.8 → 88), like MyFitnessPal — the exact amounts stay saved, and the ring and bars use them
const whole = (n) => formatNumber(n == null ? n : Math.round(n));

function NutritionCard({ eaten, profile, onEditMacros, onAddFood }) {
  const [open, setOpen] = useState(true);
  const left = Math.max(Math.round(profile.calories || 0) - Math.round(eaten.calories), 0);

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
            <CaloriesRing eaten={eaten} profile={profile} />
            <View style={styles.ringCentre} pointerEvents="none">
              <Text style={[type.title, styles.ringValue]} numberOfLines={1} adjustsFontSizeToFit>{formatNumber(left)}</Text>
              <Text style={type.label}>kcal left</Text>
            </View>
          </View>
          <Text style={type.label}>{whole(eaten.calories)}/{whole(profile.calories)} kcal</Text>
        </View>

        <View style={styles.bars}>
          {MACROS.map(({ key, label, color: tint }) => (
            <BarRow
              key={key}
              title={label}
              value={`${whole(eaten[key])}/${whole(profile[key])} g`}
              progress={progressOf(eaten[key], profile[key])}
              color={tint}
            />
          ))}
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
  ringValue: { maxWidth: RING - 36 },
  bars: { flex: 1, gap: space(4) },
});
