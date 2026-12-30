import React from 'react';
import { View, StyleSheet } from 'react-native';
import { color, radius, border } from './homeDesign';

// App card — Home's design: a flat purple-black surface with a crisp 1px border.
// No gradient, no shadow.
//
// `gradient` / `fill` are still accepted so existing screens don't break, but
// they're ignored — every card is the same flat surface now.
// (Before: a purple → blue gradient fill ['#2C2A48', '#222036', '#19182A'] on '#22222E' with a '#42425A' edge.)
export const CARD_BG = color.surface;
export const CARD_BORDER = color.cardBorder;
export const CARD_FILL = [color.surface, color.surface];

// Drop-in fill for screens that draw their own card View: put <CardFill /> first inside it.
export const CardFill = () => (
  <View style={[StyleSheet.absoluteFill, { backgroundColor: CARD_BG }]} pointerEvents="none" />
);

export default function GlassCard({ style, children }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: CARD_BG,
    borderRadius: radius.lg,
    borderWidth: border.card,
    borderColor: CARD_BORDER,
    overflow: 'hidden',
  },
});
