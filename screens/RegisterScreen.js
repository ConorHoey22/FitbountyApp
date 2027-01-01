import React, { useEffect, useState, useRef } from 'react';
import { APP_BG_GRADIENT } from '../components/ScreenBackground';
import {
  View,
  Text,
  Alert,
  StyleSheet,
  TouchableOpacity,
  Animated,
  KeyboardAvoidingView,
  Platform,
  StatusBar,
  ScrollView,
  Image,
  Dimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import AuthBackground from '../components/AuthBackground';
import DoneInput from '../components/NumpadDone';
import GlassCard from '../components/GlassCard';
import GlassButton from '../components/GlassButton';
import { font } from '../utils/fonts';
import { color, border, space } from '../components/homeDesign';
import { supabase } from '../lib/supabase';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

export default function RegisterScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [focusedField, setFocusedField] = useState(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [passwordError, setPasswordError] = useState('');

  // Entrance animations
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(40)).current;
  const scaleBtn = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 700,
        useNativeDriver: true,
      }),
      Animated.spring(slideAnim, {
        toValue: 0,
        tension: 60,
        friction: 10,
        useNativeDriver: true,
      }),
    ]).start();
  }, []);

  const handlePressIn = () => {
    Animated.spring(scaleBtn, {
      toValue: 0.96,
      useNativeDriver: true,
      speed: 30,
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(scaleBtn, {
      toValue: 1,
      useNativeDriver: true,
      speed: 30,
    }).start();
  };

  const validatePassword = (pw) => {
    if (pw.length < 8) return 'Password must be at least 8 characters';
    if (!/\d/.test(pw)) return 'Password must include a number';
    if (!/[!@#$%^&*(),.?":{}|<>]/.test(pw)) return 'Password must include a special character (e.g. !)';
    return '';
  };

  const handleRegister = async () => {
    const pwError = validatePassword(password);
    if (pwError) {
      setPasswordError(pwError);
      return;
    }
    setPasswordError('');

    if (password !== confirmPassword) {
      Alert.alert('Password Error', 'Passwords do not match.');
      return;
    }
    try {
      setLoading(true);
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { shouldCreateSession: false },
      });

      if (error) throw error;

      if (data?.user) {
        const { error: profileError } = await supabase
          .from('userProfiles')
          .insert([
            {
              id: data.user.id,
              first_name: '',
              goal: '',
              unitMeasurement: '',
              startingWeight: null,
              currentWeight: null,
              workoutSessionsGoal: null,
              stepGoal: null,
              cardioGoal: null,
              created_at: new Date().toISOString(),
              totalXP: 0,
              userLevel: 0,
              calories: null,
              protein: null,
              carbohydrates: null,
              fats: null,
              UserHasEnteredTheirProfileDataTrigger: false,
              UserHasWeeklyPlanSetup: false,
              UserHasMacros: false,
              isCardioRewarded : false, 
              isWorkoutsRewarded : false, 
              isDailyStepsRewarded : false,
              workoutXPAmount : 0,
              cardioXPAmount: 0,
              stepsXPAmount: 0,
              nutritionXPAmount: 0,
              isCardioRewarded: 0,
            },
          ]);

        if (profileError) {
          console.error('Profile insert error:', profileError.message);
        }
      }
    } catch (err) {
      const msg = err.message?.toLowerCase().includes('password')
        ? 'Password must include a number and a special character.'
        : err.message;
      Alert.alert('Error', msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <StatusBar barStyle="light-content" />

      {/* Background */}
      <AuthBackground colors={BG_GRADIENT} />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <Animated.View
          style={[
            styles.container,
            { opacity: fadeAnim, transform: [{ translateY: slideAnim }] },
          ]}
        >
          {/* Header */}
          <View style={styles.header}>
            <Image
              source={require('../lib/assets/FBLogoFull.png')}
              style={styles.image}
            />
          </View>

          <View style={styles.titleWrapper}>
            <View style={styles.badge}>
              <Text style={styles.badgeText}>NEW ACCOUNT</Text>
            </View>
            {/* <Text style={styles.title}>Create{'\n'}Account</Text> */}
            <Text style={styles.title}>
              Start your fitness journey today
            </Text>
          </View>

          {/* Form Card */}
          <GlassCard style={styles.card}>
            <View style={styles.fieldWrapper}>
              <Text style={styles.label}>EMAIL</Text>
              <View
                style={[
                  styles.inputContainer,
                  focusedField === 'email' && styles.inputFocused,
                ]}
              >
                <Ionicons
                  name="mail-outline"
                  size={18}
                  color={WHITE}
                  style={styles.inputIcon}
                />
                <DoneInput
                  placeholder="Enter your email"
                  placeholderTextColor={PLACEHOLDER}
                  value={email}
                  onChangeText={setEmail}
                  style={[styles.input, { flex: 1 }]}
                  onFocus={() => setFocusedField('email')}
                  onBlur={() => setFocusedField(null)}
                  autoCapitalize="none"
                  keyboardType="email-address"
                />
              </View>
            </View>

            <View style={styles.fieldWrapper}>
              <Text style={styles.label}>PASSWORD</Text>
              <View
                style={[
                  styles.inputContainer,
                  focusedField === 'password' && styles.inputFocused,
                  passwordError && styles.inputError,
                ]}
              >
                <Ionicons
                  name="lock-closed-outline"
                  size={18}
                  color={WHITE}
                  style={styles.inputIcon}
                />
                <DoneInput
                  placeholder="Enter your password"
                  placeholderTextColor={PLACEHOLDER}
                  value={password}
                  onChangeText={(t) => { setPassword(t); setPasswordError(''); }}
                  style={[styles.input, { flex: 1 }]}
                  onFocus={() => setFocusedField('password')}
                  onBlur={() => setFocusedField(null)}
                  secureTextEntry={!showPassword}
                />
                <TouchableOpacity
                  onPress={() => setShowPassword(!showPassword)}
                  style={styles.eyeIcon}
                >
                  <Ionicons
                    name={showPassword ? 'eye-outline' : 'eye-off-outline'}
                    size={18}
                    color={MUTED}
                  />
                </TouchableOpacity>
              </View>
              {passwordError ? (
                <Text style={styles.errorText}>{passwordError}</Text>
              ) : null}
            </View>

            <View style={styles.fieldWrapper}>
              <Text style={styles.label}>CONFIRM PASSWORD</Text>
              <View
                style={[
                  styles.inputContainer,
                  focusedField === 'confirm' && styles.inputFocused,
                  confirmPassword.length > 0 && password !== confirmPassword
                    ? styles.inputError
                    : null,
                ]}
              >
                <Ionicons
                  name="lock-closed-outline"
                  size={18}
                  color={WHITE}
                  style={styles.inputIcon}
                />
                <DoneInput
                  placeholder="Confirm your password"
                  placeholderTextColor={PLACEHOLDER}
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  style={[styles.input, { flex: 1 }]}
                  onFocus={() => setFocusedField('confirm')}
                  onBlur={() => setFocusedField(null)}
                  secureTextEntry={!showConfirmPassword}
                />
                <TouchableOpacity
                  onPress={() => setShowConfirmPassword(!showConfirmPassword)}
                  style={styles.eyeIcon}
                >
                  <Ionicons
                    name={showConfirmPassword ? 'eye-outline' : 'eye-off-outline'}
                    size={18}
                    color={MUTED}
                  />
                </TouchableOpacity>
              </View>
              {confirmPassword.length > 0 && password !== confirmPassword && (
                <Text style={styles.errorText}>Passwords do not match</Text>
              )}
            </View>

            <Animated.View style={{ transform: [{ scale: scaleBtn }], marginTop: 8 }}>
              <TouchableOpacity
                style={[styles.button, loading && styles.buttonLoading]}
                onPress={handleRegister}
                onPressIn={handlePressIn}
                onPressOut={handlePressOut}
                disabled={loading}
                activeOpacity={1}
              >
                {loading ? (
                  <Text style={styles.buttonText}>CREATING ACCOUNT…</Text>
                ) : (
                  <Text style={styles.buttonText}>GET STARTED →</Text>
                )}
              </TouchableOpacity>
            </Animated.View>

            {/* Footer */}
            <View style={styles.footer}>
              <Text style={styles.footerText}>Already have an account? </Text>
              <TouchableOpacity onPress={() => navigation.navigate('Login')}>
                <Text style={styles.footerLink}>Sign In</Text>
              </TouchableOpacity>
            </View>
          </GlassCard>
        </Animated.View>
      </ScrollView>

      {/* Back to Login — after the ScrollView so it stays on top and gets the taps */}
      <GlassButton
        style={[styles.backButton, { top: insets.top + space(1) }]}
        onPress={() => navigation.goBack()}
        disabled={loading}
        accessibilityRole="button"
        accessibilityLabel="Back"
      >
        <Ionicons name="chevron-back" size={22} color={WHITE} />
      </GlassButton>
    </KeyboardAvoidingView>
  );
}

// ─── Palette — black + glass card + soft lime (matches Home) ─────
const BG_GRADIENT = APP_BG_GRADIENT; // shared — components/ScreenBackground.js
const TEXT = '#FFFFFF';                      // headings / labels / input text
const WHITE = '#FFFFFF';
const MUTED = '#FFFFFF';                     // secondary text / icons
const PLACEHOLDER = color.placeholder;
const INPUT_BG = color.surfaceRaised;   // translucent input fill
const INPUT_BORDER = color.line;
const INPUT_FOCUS_BG = color.pressed;
const DIVIDER = color.line;
const ACCENT = color.accent;                    // red — focus, links
const ON_ACCENT = color.onButton;                 // text on the white button
const BORDER_ERROR = color.danger;

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: color.bg,
  },
  backButton: {
    position: 'absolute',
    left: 20,
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },


  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingVertical: 24,
  },
  container: {
    paddingHorizontal: 28,
  },

  // Header
  header: {
    alignItems: 'center',
    marginBottom: -SCREEN_WIDTH * 0.30,
    marginTop: -120,
  },
  image: {
    width: SCREEN_WIDTH * 1.2,
    height: SCREEN_WIDTH * 1,
    resizeMode: 'contain',
    alignSelf: 'center',
  },
  titleWrapper: {
    marginBottom: 24,
  },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: WHITE + '26',
    borderWidth: 1,
    borderColor: WHITE + '66',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    marginBottom: 16,
  },
  badgeText: {
    color: WHITE,
    fontSize: 10,
    ...font('700'),
    letterSpacing: 2,
  },
  title: {
    fontSize: 20,
    ...font('700'),
    color: WHITE,
    // lineHeight: 50,

    marginBottom: 10,
  },
  subtitle: {
    fontSize: 15,
    ...font('400'),
    color: WHITE,
    letterSpacing: 0.2,
  },

  // Card
  // Glass look + edge come from GlassCard
  card: {
    padding: 24,
  },
  fieldWrapper: {
    marginBottom: 18,
  },
  label: {
    color: TEXT,
    fontSize: 10,
    ...font('700'),
    letterSpacing: 1.5,
    marginBottom: 8,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: INPUT_BG,
    borderWidth: border.width,
    borderColor: INPUT_BORDER,
    borderRadius: 12,
    paddingHorizontal: 14,
  },
  inputFocused: {
    borderColor: WHITE,
    backgroundColor: INPUT_FOCUS_BG,
  },
  inputError: {
    borderColor: BORDER_ERROR,
  },
  inputIcon: {
    color: MUTED,
    marginRight: 10,
  },
  input: {
    paddingVertical: 15,
    fontSize: 15,
    ...font('400'),
    color: TEXT,
    letterSpacing: 0.3,
  },
  eyeIcon: {
    paddingLeft: 10,
  },
  errorText: {
    color: WHITE,
    fontSize: 11,
    ...font('400'),
    marginTop: 6,
    letterSpacing: 0.3,
  },

  // Button
  button: {
    backgroundColor: color.button,
    paddingVertical: 18,
    borderRadius: 999,
    alignItems: 'center',
    marginTop: 8,
  },
  buttonLoading: {
    opacity: 0.7,
  },
  buttonText: {
    color: ON_ACCENT,
    fontSize: 14,
    ...font('800'),
    letterSpacing: 2,
  },

  // Footer
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 20,
  },
  footerText: {
    color: MUTED,
    fontSize: 14,
    ...font('400'),
  },
  footerLink: {
    color: ACCENT,
    fontSize: 14,
    ...font('700'),
  },
});