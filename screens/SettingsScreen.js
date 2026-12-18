import React, { useState } from 'react';
import { APP_BG_GRADIENT } from '../components/ScreenBackground';
import { View, Text, StyleSheet, ActivityIndicator, Alert, TouchableOpacity, StatusBar, ScrollView } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../lib/supabase';

import AuthBackground from '../components/AuthBackground';
import GlassCard from '../components/GlassCard';
import GlassButton from '../components/GlassButton';
import { font } from '../utils/fonts';
import { color, border } from '../components/homeDesign';
import ScreenLogo from '../components/ScreenLogo';

export default function SettingsScreen() {
  const navigation = useNavigation();
  const [loading, setLoading] = useState(false);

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
            onPress={() => navigation.navigate('Register')}
          >
            <View style={styles.iconCircle}>
              <Ionicons name="notifications" size={18} color={WHITE} />
            </View>
            <Text style={styles.rowLabel}>Notifications</Text>
            <Ionicons name="chevron-forward" size={18} color={MUTED} />
          </TouchableOpacity>
        </GlassCard>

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
  rowLabel: {
    flex: 1,
    color: TEXT,
    fontSize: 16,
    ...font('600'),
  },
});
