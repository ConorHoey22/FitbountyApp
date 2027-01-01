import React, { useCallback, useRef, useState } from 'react';
import { View, Text, StyleSheet, StatusBar, ScrollView, Switch, Alert, AppState, Linking } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';

import { APP_BG_GRADIENT } from '../components/ScreenBackground';
import AuthBackground from '../components/AuthBackground';
import GlassCard from '../components/GlassCard';
import GlassButton from '../components/GlassButton';
import ScreenLogo from '../components/ScreenLogo';
import { font } from '../utils/fonts';
import { changesFor, getPhonePermission, loadSwitches } from '../utils/notificationSettings';
import { changeSwitch } from '../utils/reminders';
import { color, border } from '../components/homeDesign';

// Settings > Notifications. Saved for each account (utils/notificationSettings.js).
const SWITCHES = [
  { key: 'all', icon: 'notifications', label: 'All notifications' },
  { key: 'rest', icon: 'timer', label: 'Rest timer' },
  { key: 'today', icon: 'today', label: "Today's Plan reminder" },
  { key: 'food', icon: 'restaurant', label: 'Log your food' },
];

const MessageCard = ({ text, button, onPress }) => (
  <GlassCard style={styles.card}>
    <View style={styles.message}>
      <Text style={styles.messageText}>{text}</Text>
      <GlassButton style={styles.messageButton} onPress={onPress} accessibilityLabel={button}>
        <Text style={styles.messageButtonText}>{button}</Text>
      </GlassButton>
    </View>
  </GlassCard>
);

export default function NotificationsScreen() {
  const navigation = useNavigation();
  const [switches, setSwitches] = useState(null); // as saved. null until loaded
  const [failed, setFailed] = useState(false); // couldn't load them
  const [permission, setPermission] = useState(null); // the phone's: 'granted', 'denied' or 'undetermined'
  const [changing, setChanging] = useState({}); // what was just tapped, such as { food: true }, until that's done
  const taps = useRef(0);
  const running = useRef(0); // changes not done yet: one can wait for the phone's question

  const load = useCallback(async () => {
    const tap = taps.current;
    try {
      const [saved, phone] = await Promise.all([loadSwitches(), getPhonePermission()]);
      if (tap !== taps.current) return; // tapped again meanwhile — that tap loads it
      setSwitches(saved);
      setPermission(phone);
      setFailed(false);
    } catch (err) {
      console.error('Notification switches load error:', err.message);
      if (tap === taps.current) setFailed(true);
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
    taps.current += 1;
    running.current += 1;
    setChanging((prev) => ({ ...prev, ...changesFor(key, value) }));
    try {
      const worked = await changeSwitch(key, value);
      if (value && worked === false) Alert.alert("Couldn't set your notifications", 'Please try again.');
    } catch (err) {
      console.error('Notification switch save error:', err.message);
      Alert.alert("Couldn't save", 'Please try again.');
    }
    running.current -= 1;
    if (running.current) return; // the last one to finish loads them
    const tap = taps.current;
    await load();
    if (tap === taps.current) setChanging({}); // now show what's really saved
  };

  // Only show a switch as on if its notifications can arrive. The rest timer may still be waiting
  // for the phone's permission: that's asked at the first rest (utils/restNotifications.js).
  // "All notifications" is only on when every other switch is.
  const blocked = permission === 'denied';
  const isShownOn = (key) => {
    if (blocked) return false;
    if (key === 'all') return SWITCHES.every((other) => other.key === 'all' || isShownOn(other.key));
    if (key in changing) return changing[key]; // also while the phone asks
    return switches[key] && (key === 'rest' || permission === 'granted');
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

        {failed && <MessageCard text="Couldn't load your notification settings." button="Try again" onPress={load} />}

        {blocked && !failed && (
          <MessageCard
            text="Notifications are off for FitBounty in your phone's settings."
            button="Open settings"
            onPress={() => Linking.openSettings()}
          />
        )}

        {switches && !failed && SWITCHES.map(({ key, icon, label }) => (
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
                disabled={blocked}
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
  message: { gap: 12, paddingVertical: 14, paddingHorizontal: 16 },
  messageText: { color: color.text, fontSize: 16, ...font('600') },
  messageButton: { height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center' },
  messageButtonText: { color: color.text, fontSize: 16, ...font('700') },
  switch: { alignSelf: 'center' },
  rowLabel: { flex: 1, color: color.text, fontSize: 16, ...font('600') },
});
