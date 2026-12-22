import React, { useEffect, useState, useCallback } from 'react';
import {
  Modal,
  View,
  Text,
  ScrollView,
  Pressable,
  ActivityIndicator,
  Share,
  StyleSheet,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getHealthDebugPayload } from '../utils/appleHealth';
import { getActivityDay } from '../utils/activityHistory';
import { syncAllFromHealth } from '../utils/healthSync';
import { color, space, radius, border, type } from './homeDesign';

// TEMP — Health debug. Shows the raw Apple Health responses and what FitBounty has
// stored for today, so the MyFitnessPal / Apple Watch sync can be checked on the phone.
// Remove this file, its row in SettingsScreen.js and getHealthDebugPayload in
// utils/appleHealth.js when no longer needed.

const readJSON = async (key) => {
  const value = await AsyncStorage.getItem(key);
  try {
    return value ? JSON.parse(value) : null;
  } catch {
    return value;
  }
};

export default function HealthDebugModal({ visible, onClose }) {
  const [data, setData] = useState(null);
  const [status, setStatus] = useState('idle'); // 'loading' | 'syncing' | 'idle' | 'error'
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setStatus('loading');
    setError(null);
    try {
      const health = await getHealthDebugPayload();
      let todayRow = null;
      try {
        todayRow = await getActivityDay();
      } catch (err) {
        todayRow = { error: err.message };
      }
      setData({
        appleHealth: health,
        fitbounty: {
          todayMacros: await readJSON('todayMacros'),
          todayMacrosDate: await AsyncStorage.getItem('todayMacrosDate'),
          healthAlreadyAddedToday: await readJSON('todayHealthMacrosAdded'),
          todayActivityRow: todayRow,
        },
      });
      setStatus('idle');
    } catch (err) {
      setError(err.message);
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    if (visible) load();
  }, [visible, load]);

  const syncNow = async () => {
    setStatus('syncing');
    try {
      await syncAllFromHealth();
    } catch (err) {
      setError(err.message);
    }
    await load();
  };

  const json = data ? JSON.stringify(data, null, 2) : '';
  const busy = status === 'loading' || status === 'syncing';

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} presentationStyle="pageSheet">
      <View style={styles.container}>
        <View style={styles.header}>
          <View>
            <Text style={styles.badge}>TEMP</Text>
            <Text style={type.title}>Health debug</Text>
          </View>
          <Pressable onPress={onClose} hitSlop={10} style={styles.close} accessibilityLabel="Close">
            <Ionicons name="close" size={20} color={color.text} />
          </Pressable>
        </View>

        <View style={styles.actions}>
          <DebugButton icon="refresh" label="Reload" onPress={load} disabled={busy} />
          <DebugButton icon="sync" label="Sync now" onPress={syncNow} disabled={busy} />
          <DebugButton
            icon="share-outline"
            label="Copy / Share"
            onPress={() => Share.share({ message: json })}
            disabled={busy || !json}
          />
        </View>

        {busy && (
          <View style={styles.statusRow}>
            <ActivityIndicator color={color.accent} />
            <Text style={type.body}>{status === 'syncing' ? 'Syncing…' : 'Reading Apple Health…'}</Text>
          </View>
        )}
        {error && <Text style={styles.error}>{error}</Text>}

        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
          <Text selectable style={styles.code}>{json || (busy ? '' : 'Nothing loaded yet')}</Text>
        </ScrollView>
      </View>
    </Modal>
  );
}

const DebugButton = ({ icon, label, onPress, disabled }) => (
  <Pressable
    onPress={onPress}
    disabled={disabled}
    style={({ pressed }) => [styles.button, pressed && styles.buttonPressed, disabled && styles.buttonDisabled]}
    accessibilityRole="button"
    accessibilityLabel={label}
  >
    <Ionicons name={icon} size={16} color={color.text} />
    <Text style={styles.buttonText}>{label}</Text>
  </Pressable>
);

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: color.bg, padding: space(5), paddingTop: space(6) },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: space(4) },
  badge: { color: color.accent, fontSize: 11, fontWeight: '800', letterSpacing: 1.5, marginBottom: space(1) },
  close: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: border.width,
    borderColor: color.lineStrong,
  },
  actions: { flexDirection: 'row', gap: space(2), marginBottom: space(3) },
  button: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space(1),
    paddingVertical: space(3),
    borderRadius: radius.pill,
    borderWidth: border.width,
    borderColor: color.lineStrong,
  },
  buttonPressed: { backgroundColor: color.pressed },
  buttonDisabled: { opacity: 0.4 },
  buttonText: { color: color.text, fontSize: 13, fontWeight: '700' },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: space(2), marginBottom: space(3) },
  error: { color: color.danger, marginBottom: space(3) },
  scroll: {
    flex: 1,
    borderRadius: radius.md,
    borderWidth: border.width,
    borderColor: color.line,
    backgroundColor: color.surface,
  },
  scrollContent: { padding: space(3) },
  code: {
    color: color.text,
    fontSize: 12,
    lineHeight: 17,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
});
