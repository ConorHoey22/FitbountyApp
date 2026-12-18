import React from 'react';
import { View, Image, StyleSheet } from 'react-native';

const FB_LOGO = require('../lib/assets/FBLogo.png');

// FitBounty logo for the top of a screen — same artwork and size as Home's header.
//
// FBLogo.png is mostly transparent padding (the wordmark fills ~14% of it), so —
// like TopActionBar — the full image is drawn large and allowed to overflow a
// short layout slot. Change LOGO_SIZE to resize the visible wordmark.
const LOGO_SIZE = 200; // same as Home's header logo (TopActionBar LOGO_SIZE_COMPACT)
const SLOT_HEIGHT = 48;

export default function ScreenLogo({ style }) {
  return (
    <View style={[styles.slot, style]} pointerEvents="none" accessibilityRole="image" accessibilityLabel="FitBounty">
      <Image source={FB_LOGO} style={styles.logo} resizeMode="contain" />
    </View>
  );
}

const styles = StyleSheet.create({
  slot: {
    height: SLOT_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
    marginBottom: 16,
  },
  logo: {
    position: 'absolute',
    width: LOGO_SIZE,
    height: LOGO_SIZE,
    // centre the wordmark itself (it sits slightly right of and above the PNG's centre)
    left: '50%',
    marginLeft: -LOGO_SIZE / 2 - LOGO_SIZE * 0.02,
    top: (SLOT_HEIGHT - LOGO_SIZE) / 2 + LOGO_SIZE * 0.028,
  },
});
