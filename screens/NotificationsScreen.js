import React, { useCallback, useRef, useState } from 'react';
import { View, Text, StyleSheet, StatusBar, ScrollView, Switch, AppState, Linking } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';

import { APP_BG_GRADIENT } from '../components/ScreenBackground';
import AuthBackground from '../components/AuthBackground';
import GlassCard from '../components/GlassCard';
import GlassButton from '../components/GlassButton';
import ScreenLogo from '../components/ScreenLogo';
import { font } from '../utils/fonts';
import { getPhonePermission, loadSwitches } from '../utils/notificationSettings';
import { changeSwitch } from '../utils/reminders';
import { color, border } from '../components/homeDesign';

// Settings > Notifications. Saved for each account (utils/notificationSettings.js).
const SWITCHES = [
  { key: 'all', icon: 'notifications', label: 'All notifications' },
  { key: 'rest', icon: 'timer', label: 'Rest timer' },
  { key: 'today', icon: 'today', label: "Today's Plan reminder" },
  { key: 'food', icon: 'restaurant', label: 'Log your food' },
];

export default function NotificationsScreen() {
  const navigation = useNavigation();
  const [switches, setSwitches] = useState(null); // null until loaded
  const [permission, setPermission] = useState(null); // the phone's: 'granted', 'denied' or 'undetermined'
  const [changing, setChanging] = useState(null); // the switch just tapped, until that's done
  const taps = useRef(0);

  const load = useCallback(async () => {
    const tap = taps.current;
    try {
      const [saved, phone] = await Promise.all([loadSwitches(), getPhonePermission()]);
      if (tap !== taps.current) return; // tapped again meanwhile — that tap loads it
      setSwitches(saved);
      setPermission(phone);
    } catch (err) {
      console.error('Notification switches load error:', err.message);
    }
  }, []);

  // Also when coming back from the phone's settings
  useFocusEffect(useCallback(() => {
    load();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') load();
    });
    return () => sub.remove();
  }, [load]));

  const handleChange = async (key, value) => {
    const tap = ++taps.current;
    setChanging(key);
    setSwitches((prev) => ({ ...prev, [key]: value }));
    try {
      await changeSwitch(key, value);
    } catch (err) {
      console.error('Notification switch save error:', err.message);
    }
    await load();
    if (tap === taps.current) setChanging(null);
  };

  // Only show a switch as on if its notifications can arrive. The rest timer may still be waiting
  // for the phone's permission: that's asked at the first rest (utils/restNotifications.js).
  const blocked = permission === 'denied';
  const isShownOn = (key) => {
    if (blocked || !switches.all) return false;
    if (key === 'all' || key === 'rest') return switches[key];
    return switches[key] && (permission === 'granted' || changing === key); // on while the phone asks
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />
      <AuthBackground colors={APP_BG_GRADIENT} />

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <ScreenLogo />

        <View style={styles.header}>
          <GlassButton style={styles.backButton} onPress={() => navigation.goBack()} accessibilityLabel="Back">
            <Ionicons name="chevron-back" size={22} color={color.text} />
          </GlassButton>
          <Text style={styles.title}>Notifications</Text>
        </View>

        {blocked && (
          <GlassCard style={styles.card}>
            <View style={styles.blocked}>
              <Text style={styles.blockedText}>Notifications are off for FitBounty in your phone's settings.</Text>
              <GlassButton style={styles.settingsButton} onPress={() => Linking.openSettings()} accessibilityLabel="Open settings">
                <Text style={styles.settingsButtonText}>Open settings</Text>
              </GlassButton>
            </View>
          </GlassCard>
        )}

        {switches && SWITCHES.map(({ key, icon, label }) => (
          <GlassCard key={key} style={styles.card}>
            <View style={styles.row}>
              <View style={styles.iconCircle}>
                <Ionicons name={icon} size={18} color={color.text} />
              </View>
              <Text style={styles.rowLabel}>{label}</Text>
              <Switch
                style={styles.switch}
                value={isShownOn(key)}
                onValueChange={(value) => handleChange(key, value)}
                disabled={blocked || (key !== 'all' && !switches.all)}
                trackColor={{ false: color.lineStrong, true: color.accent }}
                ios_backgroundColor={color.lineStrong}
                thumbColor="#FFFFFF"
                accessibilityLabel={label}
              />
            </View>
          </GlassCard>
        ))}
      </ScrollView>
    </View>
  );
}

// Same layout as SettingsScreen
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: color.bg },
  scrollContent: { paddingTop: 64, paddingHorizontal: 20, paddingBottom: 40 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 24 },
  backButton: { width: 44, height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center' },
  title: { color: color.text, fontSize: 28, ...font('800'), letterSpacing: -0.5 },
  card: { marginBottom: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: 16 },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.surfaceRaised,
    borderWidth: border.width,
    borderColor: color.line,
  },
  blocked: { gap: 12, paddingVertical: 14, paddingHorizontal: 16 },
  blockedText: { color: color.text, fontSize: 16, ...font('600') },
  settingsButton: { height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center' },
  settingsButtonText: { color: color.text, fontSize: 16, ...font('700') },
  switch: { alignSelf: 'center' },
  rowLabel: { flex: 1, color: color.text, fontSize: 16, ...font('600') },
});
