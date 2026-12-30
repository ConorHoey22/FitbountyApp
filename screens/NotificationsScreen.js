import React, { useState } from 'react';
import { View, Text, StyleSheet, StatusBar, ScrollView, Switch } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';

import { APP_BG_GRADIENT } from '../components/ScreenBackground';
import AuthBackground from '../components/AuthBackground';
import GlassCard from '../components/GlassCard';
import GlassButton from '../components/GlassButton';
import ScreenLogo from '../components/ScreenLogo';
import { font } from '../utils/fonts';
import { color, border } from '../components/homeDesign';

// Settings > Notifications.
// Design only for now: the switches move, but nothing is saved, scheduled or turned off yet.
const SWITCHES = [
  { key: 'accept', icon: 'notifications', label: 'Accept notifications' },
  { key: 'rest', icon: 'timer', label: 'Rest timer' },
  { key: 'today', icon: 'today', label: "Today's Plan reminder" },
  { key: 'food', icon: 'restaurant', label: 'Log your food' },
  { key: 'week', icon: 'calendar', label: 'Plan your week' },
  { key: 'weight', icon: 'scale', label: 'Weigh-in reminder' },
];

export default function NotificationsScreen() {
  const navigation = useNavigation();
  // The rest timer is the one notification the app already sends, so it starts on
  const [on, setOn] = useState({ accept: true, rest: true });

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

        {SWITCHES.map(({ key, icon, label }) => (
          <GlassCard key={key} style={styles.card}>
            <View style={styles.row}>
              <View style={styles.iconCircle}>
                <Ionicons name={icon} size={18} color={color.text} />
              </View>
              <Text style={styles.rowLabel}>{label}</Text>
              <Switch
                style={styles.switch}
                value={!!on[key]}
                onValueChange={(value) => setOn((prev) => ({ ...prev, [key]: value }))}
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
  switch: { alignSelf: 'center' },
  rowLabel: { flex: 1, color: color.text, fontSize: 16, ...font('600') },
});
