import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  TouchableOpacity,
  Modal,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';

import { M, modalStyles as ms } from './modalTheme';
import { font } from '../utils/fonts';
import { supabase } from '../lib/supabase';
import { getActivityDateKey } from '../utils/activityHistory';
import { awardXP, removeXP } from '../lib/rewards';
import { REWARD_TYPES, DAILY_TASK_XP_LIMIT } from '../lib/xpRewardConfig';

// Mind Dump — today's to-do checklist (opened from Today's Plan).
// e.g. "Go to the gym", "Make dinner", "Get new shoes" — tick them off as you go.
//
// Saved on this phone (AsyncStorage), one list per user per day, saved as you
// change it. Lists from earlier days are deleted (clearOldLists) — only today's
// is ever kept.

const MAX_TASK_LENGTH = 100;
const MAX_TASKS = 30;
const storageKey = (userId, date) => `mindDump:${userId ?? 'local'}:${date}`;

// Today's count of tasks that have earned XP (kept separately, so deleting a ticked
// task doesn't free up another XP slot)
const xpCountKey = (todayKey) => `${todayKey}:xp`;

// Cleared each day — delete this user's lists (and XP counts) from any earlier day, keeping only today's
const clearOldLists = async (userId, todayKey) => {
  const prefix = `mindDump:${userId ?? 'local'}:`;
  const keys = await AsyncStorage.getAllKeys();
  const old = keys.filter((k) => k.startsWith(prefix) && !k.startsWith(todayKey));
  if (old.length) await AsyncStorage.multiRemove(old);
};

// For the Today's Plan button — { done, total } for today's list
export const getTodayTaskSummary = async () => {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    const saved = await AsyncStorage.getItem(storageKey(session?.user?.id, getActivityDateKey()));
    const tasks = parseTasks(saved);
    return { done: tasks.filter((t) => t.done).length, total: tasks.length };
  } catch {
    return { done: 0, total: 0 };
  }
};

// Saved value → tasks. (Earlier versions saved plain text — each line becomes a task.)
const parseTasks = (saved) => {
  if (!saved) return [];
  try {
    const parsed = JSON.parse(saved);
    if (Array.isArray(parsed)) return parsed;
  } catch {}
  return saved
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((text, i) => ({ id: `${Date.now()}-${i}`, text, done: false }));
};

// onXPChange(levelUp?) — called when ticking a task changed XP (levelUp = new level, if reached)
export default function MindDumpModal({ visible, onClose, onXPChange }) {
  const [tasks, setTasks] = useState([]); // [{ id, text, done }]
  const [newTask, setNewTask] = useState('');
  const [key, setKey] = useState(null);
  const [loading, setLoading] = useState(false);
  const [xpCount, setXpCount] = useState(0); // tasks that earned XP today
  const togglingRef = useRef(false); // ignore taps while an XP update is in flight (no double awards)

  // Load today's list each time it opens
  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    setNewTask('');
    (async () => {
      setLoading(true);
      try {
        const { data: { session } } = await supabase.auth.getSession();
        const userId = session?.user?.id;
        const k = storageKey(userId, getActivityDateKey());
        await clearOldLists(userId, k);
        const [saved, count] = await Promise.all([AsyncStorage.getItem(k), AsyncStorage.getItem(xpCountKey(k))]);
        if (!cancelled) {
          setKey(k);
          setTasks(parseTasks(saved));
          setXpCount(parseInt(count, 10) || 0);
        }
      } catch (err) {
        console.error('Mind dump load error:', err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [visible]);

  // Save straight away on every change
  const update = (next) => {
    setTasks(next);
    if (!key) return;
    const write = next.length ? AsyncStorage.setItem(key, JSON.stringify(next)) : AsyncStorage.removeItem(key);
    write.catch((err) => console.error('Mind dump save error:', err.message));
  };

  const addTask = () => {
    const text = newTask.trim();
    if (!text || tasks.length >= MAX_TASKS) return;
    update([...tasks, { id: `${Date.now()}`, text, done: false }]);
    setNewTask('');
  };

  const saveXpCount = (n) => {
    setXpCount(n);
    if (key) AsyncStorage.setItem(xpCountKey(key), String(n)).catch(() => {});
  };

  // Tick → +XP (first DAILY_TASK_XP_LIMIT tasks a day). Untick → that XP is taken back.
  const toggleTask = async (id) => {
    const task = tasks.find((t) => t.id === id);
    if (!task || togglingRef.current) return;
    togglingRef.current = true;
    try {
    const nowDone = !task.done;
    let xpAwarded = task.xpAwarded;

    if (nowDone && !task.xpAwarded && xpCount < DAILY_TASK_XP_LIMIT) {
      const result = await awardXP('dailyTask');
      if (result.success) {
        xpAwarded = true;
        saveXpCount(xpCount + 1);
        onXPChange?.(result.leveledUp ? result.newLevel : null);
      }
    } else if (!nowDone && task.xpAwarded) {
      const result = await removeXP('dailyTask');
      if (result.success) {
        xpAwarded = false;
        saveXpCount(Math.max(0, xpCount - 1));
        onXPChange?.(null);
      }
    }

    update(tasks.map((t) => (t.id === id ? { ...t, done: nowDone, xpAwarded } : t)));
    } finally {
      togglingRef.current = false;
    }
  };
  const removeTask = (id) => update(tasks.filter((t) => t.id !== id));

  const today = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={ms.sheetOverlay}>
          <View style={styles.sheet}>
            {/* Header */}
            <View style={styles.header}>
              <View style={{ flex: 1 }}>
                <Text style={ms.title}>Mind Dump</Text>
                <Text style={styles.date}>{today}</Text>
              </View>
              <TouchableOpacity onPress={onClose} style={ms.closeBtn} hitSlop={10}>
                <Ionicons name="close" size={20} color={M.INK} />
              </TouchableOpacity>
            </View>

            {loading ? (
              <ActivityIndicator color={M.INK} style={{ marginVertical: 40 }} />
            ) : (
              <>
                {/* Add a task */}
                <View style={styles.addRow}>
                  <TextInput
                    style={styles.addInput}
                    value={newTask}
                    onChangeText={setNewTask}
                    placeholder="Add a task, e.g. Go to the gym"
                    placeholderTextColor={M.PLACEHOLDER}
                    maxLength={MAX_TASK_LENGTH}
                    returnKeyType="done"
                    blurOnSubmit={false}
                    onSubmitEditing={addTask}
                    autoFocus={tasks.length === 0}
                  />
                  <TouchableOpacity
                    style={[styles.addButton, !newTask.trim() && styles.addButtonDisabled]}
                    onPress={addTask}
                    disabled={!newTask.trim()}
                    hitSlop={6}
                  >
                    <Ionicons name="add" size={22} color={M.WHITE} />
                  </TouchableOpacity>
                </View>

                <Text style={styles.xpHint}>
                  {xpCount < DAILY_TASK_XP_LIMIT
                    ? `+${REWARD_TYPES.dailyTask.xp} XP per task ticked off (${DAILY_TASK_XP_LIMIT - xpCount} left today)`
                    : `Today's task XP earned — ${DAILY_TASK_XP_LIMIT} of ${DAILY_TASK_XP_LIMIT}`}
                </Text>

                {/* Today's tasks */}
                <ScrollView style={styles.list} keyboardShouldPersistTaps="handled">
                  {tasks.length === 0 && (
                    <Text style={styles.empty}>Nothing yet — add what you need to get done today.</Text>
                  )}
                  {tasks.map((task) => (
                    <View key={task.id} style={styles.taskRow}>
                      <TouchableOpacity style={styles.taskTap} onPress={() => toggleTask(task.id)} activeOpacity={0.7}>
                        <Ionicons
                          name={task.done ? 'checkbox' : 'square-outline'}
                          size={24}
                          color={task.done ? DONE_COLOR : M.MUTED}
                        />
                        <Text style={[styles.taskText, task.done && styles.taskTextDone]}>{task.text}</Text>
                      </TouchableOpacity>
                      <TouchableOpacity onPress={() => removeTask(task.id)} hitSlop={8}>
                        <Ionicons name="close" size={18} color={M.MUTED} />
                      </TouchableOpacity>
                    </View>
                  ))}
                </ScrollView>
              </>
            )}

            {/* Privacy note */}
            <View style={styles.note}>
              <Ionicons name="phone-portrait-outline" size={14} color={M.MUTED} />
              <Text style={styles.noteText}>
                Only stored on this phone and cleared each day — not saved to your account or our database.
              </Text>
            </View>

            {/* Close */}
            <View style={styles.footer}>
              <TouchableOpacity style={ms.saveButton} onPress={onClose}>
                <Text style={ms.saveButtonText}>Done</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const DONE_COLOR = '#16A34A'; // green — task ticked

const styles = StyleSheet.create({
  sheet: {
    backgroundColor: M.WHITE,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '90%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: 22,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: M.SURFACE,
  },
  date: {
    marginTop: 4,
    fontSize: 13,
    color: M.MUTED,
    ...font('500'),
  },

  // Add a task
  addRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 18,
    paddingTop: 14,
  },
  addInput: {
    flex: 1,
    backgroundColor: M.SURFACE,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: M.INK,
    ...font('500'),
  },
  addButton: {
    width: 44,
    height: 44,
    borderRadius: 999,
    backgroundColor: M.INK,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addButtonDisabled: {
    opacity: 0.35,
  },

  xpHint: {
    paddingHorizontal: 20,
    paddingTop: 8,
    fontSize: 12,
    color: M.MUTED,
    ...font('600'),
  },

  // Tasks
  list: {
    maxHeight: 340,
    paddingHorizontal: 18,
    marginTop: 10,
  },
  empty: {
    color: M.MUTED,
    fontSize: 14,
    textAlign: 'center',
    paddingVertical: 24,
    ...font('500'),
  },
  taskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: M.SURFACE,
  },
  taskTap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  taskText: {
    flex: 1,
    fontSize: 15,
    color: M.INK,
    ...font('600'),
  },
  taskTextDone: {
    color: M.MUTED,
    textDecorationLine: 'line-through',
  },

  note: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  noteText: {
    flex: 1,
    fontSize: 12,
    color: M.MUTED,
    lineHeight: 16,
    ...font('500'),
  },
  footer: {
    padding: 18,
    paddingTop: 12,
  },
});
