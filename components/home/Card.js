import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { HomeButton, color, radius, space, type } from '../homeDesign';

// Shared pieces for Home's cards

// Exact number, never shortened (2999 stays 2999, not 3k)
export const formatNumber = (n) => (n == null ? '—' : String(n));
export const progressOf = (value, goal) => (goal ? Math.min(value / goal, 1) : 0);

// The card look on its own, for cards without a title row (My Health)
export const cardSurface = {
  padding: space(4),
  borderRadius: 24,
  backgroundColor: 'rgba(9,12,30,0.72)',
  borderWidth: 1,
  borderColor: 'rgba(255,255,255,0.10)',
};

// actions: [{ icon, label, onPress, primary, disabled }]
// Pass onToggle to make the card collapsible
export default function Card({ title, actions = [], open = true, onToggle, children }) {
  return (
    <View style={cardSurface}>
      <View style={styles.header}>
        {onToggle ? (
          <Pressable
            style={({ pressed }) => [styles.toggle, pressed && styles.pressed]}
            onPress={onToggle}
            accessibilityRole="button"
            accessibilityState={{ expanded: open }}
            accessibilityLabel={`${title}, ${open ? 'collapse' : 'expand'}`}
          >
            <Text style={type.heading} numberOfLines={1}>{title}</Text>
            <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={color.text} />
          </Pressable>
        ) : (
          <Text style={[type.heading, styles.title]} numberOfLines={1}>{title}</Text>
        )}
        {actions.map((a) => (
          <HomeButton
            key={a.label}
            size="sm"
            iconOnly
            icon={a.icon}
            iconSize={a.icon === 'add' ? 18 : 16}
            variant={a.primary ? 'primary' : 'secondary'}
            style={[styles.button, !a.primary && styles.quietButton]}
            accessibilityLabel={a.label}
            onPress={a.onPress}
            disabled={a.disabled}
          />
        ))}
      </View>
      {open && <View style={styles.body}>{children}</View>}
    </View>
  );
}

// Progress bar with its name and numbers above it. dim: nothing to do here (N/A)
export const BarRow = ({ progress, color: tint, title, value, dim = false }) => (
  <View style={[styles.barRow, dim && styles.dim]} accessible accessibilityLabel={`${title} ${value}`}>
    <View style={styles.barText}>
      <Text style={type.label} numberOfLines={1}>{title}</Text>
      <Text style={[type.value, styles.barValue]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
    </View>
    <View style={styles.barTrack}>
      {progress > 0 && <View style={[styles.barFill, { width: `${progress * 100}%`, backgroundColor: tint }]} />}
    </View>
  </View>
);

// Small round button with only an icon
export const IconButton = ({ icon, label, tint = color.text, onPress }) => (
  <Pressable
    style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
    onPress={onPress}
    hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
    accessibilityRole="button"
    accessibilityLabel={label}
  >
    <Ionicons name={icon} size={16} color={tint} />
  </Pressable>
);

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: space(2) },
  title: { flex: 1 },
  toggle: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space(2), borderRadius: radius.md },
  pressed: { opacity: 0.6 },
  button: { width: 38, height: 38 },
  quietButton: { backgroundColor: 'rgba(255,255,255,0.10)', borderColor: 'transparent' },
  iconButton: { width: 38, height: 38, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.10)' },
  body: { marginTop: space(4) },
  barRow: { gap: space(1) },
  dim: { opacity: 0.35 },
  barText: { flexDirection: 'row', alignItems: 'center', gap: space(2) },
  barValue: { flex: 1, textAlign: 'right' },
  barTrack: { height: 8, borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,0.14)', overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: radius.pill },
});
