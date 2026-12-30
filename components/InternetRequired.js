import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { color, radius, space, type } from './homeDesign';

// Red box for screens that can't be used without a connection
export default function InternetRequired({ children }) {
  return (
    <View style={styles.box} accessibilityRole="alert">
      <Ionicons name="cloud-offline-outline" size={22} color={color.text} />
      <Text style={[type.body, styles.text]}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'center', gap: space(3), padding: space(3), borderRadius: radius.lg, borderWidth: 1, borderColor: '#FF3B30', backgroundColor: 'rgba(255,59,48,0.25)' },
  text: { flex: 1 },
});
