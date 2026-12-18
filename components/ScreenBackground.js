import React from 'react';
import { StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

// App-wide page background — dark purple (top) → near-black → black.
// Change it here to update every screen.
export const APP_BG_GRADIENT = ['#25336B', '#1F2B5C', '#16204A', '#000000']; // midnight blue, reaching further down before black. Tried: solid ['#25336B', '#25336B'], midnight gradient ['#25336B', '#111833', '#000000'], plum ['#2B0A3D', '#120419', '#000000'], purple ['#1E0B3D', '#0A0414', '#000000']

// Drop in as the first child of a screen's root View (absolute fill, behind content).
export default function ScreenBackground() {
  return <LinearGradient colors={APP_BG_GRADIENT} style={StyleSheet.absoluteFill} pointerEvents="none" />;
}
