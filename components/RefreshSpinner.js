import React, { useEffect, useRef } from 'react';
import { View, Text, Animated, Easing, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { color, space, type } from './homeDesign';

// Lime spinning "sync" icon shown at the top of a screen while it pulls to refresh
export default function RefreshSpinner({ visible, label = 'Syncing…' }) {
  const spin = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) return undefined;
    spin.setValue(0);
    const loop = Animated.loop(
      Animated.timing(spin, { toValue: 1, duration: 800, easing: Easing.linear, useNativeDriver: true })
    );
    loop.start();
    return () => loop.stop();
  }, [visible, spin]);

  if (!visible) return null;

  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });

  return (
    <View style={styles.row} accessibilityRole="progressbar" accessibilityLabel={label}>
      <Animated.View style={{ transform: [{ rotate }] }}>
        <Ionicons name="sync" size={20} color={color.accent} />
      </Animated.View>
      <Text style={[type.label, styles.label]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space(2),
    paddingVertical: space(2),
  },
  label: { color: color.accent },
});
