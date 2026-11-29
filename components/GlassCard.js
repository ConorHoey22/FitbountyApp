import React from 'react';
import { View, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

// App card — solid grey-black, the same as the Workouts list cards
// (WorkoutsScreen: CARD '#22222E', BORDER '#42425A').
//
// Previously a Liquid Glass card (expo-glass-effect) with an optional colour
// wash via `gradient`. `gradient` is still accepted so existing screens don't
// break, but it's ignored — every card is the same grey-black now.
export const CARD_BG = '#22222E';
export const CARD_BORDER = '#42425A';
// App-wide card gradient — grey-blue (top-left) → dark slate (bottom-right)
export const CARD_FILL = ['#2C2A48', '#222036', '#19182A']; // dark grey with a midnight blue / purple tint. Tried: grey-blue ['#4B5D78', '#2C3A50', '#161D2A'], purple → black ['#3A2470', '#1A0F33', '#000000']

// Drop-in gradient for screens that draw their own card View: put <CardFill /> first inside it
// (the card needs overflow: 'hidden' and a borderRadius).
export const CardFill = ({ colors = CARD_FILL }) => (
  <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} pointerEvents="none" />
);

// Every card gets CARD_FILL. `fill` (optional) overrides it for one card.
export default function GlassCard({ style, gradient, fill = CARD_FILL, children }) {
  return (
    <View style={[styles.card, style]}>
      {fill && (
        <LinearGradient
          colors={fill}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />
      )}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: CARD_BG,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: CARD_BORDER,
    overflow: 'hidden',
  },
});
