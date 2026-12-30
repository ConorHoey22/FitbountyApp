import React from 'react';
import { Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { M, modalStyles as ms } from '../modalTheme';
import { font } from '../../utils/fonts';

// Today's Plan popup, shown once each time the app is opened
export default function TodayPlanPopup({ visible, dayName, goals, onClose, onWeightTracker }) {
  return (
    <Modal transparent animationType="fade" visible={visible} onRequestClose={onClose}>
      <View style={ms.overlay}>
        <View style={ms.card}>
          <View style={ms.header}>
            <View style={ms.headerLeft}>
              <View style={ms.badge}>
                <Text style={ms.badgeText}>{dayName.toUpperCase()}</Text>
              </View>
              <Text style={ms.title}>Today's Plan</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={ms.closeBtn} hitSlop={10} accessibilityLabel="Close">
              <Ionicons name="close" size={20} color={M.INK} />
            </TouchableOpacity>
          </View>

          <View style={styles.list}>
            {goals.map((goal) => (
              <View key={goal.title} style={ms.inputRow}>
                <View style={styles.rowLeft}>
                  <View style={[ms.inputIcon, { backgroundColor: goal.off ? M.MUTED : goal.color }]}>
                    <Ionicons name={goal.icon} size={16} color={M.WHITE} />
                  </View>
                  <Text style={ms.inputLabel}>{goal.title}</Text>
                </View>
                <Text style={[styles.value, { color: goal.off ? M.MUTED : M.INK }]}>{goal.value}</Text>
              </View>
            ))}
          </View>

          <View style={styles.notes}>
            <Note icon="restaurant" text="Check out your Nutrition Plan on the Home overview." />
            <Note icon="scale-outline" text="Remember to log your weight in the Weight Tracker." />
          </View>

          <TouchableOpacity style={[ms.secondaryButton, styles.weightButton]} onPress={onWeightTracker} activeOpacity={0.85}>
            <Ionicons name="scale-outline" size={18} color={M.INK} />
            <Text style={ms.secondaryButtonText}>Weight Tracker</Text>
          </TouchableOpacity>
          <TouchableOpacity style={ms.saveButton} onPress={onClose} activeOpacity={0.85}>
            <Text style={ms.saveButtonText}>Let's go</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const Note = ({ icon, text }) => (
  <View style={styles.note}>
    <Ionicons name={icon} size={16} color={M.INK} />
    <Text style={styles.noteText}>{text}</Text>
  </View>
);

const styles = StyleSheet.create({
  list: { gap: 10, marginTop: 8 },
  rowLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  value: { fontSize: 15, ...font('700') },
  notes: { gap: 14, marginVertical: 14 },
  note: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  noteText: { flex: 1, color: M.INK, fontSize: 14, ...font('600') },
  weightButton: { marginBottom: 10 },
});
