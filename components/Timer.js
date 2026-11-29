import React, { useState, useEffect, useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

// Workout timer for Workout Mode — shows a Start button, which turns into
// the workout's elapsed time (counting up) once started. Tap the time to
// pause, tap again to resume.
// Controlled by the parent, all from timestamps so it stays right after
// leaving the screen:
//   startedAt — when the workout began (ms, or null)
//   pausedAt  — when it was paused (ms, or null while running)
//   pausedMs  — total time spent paused before that
//   onStart / onPause / onResume — called when tapped
const Timer = ({ startedAt, pausedAt = null, pausedMs = 0, onStart, onPause, onResume }) => {
  const isActive = !!startedAt;
  const isPaused = !!pausedAt;
  const elapsed = () =>
    startedAt ? Math.max(0, Math.floor(((pausedAt ?? Date.now()) - startedAt - pausedMs) / 1000)) : 0;
  const [seconds, setSeconds] = useState(elapsed);
  const intervalRef = useRef(null);

  useEffect(() => {
    setSeconds(elapsed());
    if (isActive && !isPaused) {
      intervalRef.current = setInterval(() => setSeconds(elapsed()), 1000);
    }

    return () => clearInterval(intervalRef.current);
  }, [startedAt, pausedAt, pausedMs]);

  const formatTime = (time) => {
    const mins = Math.floor(time / 60);
    const secs = time % 60;
    return `${mins < 10 ? '0' + mins : mins}:${secs < 10 ? '0' + secs : secs}`;
  };

  if (!isActive) {
    return (
      <TouchableOpacity style={[styles.pill, styles.startPill]} onPress={onStart} activeOpacity={0.8}>
        <Ionicons name="play" size={14} color={START_TEXT} />
        <Text style={styles.startText}>Start</Text>
      </TouchableOpacity>
    );
  }

  // Running → pause icon (tap to pause). Paused → play icon (tap to resume).
  return (
    <TouchableOpacity
      style={styles.pill}
      onPress={isPaused ? onResume : onPause}
      activeOpacity={0.8}
      hitSlop={6}
    >
      <Ionicons name={isPaused ? 'play' : 'pause'} size={14} color={ACCENT} />
      <Text style={[styles.timeText, isPaused && styles.timeTextPaused]}>{formatTime(seconds)}</Text>
    </TouchableOpacity>
  );
};

export default Timer;

const ACCENT = '#228B22';
const WHITE = '#FFFFFF';
const LIME = '#C6F135';       // Start button — same lime as Workout Mode's borders
const START_TEXT = '#000000'; // dark text so it reads on lime

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    backgroundColor: 'rgba(44,44,47,0.55)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  startPill: {
    backgroundColor: LIME,
    borderColor: LIME,
  },
  startText: {
    color: START_TEXT,
    fontSize: 14,
    fontWeight: '800',
  },
  timeTextPaused: {
    opacity: 0.5,
  },
  timeText: {
    color: WHITE,
    fontSize: 16,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
});
