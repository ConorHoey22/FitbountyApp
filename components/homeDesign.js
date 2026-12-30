import React from 'react';
import { Pressable, Text, View, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

// ─── Home design tokens ──────────────────────────────────────────────────────
// One place for Home's spacing, radii, borders, colours and type scale.
// (Home + TodayPlanCard + XPBarLevel only — the rest of the app is unchanged.)

// Spacing — 4px grid: space(1) = 4, space(2) = 8, space(4) = 16 …
export const space = (n) => n * 4;

export const radius = { sm: 8, md: 12, lg: 16, pill: 999 };

export const border = { width: 1, card: 1.5 }; // card: slightly thicker edge on cards

export const color = {
  // Neutrals — flat, no gradients
  bg: '#0A0A0B',          // page
  surface: '#120E1A',     // quiet sections (Nutrition, Weekly Plan) — purple-black
  surfaceRaised: '#16121F', // the one dominant surface (Today's Plan) — purple-black
  pressed: '#221B2E',     // pressed state on neutral buttons / rows
  line: '#2A2238',        // 1px borders + dividers
  lineStrong: '#3D3350',  // outline buttons
  cardBorder: 'rgba(255,255,255,0.22)', // card edges — brighter so cards stand out from the background
  text: '#FFFFFF',
  textSecondary: '#FFFFFF', // kept white — grey text was too dark on the dark background
  placeholder: '#B4B4BC',   // hint text in dark input boxes

  // The single accent
  accent: '#F0323C',
  onAccent: '#FFFFFF', // text and icons on red

  // Main buttons — white
  button: '#FFFFFF',
  buttonPressed: '#DADADA',
  onButton: '#11142D', // text and icons on white buttons

  // Status
  danger: '#F87171',

  // Data colours — only for rings / bars, so each metric stays recognisable
  calories: '#30D158', // bright green (was orange '#FF9F0A')
  protein: '#BF5AF2',  // bright purple
  carbs: '#FFD60A',    // bright yellow
  fat: '#FF2D92',      // bright pink
  cardio: '#FF3B30',  // bright red (was rose '#F43F5E')
  steps: '#30D158',   // bright green (was cyan '#06B6D4')
  workout: '#5AC8FA', // light blue (was amber '#F59E0B')
  done: '#16A34A',

  // The target's rings, and their goal popups
  todayPlan: '#FF3B30',  // red
  nutrition: '#FF9F0A',  // orange
  weeklyPlan: '#FFD60A', // yellow
};

// System font: San Francisco on iOS, Roboto on Android — no fontFamily set,
// so each platform uses its own native font. Only the weight changes.
const F = {
  medium: { fontWeight: '500' },
  semibold: { fontWeight: '600' },
  bold: { fontWeight: '700' },
  extrabold: { fontWeight: '800' },
};

// Type scale
export const type = {
  display: { ...F.extrabold, fontSize: 32, lineHeight: 36, letterSpacing: -0.5, color: color.text },
  title:   { ...F.bold, fontSize: 22, lineHeight: 28, letterSpacing: -0.2, color: color.text },
  heading: { ...F.bold, fontSize: 17, lineHeight: 24, color: color.text },
  body:    { ...F.medium, fontSize: 15, lineHeight: 20, color: color.textSecondary },
  label:   { ...F.semibold, fontSize: 13, lineHeight: 16, color: color.textSecondary },
  value:   { ...F.bold, fontSize: 15, lineHeight: 20, color: color.text, fontVariant: ['tabular-nums'] },
  caption: { ...F.semibold, fontSize: 11, lineHeight: 16, letterSpacing: 1.2, textTransform: 'uppercase', color: color.textSecondary },
  button:  { ...F.bold, fontSize: 14, lineHeight: 20, letterSpacing: 0.2 },
};

// ─── HomeButton ──────────────────────────────────────────────────────────────
// variant: 'primary' (white fill) | 'secondary' (1px outline)
// size:    'md' (44 tall) | 'sm' (32 tall)
// icon:    Ionicons name (optional); iconOnly → round button, needs accessibilityLabel
// States:  pressed (tonal shift), disabled (faded + not tappable).
// Hover / keyboard focus don't exist on a touch iPhone — pressed is the feedback.
export function HomeButton({
  label,
  icon,
  onPress,
  variant = 'secondary',
  size = 'md',
  iconOnly = false,
  disabled = false,
  style,
  accessibilityLabel,
  iconSize: iconSizeProp, // optional — overrides the size's default icon size
}) {
  const primary = variant === 'primary';
  const fg = primary ? color.onButton : color.text;
  const iconSize = iconSizeProp ?? (size === 'sm' ? 14 : 16);

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={size === 'sm' ? 6 : 0}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        btn.base,
        size === 'sm' ? btn.sm : btn.md,
        iconOnly && (size === 'sm' ? btn.iconSm : btn.iconMd),
        primary ? btn.primary : btn.secondary,
        pressed && (primary ? btn.primaryPressed : btn.secondaryPressed),
        disabled && btn.disabled,
        style,
      ]}
    >
      {icon ? <Ionicons name={icon} size={iconSize} color={fg} /> : null}
      {!iconOnly && label ? (
        <Text style={[type.button, size === 'sm' && btn.smText, { color: fg }]} numberOfLines={1}>
          {label}
        </Text>
      ) : null}
    </Pressable>
  );
}

// Section divider — 1px tonal line
export const Divider = ({ style }) => <View style={[{ height: border.width, backgroundColor: color.line }, style]} />;

const btn = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space(2),
    borderRadius: radius.pill,
    borderWidth: border.width,
  },
  md: { height: 44, paddingHorizontal: space(4) },
  sm: { height: 32, paddingHorizontal: space(3) },
  iconMd: { width: 44, paddingHorizontal: 0 },
  iconSm: { width: 32, paddingHorizontal: 0 },
  smText: { fontSize: 13, lineHeight: 16 },

  primary: { backgroundColor: color.button, borderColor: color.button },
  primaryPressed: { backgroundColor: color.buttonPressed, borderColor: color.buttonPressed },
  secondary: { backgroundColor: 'transparent', borderColor: color.lineStrong },
  secondaryPressed: { backgroundColor: color.pressed },
  disabled: { opacity: 0.4 },
});
