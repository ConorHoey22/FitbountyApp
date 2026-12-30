import React from 'react';
import { TouchableOpacity, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { color, border } from './homeDesign';

// App button — Home's design.
//   - with `gradient` (e.g. lime): a filled pill in that colour (primary)
//   - without: a 1px outline pill on a clear background (secondary)
// Pass layout (flex, padding, gap…) via `style`. Pressed = fades (activeOpacity).
// (Before: the default was a purple → blue glass gradient.)

export const GLASS_BUTTON_GRADIENT = null; // default = outline (was ['rgba(139,92,246,0.35)', 'rgba(37,99,235,0.18)'])
export const GLASS_BUTTON_TEXT = '#FFFFFF';

export default function GlassButton({ style, gradient = GLASS_BUTTON_GRADIENT, children, ...touchableProps }) {
  return (
    <TouchableOpacity
      activeOpacity={0.7}
      {...touchableProps}
      style={[styles.button, !gradient && styles.outline, style, touchableProps.disabled && styles.disabled]}
    >
      {gradient && (
        <LinearGradient
          colors={gradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />
      )}
      {children}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    borderRadius: 999,
    overflow: 'hidden',
  },
  outline: {
    backgroundColor: 'transparent',
    borderWidth: border.width,
    borderColor: color.lineStrong,
  },
  disabled: { opacity: 0.4 },
});
