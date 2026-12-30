import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useOffline } from '../utils/connection';
import { color, space, type } from './homeDesign';

// Shown while there's no Wi-Fi / data; disappears when the connection is back.
// fullScreen: for screens with no tab bar — keeps it clear of the home indicator.
export default function OfflineMessage({ fullScreen = false }) {
  const insets = useSafeAreaInsets();
  if (!useOffline()) return null;
  return (
    <View style={[styles.row, fullScreen && { paddingBottom: Math.max(insets.bottom, space(2)) }]} accessibilityRole="alert">
      <Ionicons name="cloud-offline-outline" size={18} color={color.accent} />
      <Text style={[type.label, styles.text]}>Device requires Internet connection</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space(2), paddingVertical: space(2), paddingHorizontal: space(4), backgroundColor: '#000000' },
  text: { color: color.accent, flexShrink: 1 },
});
