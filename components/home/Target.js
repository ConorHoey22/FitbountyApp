import React, { memo, useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Line, Path } from 'react-native-svg';
import { color } from '../homeDesign';

// The FIT-BOUNTY target in the Cardio success popup, drawn like the logo. An arrow flies in,
// hits the middle, the target shakes and the arrow stays in. Only for show.

const SIZE = 132;          // the drawing below, on screen
const FLY_FROM = 320;      // how far away the arrow starts, up and to the right
export const POPUP_DELAY_MS = 600; // lets the popup open first
export const CARD = '#0B0F22';    // about the card's colour, for the gap around the arrow

// Same shapes as the logo, measured from the middle of the target
const VIEW_BOX = '-160 -160 320 320';
const ARROW_HEAD = 'M60 -72 L62 -93 L117 -148 L115 -114 L150 -117 L95 -61 L74 -58 Z';

const Rings = memo(() => (
  <Svg width={SIZE} height={SIZE} viewBox={VIEW_BOX}>
    <Circle r={115} stroke={color.accent} strokeWidth={18} fill="none" />
    <Circle r={66} stroke={color.accent} strokeWidth={18} fill="none" />
    <Circle r={26} fill={color.accent} />
  </Svg>
));

// The dark outline keeps the arrow clear of the rings, like the logo
const Arrow = memo(() => (
  <Svg width={SIZE} height={SIZE} viewBox={VIEW_BOX}>
    <G stroke={CARD} strokeWidth={18} strokeLinejoin="round">
      <Line x1={18} y1={-18} x2={70} y2={-70} strokeWidth={36} />
      <Path d={ARROW_HEAD} fill={CARD} />
    </G>
    <Line x1={0} y1={0} x2={72} y2={-72} stroke={color.accent} strokeWidth={18} />
    <Path d={ARROW_HEAD} fill={color.accent} />
  </Svg>
));

// hit: { id } to play, or null. Starts once the popup has opened.
function Target({ hit }) {
  const show = useRef(new Animated.Value(0)).current;  // the arrow
  const fly = useRef(new Animated.Value(0)).current;   // 0 = far away, 1 = in the middle
  const shake = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!hit) return undefined;
    let active = true;
    let animation;
    const to = (value, toValue, duration, easing = Easing.out(Easing.quad)) =>
      Animated.timing(value, { toValue, duration, easing, useNativeDriver: true });

    AccessibilityInfo.isReduceMotionEnabled().catch(() => false).then((still) => {
      if (!active) return;
      fly.setValue(still ? 1 : 0); // Reduce Motion is on → the arrow just fades in, already there
      animation = still
        ? to(show, 1, 250)
        : Animated.sequence([
          Animated.delay(POPUP_DELAY_MS),
          Animated.parallel([to(show, 1, 60), to(fly, 1, 380, Easing.in(Easing.quad))]),
          to(shake, 1, 50), to(shake, -1, 80), to(shake, 0.6, 80), to(shake, -0.3, 70), to(shake, 0, 70),
        ]);
      animation.start();
    });

    return () => {
      active = false;
      animation?.stop();
      [show, fly, shake].forEach((value) => value.setValue(0));
    };
  }, [hit, show, fly, shake]);

  const far = (distance) => fly.interpolate({ inputRange: [0, 1], outputRange: [distance, 0] });

  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View
        style={{
          transform: [
            { translateX: shake.interpolate({ inputRange: [-1, 1], outputRange: [7, -7] }) },
            { rotate: shake.interpolate({ inputRange: [-1, 1], outputRange: ['4deg', '-4deg'] }) },
          ],
        }}
      >
        <Rings />
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: show, transform: [{ translateX: far(FLY_FROM) }, { translateY: far(-FLY_FROM) }] }]}>
          <Arrow />
        </Animated.View>
      </Animated.View>
    </View>
  );
}

export default memo(Target);
