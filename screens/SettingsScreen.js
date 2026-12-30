import React, { useState, useEffect } from 'react';
import { APP_BG_GRADIENT } from '../components/ScreenBackground';
import { View, Text, StyleSheet, ActivityIndicator, Alert, TouchableOpacity, StatusBar, ScrollView, Platform } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../lib/supabase';

import AuthBackground from '../components/AuthBackground';
import GlassCard from '../components/GlassCard';
import GlassButton from '../components/GlassButton';
import { font } from '../utils/fonts';
import { color, border } from '../components/homeDesign';
import ScreenLogo from '../components/ScreenLogo';
import {
  isAppleHealthSupported,
  isAppleHealthConnected,
  connectAppleHealth,
  disconnectAppleHealth,
} from '../utils/appleHealth';
import { startHealthBackgroundSync, stopHealthBackgroundSync } from '../utils/healthSync';
import HealthDebugModal from '../components/HealthDebugModal'; // TEMP

export default function SettingsScreen() {
  const navigation = useNavigation();
  const [loading, setLoading] = useState(false);

  // Apple Health — 'off' | 'on' | 'busy'
  const [healthState, setHealthState] = useState('off');
  const [healthDebugVisible, setHealthDebugVisible] = useState(false); // TEMP
  useEffect(() => {
    isAppleHealthConnected().then((on) => setHealthState(on ? 'on' : 'off'));
  }, []);

  const handleAppleHealth = async () => {
    if (!isAppleHealthSupported()) {
      Alert.alert('Apple Health', 'Apple Health only works in the installed FitBounty app, not in Expo Go.');
      return;
    }
    if (healthState === 'on') {
      Alert.alert('Apple Health', 'Stop reading your steps, nutrition, sleep and heart data from Apple Health?', [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Disconnect',
          style: 'destructive',
          onPress: async () => {
            stopHealthBackgroundSync();
            await disconnectAppleHealth();
            setHealthState('off');
          },
        },
      ]);
      return;
    }
    try {
      setHealthState('busy');
      await connectAppleHealth();
      startHealthBackgroundSync(); // listen for new Health data from now on
      setHealthState('on');
      Alert.alert('Apple Health connected', "Your steps will fill in on Today's Plan, and food logged in MyFitnessPal (or any app that shares to Health) will fill in your Nutrition Plan.");
    } catch (err) {
      setHealthState('off');
      Alert.alert('Apple Health', err.message);
    }
  };

  const handleLogout = async () => {
    try {
      setLoading(true);
      const { error } = await supabase.auth.signOut();
      if (error) throw error;

      navigation.reset({
        index: 0,
        routes: [{ name: 'Login' }],
      });
    } catch (err) {
      Alert.alert('Logout Error', err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />
      <AuthBackground colors={BG_GRADIENT} />

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* FitBounty logo */}
        <ScreenLogo />

        {/* Header */}
        <View style={styles.header}>
          <GlassButton style={styles.backButton} onPress={() => navigation.goBack()}>
            <Ionicons name="chevron-back" size={22} color={WHITE} />
          </GlassButton>
          <Text style={styles.title}>Settings</Text>
        </View>

        {/* Options */}
        <GlassCard style={styles.card} >
          <TouchableOpacity
            style={styles.row}
            activeOpacity={0.7}
            onPress={() => navigation.navigate('NotificationsScreen')}
          >
            <View style={styles.iconCircle}>
              <Ionicons name="notifications" size={18} color={WHITE} />
            </View>
            <Text style={styles.rowLabel}>Notifications</Text>
            <Ionicons name="chevron-forward" size={18} color={MUTED} />
          </TouchableOpacity>
        </GlassCard>

        {/* Apple Health — steps (iPhone + Apple Watch) and nutrition (e.g. MyFitnessPal), iOS only */}
        {Platform.OS === 'ios' && (
          <GlassCard style={styles.card} >
            <TouchableOpacity
              style={styles.row}
              activeOpacity={0.7}
              onPress={handleAppleHealth}
              disabled={healthState === 'busy'}
            >
              <View style={styles.iconCircle}>
                <Ionicons name="heart" size={18} color={HEALTH_COLOR} />
              </View>
              <Text style={styles.rowLabel}>Apple Health</Text>
              {healthState === 'busy' ? (
                <ActivityIndicator size="small" color={WHITE} />
              ) : (
                <Text style={[styles.rowStatus, healthState === 'on' && { color: color.accent }]}>
                  {healthState === 'on' ? 'Connected' : 'Connect'}
                </Text>
              )}
            </TouchableOpacity>
          </GlassCard>
        )}

        {/* TEMP — Health debug: raw Apple Health data (iOS only) */}
        {Platform.OS === 'ios' && (
          <GlassCard style={styles.card} >
            <TouchableOpacity
              style={styles.row}
              activeOpacity={0.7}
              onPress={() => setHealthDebugVisible(true)}
            >
              <View style={styles.iconCircle}>
                <Ionicons name="code-slash" size={18} color={WHITE} />
              </View>
              <Text style={styles.rowLabel}>Health debug (temp)</Text>
              <Ionicons name="chevron-forward" size={18} color={MUTED} />
            </TouchableOpacity>
          </GlassCard>
        )}
        <HealthDebugModal visible={healthDebugVisible} onClose={() => setHealthDebugVisible(false)} />

        {/* Log out */}
        <GlassCard style={styles.card} >
          <TouchableOpacity
            style={styles.row}
            activeOpacity={0.7}
            onPress={handleLogout}
            disabled={loading}
          >
            <View style={[styles.iconCircle, { borderColor: DANGER }]}>
              <Ionicons name="log-out-outline" size={18} color={DANGER} />
            </View>
            <Text style={[styles.rowLabel, { color: DANGER }]}>Log out</Text>
            {loading && <ActivityIndicator size="small" color={WHITE} />}
          </TouchableOpacity>
        </GlassCard>
      </ScrollView>
    </View>
  );
}

// ─── Palette — matches Home ──────────────────────────────────────────────────
const BG_GRADIENT = APP_BG_GRADIENT; // shared — components/ScreenBackground.js
const TEXT = '#FFFFFF';
const WHITE = '#FFFFFF';
const MUTED = '#FFFFFF';
const NOTIFY_COLOR = '#8B5CF6'; // purple
const DANGER = color.danger;
const HEALTH_COLOR = '#FF2D55'; // Apple Health pink-red

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: color.bg,
  },
  scrollContent: {
    paddingTop: 64,
    paddingHorizontal: 20,
    paddingBottom: 40,
  },

  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 24,
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: {
    color: TEXT,
    fontSize: 28,
    ...font('800'),
    letterSpacing: -0.5,
  },

  // Rows
  card: {
    marginBottom: 14,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  // Neutral circle + 1px border (Home's design) — colour only on the icon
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
  rowStatus: {
    color: TEXT,
    fontSize: 14,
    ...font('700'),
  },
  rowLabel: {
    flex: 1,
    color: TEXT,
    fontSize: 16,
    ...font('600'),
  },
});
