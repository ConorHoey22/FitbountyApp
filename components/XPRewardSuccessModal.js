import React, { useEffect, useMemo, useRef } from 'react';
import {
  Modal,
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  Animated,
  Easing,
  Platform,
} from 'react-native';
import { FullWindowOverlay } from 'react-native-screens';
import { Ionicons } from '@expo/vector-icons';
import { color } from './homeDesign';
import Target, { CARD, POPUP_DELAY_MS } from './home/Target';

// Celebration popup:
//   level — an XP award took the user to a new level
//   goals — [{ title, xp }] goals just completed, with the XP each gave (0 = not shown).
//           Today's Cardio shows the target with the arrow hitting it instead of an icon
// iOS can't open a Modal while another is open, so the level popup uses a layer above everything
const TopLayer = ({ visible, children }) => (visible ? <FullWindowOverlay>{children}</FullWindowOverlay> : null);

const XPRewardSuccessModal = ({ visible, level, goals, onClose }) => {
  const ready = goals != null || level != null;
  const done = goals && GOAL_ORDER.map((title) => goals.find((g) => g.title === title)).filter(Boolean);
  const look = done && (done.length === 1 ? GOALS[done[0].title] : SEVERAL_GOALS);
  const totalXP = done?.reduce((sum, g) => sum + g.xp, 0);
  const cardScale = useRef(new Animated.Value(0.6)).current;
  const cardOpacity = useRef(new Animated.Value(0)).current;
  const iconScale = useRef(new Animated.Value(0)).current;
  const burst = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;

  const accent = look?.color ?? LEVEL_COLOR;
  const showTarget = !!done?.some((g) => g.title === 'Cardio');
  const hit = useMemo(() => (visible && showTarget ? { id: 'popup' } : null), [visible, showTarget]);

  // Replay the entrance every time the popup opens
  useEffect(() => {
    if (!visible || !ready) return;

    cardScale.setValue(0.6);
    cardOpacity.setValue(0);
    iconScale.setValue(0);
    burst.setValue(0);
    pulse.setValue(0);

    Animated.parallel([
      Animated.spring(cardScale, { toValue: 1, friction: 6, tension: 80, useNativeDriver: true }),
      Animated.timing(cardOpacity, { toValue: 1, duration: 200, useNativeDriver: true }),
    ]).start();

    Animated.sequence([
      Animated.delay(150),
      Animated.spring(iconScale, { toValue: 1, friction: 4, tension: 120, useNativeDriver: true }),
    ]).start();

    Animated.sequence([
      Animated.delay(showTarget ? POPUP_DELAY_MS + 380 : 200), // the target's bursts as the arrow hits
      Animated.timing(burst, { toValue: 1, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]).start();

    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 900, easing: Easing.out(Easing.ease), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 0, useNativeDriver: true }),
      ])
    );
    pulseLoop.start();

    return () => pulseLoop.stop();
  }, [visible, level, goals]);

  if (!ready) return null;

  const Layer = !goals && Platform.OS === 'ios' ? TopLayer : Modal;

  return (
    <Layer transparent animationType="fade" visible={visible} onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Animated.View style={[styles.card, { opacity: cardOpacity, transform: [{ scale: cardScale }] }]}>

          {/* Icon with burst + pulse ring */}
          <View style={styles.iconArea}>
            {BURST_DOTS.map((angle, i) => {
              const rad = (angle * Math.PI) / 180;
              const distance = (i % 2 === 0 ? 70 : 54) + (showTarget ? 34 : 0); // clear of the bigger target
              return (
                <Animated.View
                  key={angle}
                  style={[
                    styles.burstDot,
                    {
                      backgroundColor: i % 3 === 0 ? NAVY : accent,
                      opacity: burst.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 1, 0] }),
                      transform: [
                        { translateX: burst.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(rad) * distance] }) },
                        { translateY: burst.interpolate({ inputRange: [0, 1], outputRange: [0, Math.sin(rad) * distance] }) },
                        { scale: burst.interpolate({ inputRange: [0, 1], outputRange: [1, 0.4] }) },
                      ],
                    },
                  ]}
                />
              );
            })}

            <Animated.View
              style={[
                styles.pulseRing,
                showTarget && styles.targetSize,
                {
                  borderColor: accent,
                  opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.6, 0] }),
                  transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.6] }) }],
                },
              ]}
            />

            <Animated.View
              style={[
                styles.iconCircle,
                showTarget && styles.targetSize,
                { backgroundColor: showTarget ? CARD : accent, transform: [{ scale: iconScale }] },
              ]}
            >
              {showTarget ? <Target hit={hit} /> : look ? <Ionicons name={look.icon} size={44} color={look.iconColor ?? WHITE} /> : <Text style={styles.levelNumber}>{level}</Text>}
            </Animated.View>
          </View>

          {/* Text */}
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{!done ? 'LEVEL UP' : done.length === 1 ? 'GOAL COMPLETE' : 'GOALS COMPLETE'}</Text>
          </View>

          <Text style={styles.title}>
            {!done ? `You reached Level ${level}!` : done.length === 1 ? look.message : `You completed ${done.length} goals!`}
          </Text>

          {done?.length > 1 && (
            <View style={styles.goals}>
              {done.map((g) => (
                <View key={g.title} style={styles.goalRow}>
                  <Ionicons name={GOALS[g.title].icon} size={18} color={GOALS[g.title].color} />
                  <Text style={styles.goalName}>{g.title}</Text>
                  {g.xp > 0 ? <Text style={styles.goalXP}>+{g.xp} XP</Text> : <Ionicons name="checkmark" size={18} color={INK} />}
                </View>
              ))}
            </View>
          )}

          {done ? (
            totalXP > 0 && <Text style={styles.xp}>+{totalXP} XP</Text>
          ) : (
            <Text style={styles.subtitle}>
              Keep it up — your next level is waiting.
            </Text>
          )}

          <TouchableOpacity style={styles.button} onPress={onClose} activeOpacity={0.85}>
            <Text style={styles.buttonText}>Nice!</Text>
          </TouchableOpacity>

        </Animated.View>
      </View>
    </Layer>
  );
};

// ─── Palette — matches Login / Home (navy, white, black) ─────────────────────
const NAVY = '#0B1F4D';
const INK = '#111111';
const WHITE = '#FFFFFF';
const MUTED = '#8C8C8C';
const LEVEL_COLOR = '#ff7722';   // same as the XP ring on Home

// Same colours as the rings on Home
const GOALS = {
  Steps: { icon: 'footsteps', color: color.steps, message: 'You completed your Steps goal!' },
  Cardio: { icon: 'heart', color: color.cardio, message: 'You completed your Cardio goal!' },
  Workout: { icon: 'barbell', color: color.workout, message: 'You completed your Workout goal!' },
  'Weekly Steps': { icon: 'footsteps', color: color.steps, message: 'You completed your weekly Steps goal!' },
  'Weekly Cardio': { icon: 'heart', color: color.cardio, message: 'You completed your weekly Cardio goal!' },
  'Weekly Workouts': { icon: 'barbell', color: color.workout, message: 'You completed your weekly Workouts goal!' },
  "Today's Plan": { icon: 'today', color: color.todayPlan, message: "You completed Today's Plan!" },
  Nutrition: { icon: 'restaurant', color: color.nutrition, message: 'You completed your Nutrition goal!' },
  'Weekly Plan': { icon: 'calendar', color: color.weeklyPlan, iconColor: INK, message: 'You completed your Weekly Plan!' },
};
const GOAL_ORDER = Object.keys(GOALS);
const SEVERAL_GOALS = { icon: 'trophy', color: color.done };

const BURST_DOTS = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330];

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: NAVY + 'CC',
    justifyContent: 'center',
    alignItems: 'center',
  },
  card: {
    width: '84%',
    backgroundColor: WHITE,
    borderRadius: 28,
    paddingHorizontal: 24,
    paddingTop: 28,
    paddingBottom: 22,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.25,
    shadowRadius: 24,
    elevation: 12,
  },
  iconArea: {
    width: 150,
    height: 130,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 6,
  },
  burstDot: {
    position: 'absolute',
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  pulseRing: {
    position: 'absolute',
    width: 92,
    height: 92,
    borderRadius: 46,
    borderWidth: 3,
  },
  iconCircle: {
    width: 92,
    height: 92,
    borderRadius: 46,
    justifyContent: 'center',
    alignItems: 'center',
  },
  targetSize: { width: 124, height: 124, borderRadius: 62 },
  levelNumber: {
    color: WHITE,
    fontSize: 40,
    fontWeight: '900',
    letterSpacing: -1,
  },
  badge: {
    backgroundColor: NAVY,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 4,
    marginBottom: 10,
  },
  badgeText: {
    color: WHITE,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  title: {
    fontSize: 22,
    fontWeight: '900',
    color: INK,
    letterSpacing: -0.5,
    textAlign: 'center',
    marginBottom: 6,
  },
  goals: {
    alignSelf: 'stretch',
    gap: 10,
    marginTop: 8,
    marginBottom: 14,
  },
  goalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  goalName: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
    color: INK,
  },
  goalXP: {
    fontSize: 15,
    fontWeight: '800',
    color: INK,
  },
  xp: {
    color: INK,
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: -0.5,
    marginBottom: 16,
  },
  subtitle: {
    fontSize: 13,
    color: MUTED,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 16,
  },
  button: {
    alignSelf: 'stretch',
    backgroundColor: INK,
    paddingVertical: 16,
    borderRadius: 999,
    alignItems: 'center',
  },
  buttonText: {
    color: WHITE,
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
});

export default XPRewardSuccessModal;
