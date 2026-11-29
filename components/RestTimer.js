import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, AppState } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

// Rest timer for Workout Mode (red) — counts down after a set is completed.
//
// Controlled by the parent with `endsAt` (ms timestamp of when the rest finishes).
// The time left is always worked out from the clock, so it stays right when the
// app was in the background, the phone was locked, or the app was closed.
// `onTimerComplete` is called once when the rest is over (including if it ran
// out while the app was away).
export default function RestTimer({ endsAt, onTimerComplete }) {
  const secondsLeftNow = () => (endsAt ? Math.max(0, Math.ceil((endsAt - Date.now()) / 1000)) : 0);
  const [secondsLeft, setSecondsLeft] = useState(secondsLeftNow);

  // Tick every second while a rest is running
  useEffect(() => {
    setSecondsLeft(secondsLeftNow());
    if (!endsAt) return undefined;
    const interval = setInterval(() => setSecondsLeft(secondsLeftNow()), 1000);
    return () => clearInterval(interval);
  }, [endsAt]);

  // Back from the background / unlocked → catch up straight away
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setSecondsLeft(secondsLeftNow());
    });
    return () => sub.remove();
  }, [endsAt]);

  // Finished — handled in an effect (not while rendering) so the parent's
  // state isn't updated during this component's render
  // (checked against the clock, not `secondsLeft` — that still holds the old 0
  // for one render right after a new rest starts)
  useEffect(() => {
    if (endsAt && secondsLeftNow() === 0) onTimerComplete?.();
  }, [endsAt, secondsLeft]);

  const formatTime = (secs) => {
    const m = Math.floor(secs / 60).toString().padStart(2, '0');
    const s = (secs % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  return (
    <View style={styles.row}>
      <Ionicons name="hourglass-outline" size={14} color={RED} />
      <Text style={styles.label}>Rest</Text>
      <Text style={styles.time}>{formatTime(secondsLeft)}</Text>
    </View>
  );
}

const RED = '#EF4444';

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  label: {
    color: RED,
    fontSize: 13,
    fontWeight: '700',
  },
  time: {
    color: RED,
    fontSize: 16,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
});
