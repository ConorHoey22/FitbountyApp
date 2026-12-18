import React from 'react';
import { Modal, View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { M, modalStyles as ms } from './modalTheme';
import { font } from '../utils/fonts';

// Lock in Mode — info popup explaining what Lock in Mode is
const POINTS = [
  { icon: 'notifications', text: 'Set a daily notification to do your tasks.' },
  { icon: 'flag', text: 'Set number of days that you want to commit to this plan your daily.' },
  { icon: 'calendar', text: 'Take one day at a time.' },
];

export default function LockInModeModal({ visible, onClose, onBegin }) {
  return (
    <Modal transparent animationType="fade" visible={visible} onRequestClose={onClose}>
      <View style={ms.overlay}>
        <View style={ms.card}>
          <View style={ms.header}>
            <View style={ms.headerLeft}>
              <View style={ms.badge}>
                <Text style={ms.badgeText}>LOCK IN</Text>
              </View>
              <Text style={ms.title}>Lock in Mode</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={ms.closeBtn} hitSlop={10}>
              <Ionicons name="close" size={20} color={M.INK} />
            </TouchableOpacity>
          </View>

          <Text style={ms.subtitle}>What is Lock in Mode?</Text>

          <View style={styles.list}>
            {POINTS.map((p) => (
              <View key={p.text} style={ms.inputRow}>
                <View style={styles.rowLeft}>
                  <View style={[ms.inputIcon, { backgroundColor: M.INK }]}>
                    <Ionicons name={p.icon} size={16} color={M.WHITE} />
                  </View>
                  <Text style={styles.pointText}>{p.text}</Text>
                </View>
              </View>
            ))}
          </View>

          <TouchableOpacity style={[ms.saveButton, styles.button]} onPress={onBegin} activeOpacity={0.85}>
            <Text style={ms.saveButtonText}>Begin the Lock in</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[ms.secondaryButton, styles.secondButton]} onPress={onClose} activeOpacity={0.85}>
            <Text style={ms.secondaryButtonText}>Got it</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  list: { gap: 10, marginTop: 8 },
  rowLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  pointText: { flex: 1, color: M.INK, fontSize: 15, ...font('600') },
  button: { marginTop: 16 },
  secondButton: { marginTop: 10 },
});
