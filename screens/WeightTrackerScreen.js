import React, { useCallback, useRef, useState } from 'react';
import ScreenBackground from '../components/ScreenBackground';
import {
  AppState,
  View,
  Text,
  StyleSheet,
  ScrollView,
  Dimensions,
  TouchableOpacity,
  Modal,
  StatusBar,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { LineChart } from 'react-native-chart-kit';
import { M, modalStyles as ms } from '../components/modalTheme';
import { font } from '../utils/fonts';
import { CardFill } from '../components/GlassCard';
import DoneInput from '../components/NumpadDone';
import { color as ui, border as uiBorder } from '../components/homeDesign';
import ScreenLogo from '../components/ScreenLogo';
import { REWARD_TYPES } from '../lib/xpRewardConfig';
import { addWeight, claimWeightXP, loadWeights, loadWeightUnit } from '../utils/weightLog';
import { kgToExactLbs, kgToLbs, kgToStone, lbsToKg, lbsToStoneLabel, stToKg } from '../utils/weightUnits';

const screenWidth = Dimensions.get('window').width;

// ─── Palette (mirrors RewardSystemScreen) ────────────────────────────────────
const ACCENT   = ui.accent;
const BG       = ui.bg;
const CARD = ui.surface;
const SURFACE2 = ui.surfaceRaised;
const BORDER   = ui.line;

export default function WeightTrackerScreen() {
  const navigation = useNavigation();
  const [chosenUnit, setChosenUnit] = useState(null); // from setup; null until it's loaded
  const [switchedUnit, setSwitchedUnit] = useState(null); // picked with the switch, until the screen is left
  const unit = switchedUnit ?? chosenUnit;
  const [weights, setWeights] = useState([]);
  const [modalVisible, setModalVisible] = useState(false);
  const [inputWeight, setInputWeight] = useState('');
  const [inputUnit, setInputUnit] = useState('kg'); // the log box's own unit, set each time it opens
  const [stoneInput, setStoneInput] = useState('');
  const [lbsInput, setLbsInput] = useState('');
  const [XPEarned, setXPEarned] = useState(null);

  const [xpToday, setXpToday] = useState(false); // today's XP already earned
  const saving = useRef(false);

  const refresh = useCallback(async () => {
    try {
      // Before the weights, so they don't show in the wrong unit. Couldn't load → keeps the one it had
      const loaded = await loadWeightUnit().catch(() => null);
      setChosenUnit((prev) => loaded ?? prev ?? 'kg');
      const xp = await claimWeightXP();
      const saved = await loadWeights();
      setWeights(saved.weights);
      setXpToday(saved.xpToday);
      if (xp) {
        setXPEarned(xp);
        setTimeout(() => setXPEarned(null), 3000);
      }
    } catch (err) {
      console.error('Weight load error:', err.message);
    }
  }, []);

  // Read again each time this screen is opened, or the app comes back to it (it may be a new day)
  useFocusEffect(useCallback(() => {
    refresh();
    const sub = AppState.addEventListener('change', (state) => state === 'active' && refresh());
    return () => {
      sub.remove();
      setSwitchedUnit(null); // opens in the chosen unit next time
    };
  }, [refresh]));

  // ── Conversion helpers ──────────────────────────────────────────────────
  const convertWeight = (kg) => {
    if (unit === 'kg')  return `${kg.toFixed(1)} kg`;
    if (unit === 'lbs') return `${kgToLbs(kg).toFixed(1)} lbs`;
    if (unit === 'st')  return kgToStone(kg);
  };

  // Size of a weight change: in st mode, changes under a stone show as pounds
  const convertDiff = (kg) => {
    if (unit !== 'st') return convertWeight(kg);
    const lbs = kgToExactLbs(kg);
    return lbs < 14 ? `${lbs} lbs` : kgToStone(kg);
  };

  // ── Chart data ──────────────────────────────────────────────────────────
  const recent = weights.slice(-7);
  const chartData =
    unit === 'st'
      ? recent.map((w) => kgToExactLbs(w.weight)) // in pounds; the labels turn them into stone
      : recent.map((w) =>
          unit === 'kg' ? w.weight : parseFloat(kgToLbs(w.weight).toFixed(1))
        );

  const labels = recent.map((w) =>
    new Date(w.date).toLocaleDateString('en-GB', { weekday: 'short' })
  );

  // ── Trend indicator ─────────────────────────────────────────────────────
  const getTrend = () => {
    if (weights.length < 2) return null;
    const diff = weights[weights.length - 1].weight - weights[weights.length - 2].weight;
    // From 0.05 kg up, every unit shows at least 0.1, so never "0 lbs down"
    if (Math.abs(diff) < 0.05) return { icon: 'remove-outline', color: '#FFFFFF', label: 'Stable' };
    if (diff < 0) return { icon: 'trending-down-outline', color: '#FFFFFF', label: `${convertDiff(Math.abs(diff))} down` };
    return { icon: 'trending-up-outline', color: '#FFFFFF', label: `${convertDiff(diff)} up` };
  };
  const trend = getTrend();

  // ── Today's weight: the latest one, if it was logged today ──────────────
  const latestWeight = weights.length > 0 ? weights[weights.length - 1] : null;
  const loggedToday = !!latestWeight
    && new Date(latestWeight.date).toDateString() === new Date().toDateString();

  // ── Open the log box ────────────────────────────────────────────────────
  const clearInputs = () => {
    setInputWeight('');
    setStoneInput('');
    setLbsInput('');
  };

  // A new unit clears the typed number, so it's never read in a unit it wasn't typed in
  const changeInputUnit = (value) => {
    if (value === inputUnit) return;
    setInputUnit(value);
    clearInputs();
  };

  const openLog = () => {
    changeInputUnit(unit); // opens in the unit the screen is showing
    setModalVisible(true);
  };

  // ── Save ────────────────────────────────────────────────────────────────
  const saveWeight = async () => {
    if (saving.current) return;
    let weightKg = 0;
    if (inputUnit === 'kg')       weightKg = parseFloat(inputWeight);
    else if (inputUnit === 'lbs') weightKg = lbsToKg(parseFloat(inputWeight));
    else if (inputUnit === 'st')  weightKg = stToKg(parseFloat(stoneInput) || 0, parseFloat(lbsInput) || 0);

    if (!isNaN(weightKg) && weightKg > 0) {
      saving.current = true;
      try {
        await addWeight(weightKg);
      } catch (err) {
        console.error('Weight save error:', err.message);
        Alert.alert('Could not save weight', 'Please try again.');
        return;
      } finally {
        saving.current = false;
      }
      clearInputs();
      setModalVisible(false);
      refresh();
    }
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />
      <ScreenBackground />

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>

        {/* FitBounty logo */}
        <ScreenLogo />

        {/* ── Header ── */}
        <View style={styles.header}>
          <View>
            <Text style={styles.title}>Your Progress</Text>
            <Text style={styles.subtitle}>Log daily to earn XP</Text>
          </View>
        </View>

        {/* ── XP toast ── */}
        {XPEarned && (
          <View style={styles.xpToast}>
            <Ionicons name="flash" size={14} color="#FFFFFF" />
            <Text style={styles.xpToastText}>+{XPEarned} XP EARNED!</Text>
          </View>
        )}

        {/* ── Today's weight ── */}
        {latestWeight && (
          <View style={[styles.statsRow, styles.todayRow]}>
            <View style={styles.statCard}><CardFill />
              <Text style={styles.statLabel}>TODAY'S WEIGHT</Text>
              <Text style={[styles.statValue, styles.todayValue]}>
                {loggedToday ? convertWeight(latestWeight.weight) : 'Pending'}
              </Text>
            </View>
          </View>
        )}

        {/* ── Stats row ── */}
        {weights.length > 0 && (
          <View style={styles.statsRow}>
            <View style={styles.statCard}><CardFill />
              <Text style={styles.statLabel}>LOWEST</Text>
              <Text style={styles.statValue}>
                {convertWeight(Math.min(...weights.map((w) => w.weight)))}
              </Text>
            </View>
            {trend && (
              <View style={styles.statCard}><CardFill />
                <Text style={styles.statLabel}>TREND</Text>
                <View style={styles.trendRow}>
                  <Ionicons name={trend.icon} size={16} color={trend.color} />
                  <Text
                    style={[styles.statValue, styles.trendText, { color: trend.color }]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.6}
                  >
                    {trend.label}
                  </Text>
                </View>
              </View>
            )}
          </View>
        )}

        {/* ── Unit toggle ── */}
        <View style={styles.toggleWrapper}>
          {['kg', 'lbs', 'st'].map((value) => (
            <TouchableOpacity
              key={value}
              style={[styles.toggleButton, unit === value && styles.activeToggle]}
              onPress={() => setSwitchedUnit(value)}
            >
              <Text style={[styles.toggleText, unit === value && styles.activeToggleText]}>
                {value}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* ── Chart ── */}
        {chartData.length > 0 && (
          <View style={styles.chartWrapper}><CardFill />
            <Text style={styles.chartTitle}>Weight ({unit})</Text>
            <LineChart
              data={{ labels, datasets: [{ data: chartData }] }}
              width={screenWidth - 40}
              height={200}
              formatYLabel={(label) => (unit === 'st' ? lbsToStoneLabel(Number(label)) : label)}
              chartConfig={chartConfig}
              bezier
              style={unit === 'st' ? styles.chartStone : styles.chart}
              withInnerLines={false}
              withOuterLines={false}
            />
          </View>
        )}

        {/* ── Recent entries ── */}
        <Text style={styles.sectionTitle}>Recent Entries</Text>
        {weights.length === 0 ? (
          <View style={styles.emptyBox}>
            <Ionicons name="scale-outline" size={40} color={BORDER} />
            <Text style={styles.emptyTitle}>No entries yet</Text>
            <Text style={styles.emptySubtitle}>Record your first weight to get started!</Text>
          </View>
        ) : (
          [...recent].reverse().map((w, i) => (
            <View key={i} style={styles.entryCard}><CardFill />
              <View style={styles.entryLeft}>
                <Ionicons name="calendar-outline" size={14} color="#FFFFFF" />
                <Text style={styles.entryDate}>
                  {new Date(w.date).toLocaleDateString('en-GB', {
                    weekday: 'short', day: 'numeric', month: 'short',
                  })}
                </Text>
              </View>
              <Text style={styles.entryWeight}>{convertWeight(w.weight)}</Text>
            </View>
          ))
        )}

        <View style={{ height: 120 }} />
      </ScrollView>

      {/* ── FAB ── */}
      <View style={styles.fabWrapper}>
        {/* Waits for the unit, so a typed number can't end up in another one */}
        <TouchableOpacity style={[styles.fab, !chosenUnit && styles.fabDisabled]} onPress={openLog} disabled={!chosenUnit} activeOpacity={0.85}>
          <Ionicons name="add-outline" size={20} color="#11142D" />
          <Text style={styles.fabText}>LOG WEIGHT</Text>
        </TouchableOpacity>
      </View>

      {/* ── Modal ── */}
      <Modal
        visible={modalVisible}
        animationType="fade"
        transparent
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={ms.overlay}>
          <View style={ms.card}>
            {/* Modal header */}
            <View style={[ms.header, { marginBottom: 16 }]}>
              <View style={ms.headerLeft}>
                <View style={ms.badge}>
                  <Text style={ms.badgeText}>LOG WEIGHT</Text>
                </View>
                <Text style={ms.title}>Enter Weight</Text>
              </View>
              <TouchableOpacity onPress={() => setModalVisible(false)} style={ms.closeBtn} hitSlop={10}>
                <Ionicons name="close" size={20} color={M.INK} />
              </TouchableOpacity>
            </View>

            {/* Unit toggle in modal */}
            <View style={modal.toggleWrapper}>
              {['kg', 'lbs', 'st'].map((value) => (
                <TouchableOpacity
                  key={value}
                  style={[modal.toggleButton, inputUnit === value && modal.activeToggle]}
                  onPress={() => changeInputUnit(value)}
                >
                  <Text style={[modal.toggleText, inputUnit === value && modal.activeToggleText]}>
                    {value}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* Input */}
            {inputUnit === 'st' ? (
              <View style={styles.stoneWrapper}>
                <View style={[styles.fieldWrapper, { flex: 1, marginRight: 8 }]}>
                  <Text style={ms.fieldLabel}>STONE</Text>
                  <DoneInput
                    style={ms.textInput}
                    placeholder="e.g. 11"
                    placeholderTextColor={M.PLACEHOLDER}
                    keyboardType="numeric"
                    value={stoneInput}
                    onChangeText={(val) => setStoneInput(val.replace(',', '.'))} // some regions type decimals with a comma
                  />
                </View>
                <View style={[styles.fieldWrapper, { flex: 1, marginLeft: 8 }]}>
                  <Text style={ms.fieldLabel}>LBS</Text>
                  <DoneInput
                    style={ms.textInput}
                    placeholder="e.g. 6"
                    placeholderTextColor={M.PLACEHOLDER}
                    keyboardType="numeric"
                    value={lbsInput}
                    onChangeText={(val) => setLbsInput(val.replace(',', '.'))}
                  />
                </View>
              </View>
            ) : (
              <View style={styles.fieldWrapper}>
                <Text style={ms.fieldLabel}>{inputUnit.toUpperCase()}</Text>
                <DoneInput
                  style={ms.textInput}
                  placeholder={`Enter weight in ${inputUnit}`}
                  placeholderTextColor={M.PLACEHOLDER}
                  keyboardType="numeric"
                  value={inputWeight}
                  onChangeText={(val) => setInputWeight(val.replace(',', '.'))}
                />
              </View>
            )}

            {/* XP note */}
            {!xpToday && (
              <View style={modal.xpNote}>
                <Ionicons name="flash" size={13} color={M.NAVY} />
                <Text style={modal.xpNoteText}>Earn {REWARD_TYPES.weight.xp} XP for logging today</Text>
              </View>
            )}

            {/* Buttons */}
            <TouchableOpacity style={ms.saveButton} onPress={saveWeight} activeOpacity={0.85}>
              <Text style={ms.saveButtonText}>Save Entry</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

// ─── Chart config ─────────────────────────────────────────────────────────────
const chartConfig = {
  backgroundColor: CARD,
  backgroundGradientFrom: CARD,
  backgroundGradientTo: CARD,
  decimalPlaces: 1,
  color: (opacity = 1) => `rgba(240, 50, 60, ${opacity})`,
  labelColor: (opacity = 1) => `rgba(255, 255, 255, ${opacity})`, // white labels (was grey 160,160,188)
  propsForDots: {
    r: '4',
    strokeWidth: '2',
    stroke: ACCENT,
    fill: BG,
  },
};

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  container:     { flex: 1, backgroundColor: BG },
  scrollContent: { paddingHorizontal: 20, paddingTop: 64 },
  blobTopRight:  { position: 'absolute', width: 280, height: 280, borderRadius: 140, backgroundColor: ACCENT, opacity: 0.05, top: -80, right: -80 },
  blobBottomLeft:{ position: 'absolute', width: 220, height: 220, borderRadius: 110, backgroundColor: '#5B4FE8', opacity: 0.06, bottom: 60, left: -80 },

  // Header
  header:             { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 20 },
  title:              { fontSize: 32, fontWeight: '800', color: '#FFFFFF', letterSpacing: -1 },
  subtitle:           { fontSize: 14, color: '#FFFFFF', marginTop: 4 },

  // XP toast
  xpToast:     { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: ACCENT, borderRadius: 12, paddingVertical: 10, marginBottom: 16 },
  xpToastText: { color: ui.onAccent, fontSize: 12, fontWeight: '800', letterSpacing: 1.5 },

  // Stats
  statsRow:   { flexDirection: 'row', gap: 10, marginBottom: 20 },
  statCard:   { flex: 1, backgroundColor: CARD, overflow: 'hidden', borderRadius: 12, borderWidth: 1.5, borderColor: ui.cardBorder, padding: 14 },
  statLabel:  { color: '#FFFFFF', fontSize: 9, fontWeight: '700', letterSpacing: 1.5, marginBottom: 6 },
  statValue:  { color: '#FFFFFF', fontSize: 18, fontWeight: '800' },
  trendRow:   { flexDirection: 'row', alignItems: 'center', gap: 4 },
  trendText:  { flexShrink: 1 },
  todayRow:   { marginBottom: 10 },
  todayValue: { fontSize: 24 },

  // Toggle
  toggleWrapper: { flexDirection: 'row', justifyContent: 'center', alignSelf: 'center', marginBottom: 20, gap: 8, padding: 4, borderRadius: 999, backgroundColor: ui.surface, borderWidth: 1.5, borderColor: ui.cardBorder },
  toggleButton:  { paddingVertical: 8, paddingHorizontal: 20, borderWidth: 1, borderColor: BORDER, borderRadius: 999 },
  activeToggle:  { backgroundColor: ACCENT, borderColor: ACCENT },
  toggleText:    { fontSize: 14, color: '#FFFFFF', fontWeight: '700' },
  activeToggleText: { color: ui.onAccent },

  // Chart
  chartWrapper: { backgroundColor: CARD, borderRadius: 16, borderWidth: 1.5, borderColor: ui.cardBorder, marginBottom: 24, overflow: 'hidden' },
  chartTitle:   { color: '#FFFFFF', fontSize: 12, fontWeight: '700', paddingTop: 14, paddingHorizontal: 14 },
  chart:        { borderRadius: 16 },
  chartStone:   { borderRadius: 16, paddingRight: 72 }, // the chart's space for the labels (64 if not set): fits "20st 13.6"

  // Entries
  sectionTitle: { fontSize: 18, fontWeight: '800', color: '#FFFFFF', marginBottom: 12, letterSpacing: -0.3 },
  entryCard:    { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: CARD, overflow: 'hidden', borderRadius: 12, borderWidth: 1.5, borderColor: ui.cardBorder, padding: 14, marginBottom: 10 },
  entryLeft:    { flexDirection: 'row', alignItems: 'center', gap: 8 },
  entryDate:    { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  entryWeight:  { color: ACCENT, fontSize: 15, fontWeight: '800' },

  // Empty
  emptyBox:     { alignItems: 'center', paddingTop: 40, gap: 10 },
  emptyTitle:   { fontSize: 18, fontWeight: '700', color: '#FFFFFF' },
  emptySubtitle:{ fontSize: 14, color: '#FFFFFF', textAlign: 'center' },

  // FAB
  fabWrapper: { position: 'absolute', bottom: 0, left: 0, right: 0, padding: 18, backgroundColor: BG, borderTopWidth: 1, borderTopColor: BORDER },
  fab:        { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: ui.button, paddingVertical: 16, borderRadius: 999, gap: 8 },
  fabDisabled: { opacity: 0.4 },
  fabText:    { color: ui.onButton, fontSize: 13, fontWeight: '800', letterSpacing: 1.5 },

  // Modal
  modalOverlay:   { flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', justifyContent: 'center', alignItems: 'center' },
  modalContainer: { width: '88%', backgroundColor: ui.surfaceRaised, borderRadius: 16, padding: 24, borderWidth: 1, borderColor: BORDER },
  modalHeader:    { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 22 },
  modalBadge:     { alignSelf: 'flex-start', backgroundColor: ACCENT + '22', borderWidth: 1, borderColor: ACCENT + '55', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, marginBottom: 8 },
  modalBadgeText: { color: ACCENT, fontSize: 9, fontWeight: '700', letterSpacing: 1.5 },
  modalTitle:     { fontSize: 22, fontWeight: '800', color: '#FFFFFF', letterSpacing: -0.5 },
  closeBtn:       { width: 32, height: 32, borderRadius: 999, backgroundColor: SURFACE2, borderWidth: 1, borderColor: BORDER, justifyContent: 'center', alignItems: 'center' },
  stoneWrapper:   { flexDirection: 'row' },
  fieldWrapper:   { marginBottom: 16 },
  fieldLabel:     { color: '#FFFFFF', fontSize: 10, fontWeight: '700', letterSpacing: 1.5, marginBottom: 8 },
  input:          { backgroundColor: SURFACE2, borderWidth: uiBorder.width, borderColor: BORDER, borderRadius: 12, padding: 14, color: '#FFFFFF', fontSize: 15, fontWeight: '500' },
  xpNote:         { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 16 },
  xpNoteText:     { color: '#FFFFFF', fontSize: 12, fontWeight: '600' },
  saveBtn:        { backgroundColor: ui.button, paddingVertical: 16, borderRadius: 999, alignItems: 'center' },
  saveBtnText:    { color: ui.onButton, fontSize: 13, fontWeight: '800', letterSpacing: 1.5 },
});

// Modal-only styles (Add Food design) — the screen's own toggle/inputs are unchanged
const modal = StyleSheet.create({
  toggleWrapper: {
    flexDirection: 'row',
    backgroundColor: M.SURFACE,
    borderRadius: 12,
    padding: 4,
    marginBottom: 16,
  },
  toggleButton: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 9,
    alignItems: 'center',
  },
  activeToggle: {
    backgroundColor: M.INK,
  },
  toggleText: {
    color: M.MUTED,
    fontSize: 13,
    ...font('700'),
  },
  activeToggleText: {
    color: M.WHITE,
  },
  xpNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 16,
  },
  xpNoteText: {
    color: M.MUTED,
    fontSize: 12,
    ...font('600'),
  },
});
