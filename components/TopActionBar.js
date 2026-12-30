import React, { useEffect, useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Image, Animated, Easing, Dimensions } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import GlassButton from './GlassButton';

const FB_LOGO = require('../lib/assets/FBLogo.png');

// FBLogo.png is mostly transparent padding (the target fills ~14% of it), so the
// full image is drawn large and allowed to overflow a small layout slot.
// Change LOGO_SIZE to resize the visible target (~14% of this value).
const LOGO_SIZE = 230;
const LOGO_SLOT = 64;
const LOGO_SIZE_COMPACT = 200; // used when `actions` are shown

// `actions` (optional): extra round icon buttons left of settings — [{ key, icon, onPress, label, spinning }].
// `spinning: true` rotates the icon and turns it red (e.g. sync in progress).
// `afterSettings: true` puts the button to the right of settings instead of the left.
// `showLabel: true` writes the label under the icon.
// With extras, all the round buttons shrink a little so they fit beside the logo.
const TopActionBar = ({ navigation: navigationProp, name, left, actions = [] }) => {
  const fallbackNavigation = useNavigation();
  const navigation = navigationProp || fallbackNavigation;
  const initial = name ? name.trim().charAt(0).toUpperCase() : '';

  return (
    <View>
      <View style={styles.header}>
        {/* Left — optional slot (e.g. level ring) */}
        <View style={styles.side}>{left}</View>

        {/* Center — Logo */}
        <View style={styles.logoSlot} pointerEvents="none">
          <Image source={FB_LOGO} style={[styles.logo, actions.length > 0 && styles.logoCompact]} resizeMode="contain" />
        </View>

        {/* Right — Actions */}
        <View style={[styles.side, styles.sideRight]}>

          {actions.filter((a) => !a.afterSettings).map((a) => (
            <View key={a.key}>
              <GlassButton
                gradient={ICON_BUTTON_FILL}
                style={[styles.iconButton, styles.iconButtonSmall]}
                onPress={a.onPress}
                accessibilityLabel={a.label}
              >
                <SpinIcon name={a.icon} size={16} color={a.spinning ? LIME : WHITE} spinning={a.spinning} />
              </GlassButton>
              {a.showLabel && (
                <Text style={styles.iconLabel} onPress={a.onPress} numberOfLines={2} maxFontSizeMultiplier={1} accessible={false}>{a.label}</Text>
              )}
            </View>
          ))}

          <GlassButton
            gradient={ICON_BUTTON_FILL}
            style={[styles.iconButton, actions.length > 0 && styles.iconButtonSmall]}
            onPress={() => navigation.navigate('SettingsScreen')}
            accessibilityLabel="Settings"
          >
            <Ionicons name="settings-outline" size={actions.length > 0 ? 16 : 22} color={WHITE} />
          </GlassButton>

          {/* Actions with afterSettings: true — right of settings */}
          {actions.filter((a) => a.afterSettings).map((a) => (
            <View key={a.key}>
              <GlassButton
                gradient={ICON_BUTTON_FILL}
                style={[styles.iconButton, styles.iconButtonSmall]}
                onPress={a.onPress}
                accessibilityLabel={a.label}
              >
                <SpinIcon name={a.icon} size={16} color={a.spinning ? LIME : WHITE} spinning={a.spinning} />
              </GlassButton>
              {a.showLabel && (
                <Text style={styles.iconLabel} onPress={a.onPress} numberOfLines={2} maxFontSizeMultiplier={1} accessible={false}>{a.label}</Text>
              )}
            </View>
          ))}
        </View>
      </View>

  
    </View>
  );
};
export default TopActionBar;

// Icon that rotates continuously while `spinning`
const SpinIcon = ({ spinning, ...iconProps }) => {
  const spin = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!spinning) return undefined;
    spin.setValue(0);
    const loop = Animated.loop(
      Animated.timing(spin, { toValue: 1, duration: 800, easing: Easing.linear, useNativeDriver: true })
    );
    loop.start();
    return () => loop.stop();
  }, [spinning, spin]);

  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  return (
    <Animated.View style={spinning ? { transform: [{ rotate }] } : null}>
      <Ionicons {...iconProps} />
    </Animated.View>
  );
};

const ICON_BUTTON_FILL = ['#1E1730', '#1E1730']; // dark purple (was the blue-purple glass gradient)
const INK = '#111111';
const WHITE = '#FFFFFF';
const LIME = '#F0323C'; // accent — icon colour while spinning
const MUTED = '#8C8C8C';
const BLUE = '#2563EB';
const BLUE_SOFT = '#E7F0FF';
const BLUE_BORDER = '#BFD5FF';

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
  },
  // Both sides flex equally so the logo stays dead centre
  side: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  sideRight: {
    justifyContent: 'flex-end',
    gap: Dimensions.get('window').width < 390 ? 5 : 8, // small iPhones: 5, or Coach touches the logo
  },
  logoSlot: {
    width: LOGO_SLOT,
    height: LOGO_SLOT,
    overflow: 'visible',
  },
  logo: {
    position: 'absolute',
    width: LOGO_SIZE,
    height: LOGO_SIZE,
    // centre the target itself (it sits slightly right of and above the PNG's centre)
    left: (LOGO_SLOT - LOGO_SIZE) / 2 - LOGO_SIZE * 0.02,
    top: (LOGO_SLOT - LOGO_SIZE) / 2 + LOGO_SIZE * 0.028,
  },
  // Slightly smaller logo when extra header buttons are shown, so they don't overlap the wordmark
  logoCompact: {
    width: LOGO_SIZE_COMPACT,
    height: LOGO_SIZE_COMPACT,
    left: (LOGO_SLOT - LOGO_SIZE_COMPACT) / 2 - LOGO_SIZE_COMPACT * 0.02,
    top: (LOGO_SLOT - LOGO_SIZE_COMPACT) / 2 + LOGO_SIZE_COMPACT * 0.028,
  },
  avatar: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: BLUE,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: {
    color: WHITE,
    fontSize: 22,
    fontWeight: '800',
  },
  greeting: {
    marginTop: 14,
    marginLeft: 2,
  },
  welcome: {
    color: WHITE,
    fontSize: 14,
    fontWeight: '500',
  },
  name: {
    color: INK,
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  // Under the icon without moving it, so the round buttons stay in line
  iconLabel: {
    position: 'absolute',
    top: 36,
    left: -6,
    right: -6,
    color: WHITE,
    fontSize: 10,
    lineHeight: 11,
    fontWeight: '600',
    textAlign: 'center',
  },
  iconButtonSmall: {
    width: 34,
    height: 34,
    borderRadius: 17,
  },
  iconButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#3D3350',
    justifyContent: 'center',
    alignItems: 'center',
  },
});
