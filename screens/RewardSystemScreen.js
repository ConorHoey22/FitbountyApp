import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { spendXP } from '../lib/rewards';
import { supabase } from '../lib/supabase';
import { useOfflineWatch } from '../utils/connection';
import useTabBarSpace from '../utils/useTabBarSpace';
import { IconButton, cardSurface } from '../components/home/Card';
import { HomeButton, color, space, type } from '../components/homeDesign';
import { M, modalStyles as ms } from '../components/modalTheme';
import DoneInput from '../components/NumpadDone';
import InternetRequired from '../components/InternetRequired';
import ProgressRing from '../components/ProgressRing';
import ScreenBackground from '../components/ScreenBackground';
import ScreenLogo from '../components/ScreenLogo';

export default function RewardSystemScreen() {
  const insets = useSafeAreaInsets();
  const tabSpace = useTabBarSpace(); // room for the floating tab bar

  const navigation = useNavigation();

  const [rewards, setRewards] = useState([]);
  const [loading, setLoading] = useState(true);
  const [currentXP, setCurrentXP] = useState(0);
  const [userId, setUserId] = useState(null);

  // Rewards load from and save to the internet — nothing can be changed without it
  const offline = useOfflineWatch();
  const [loadState, setLoadState] = useState('loading'); // 'loading' | 'loaded' | 'failed'
  const needsInternet = offline || loadState === 'failed';

  // XP may have been earned elsewhere — show the latest each time the screen opens
  useFocusEffect(
    useCallback(() => {
      if (!userId) return undefined; // first load is loadData
      let active = true;
      supabase.from('userProfiles').select('totalXP').eq('id', userId).single().then(({ data }) => {
        if (active && data) setCurrentXP(data.totalXP ?? 0);
      });
      return () => { active = false; };
    }, [userId])
  );

  // Couldn't load them → try again once there's a connection
  useEffect(() => {
    if (offline || loadState !== 'failed') return undefined;
    const timer = setTimeout(loadData, 2000);
    return () => clearTimeout(timer);
  }, [offline, loadState]);

  // Create reward modal
  const [showInfoModal, setShowInfoModal] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newRewardName, setNewRewardName] = useState('');
  const [newRewardXP, setNewRewardXP] = useState('');
  const [saving, setSaving] = useState(false);

  // Edit reward modal
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingRewardId, setEditingRewardId] = useState(null);
  const [editRewardName, setEditRewardName] = useState('');
  const [editRewardXP, setEditRewardXP] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // ── Load user + rewards on mount ─────────────────────────────────────────
  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      setLoading(true);
      setLoadState('loading');
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.user) {
        navigation.reset({ index: 0, routes: [{ name: 'Login' }] });
        return;
      }

      const uid = session.user.id;
      setUserId(uid);

      // Fetch XP from userProfiles
      const { data: profile, error: profileError } = await supabase
        .from('userProfiles')
        .select('totalXP')
        .eq('id', uid)
        .single();

      if (profileError) throw profileError;
      setCurrentXP(profile?.totalXP ?? 0);

      // Fetch rewards for this user
      const { data: rewardsData, error: rewardsError } = await supabase
        .from('rewards')
        .select('*')
        .eq('user_id', uid)
        .order('xp_required', { ascending: true });

      if (rewardsError) throw rewardsError;
      setRewards(rewardsData ?? []);
      setLoadState('loaded');
    } catch (err) {
      console.error('RewardSystemScreen load error:', err.message);
      setLoadState('failed');
    } finally {
      setLoading(false);
    }
  };

  // ── Redeem a reward ───────────────────────────────────────────────────────
  const redeeming = useRef(false); // a quick double tap must not spend the XP twice
  const redeemReward = async (reward) => {
    if (redeeming.current) return;
    if (currentXP < reward.xp_required) {
      Alert.alert('Not enough XP', `You need ${reward.xp_required} XP to redeem this reward. You have ${currentXP} XP.`);
      return;
    }

    redeeming.current = true;
    try {
      const { error } = await supabase
        .from('rewards')
        .update({ redeemedStatus: true, redeemed_at: new Date().toISOString() })
        .eq('id', reward.id)
        .eq('user_id', userId);

      if (error) throw error;

      // Take the cost off the latest total, so XP earned since this screen loaded isn't lost
      const spent = await spendXP(reward.xp_required);
      if (!spent.success) {
        await supabase.from('rewards').update({ redeemedStatus: false }).eq('id', reward.id).eq('user_id', userId);
        throw new Error(spent.reason || 'XP not updated');
      }

      setCurrentXP(spent.newXP);
      setRewards((prev) =>
        prev.map((r) => (r.id === reward.id ? { ...r, redeemedStatus: true } : r))
      );

      Alert.alert('🎉 Reward Redeemed!', `Enjoy your ${reward.reward_name}!`);
    } catch (err) {
      console.error('redeemReward error:', err.message);
      Alert.alert('Error', 'Failed to redeem reward. Please try again.');
    } finally {
      redeeming.current = false;
    }
  };

  // ── Create a new reward ───────────────────────────────────────────────────
  const handleCreateReward = async () => {

    if (!newRewardName.trim()) {
      Alert.alert('Missing name', 'Please enter a reward name.');
      return;
    }
    const xp = parseInt(newRewardXP, 10);
    if (!xp || xp <= 0) {
      Alert.alert('Invalid XP', 'Please enter a valid XP amount greater than 0.');
      return;
    }

    try {
      setSaving(true);
      const { data, error } = await supabase
        .from('rewards')
        .insert([{
          user_id: userId,
          reward_name: newRewardName.trim(),
          xp_required: xp,
          redeemedStatus: false,
          redeemed_at: new Date().toISOString()
        }])
        .select()
        .single();

      if (error) throw error;

      setRewards((prev) => [...prev, data].sort((a, b) => a.xp_required - b.xp_required));
      setNewRewardName('');
      setNewRewardXP('');
      setShowCreateModal(false);

    } catch (err) {
      console.error('createReward error:', err.message);
      Alert.alert('Error', 'Failed to create reward. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  // ── Open edit modal, prefill fields ───────────────────────────────────────
  const handleEditReward = (reward) => {
    setEditingRewardId(reward.id);
    setEditRewardName(reward.reward_name);
    setEditRewardXP(reward.xp_required.toString());
    setShowEditModal(true);
  };

  // ── Save edited reward ──────────────────────────────────────────────────────
  const handleSaveEdit = async () => {
    if (!editRewardName.trim()) {
      Alert.alert('Missing name', 'Please enter a reward name.');
      return;
    }
    const xp = parseInt(editRewardXP, 10);
    if (!xp || xp <= 0) {
      Alert.alert('Invalid XP', 'Please enter a valid XP amount greater than 0.');
      return;
    }

    try {
      setSavingEdit(true);
      const { data, error } = await supabase
        .from('rewards')
        .update({
          reward_name: editRewardName.trim(),
          xp_required: xp,
        })
        .eq('id', editingRewardId)
        .eq('user_id', userId)
        .select()
        .single();

      if (error) throw error;

      setRewards((prev) =>
        prev
          .map((r) => (r.id === editingRewardId ? data : r))
          .sort((a, b) => a.xp_required - b.xp_required)
      );

      setShowEditModal(false);
      setEditingRewardId(null);
      Alert.alert('Saved', 'Reward updated successfully.');
    } catch (err) {
      console.error('EditReward error:', err.message);
      Alert.alert('Error', 'Failed to update reward. Please try again.');
    } finally {
      setSavingEdit(false);
    }
  };

  // ── Delete a reward ───────────────────────────────────────────────────────
  const deleteReward = (reward) => {
    Alert.alert(
      'Delete Reward',
      `Remove "${reward.reward_name}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete', style: 'destructive',
          onPress: async () => {
            try {
              const { error } = await supabase
                .from('rewards')
                .delete()
                .eq('id', reward.id)
                .eq('user_id', userId);
              if (error) throw error;
              setRewards((prev) => prev.filter((r) => r.id !== reward.id));
            } catch (err) {
              console.error('deleteReward error:', err.message);
            }
          },
        },
      ]
    );
  };

  // Kept between renders, so typing in a pop-up doesn't redraw every reward
  const list = useMemo(() => (
    <FlatList
      data={needsInternet ? [] : rewards}
      keyExtractor={(item) => item.id.toString()}
      renderItem={({ item }) => (
        <RewardCard reward={item} currentXP={currentXP} onEdit={handleEditReward} onDelete={deleteReward} onRedeem={redeemReward} />
      )}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + space(1), paddingBottom: space(8) + tabSpace }]}
      showsVerticalScrollIndicator={false}
      ListHeaderComponent={
        <View style={styles.header}>
          <ScreenLogo style={styles.logo} />
          <View style={styles.titleRow}>
            <Text style={styles.title} accessibilityRole="header">Your Rewards</Text>
            {!needsInternet && (
              <View style={styles.xp}>
                <Ionicons name="flash" size={16} color={color.accent} />
                <Text style={type.heading}>{currentXP.toLocaleString()} XP</Text>
              </View>
            )}
          </View>
          <Pressable
            style={({ pressed }) => [styles.info, pressed && styles.pressed]}
            onPress={() => setShowInfoModal(true)}
            hitSlop={6}
            accessibilityRole="button"
          >
            <Ionicons name="information-circle-outline" size={18} color={color.text} />
            <Text style={type.label}>Why have a Reward System?</Text>
          </Pressable>
          {needsInternet ? (
            <InternetRequired>
              Rewards requires an Internet Connection. This functionality is disabled until an Internet connection is found. Existing rewards will appear once a connection is found.
            </InternetRequired>
          ) : (
            <HomeButton variant="primary" icon="add" iconSize={20} label="Create Reward" onPress={() => setShowCreateModal(true)} />
          )}
        </View>
      }
      ListEmptyComponent={!needsInternet && (
        <View style={[cardSurface, styles.empty]}>
          <Ionicons name="gift" size={32} color={color.accent} />
          <Text style={type.heading}>No rewards yet</Text>
          <Text style={[type.body, styles.centred]}>Create your first reward to get motivated!</Text>
        </View>
      )}
    />
  ), [rewards, currentXP, userId, needsInternet, insets.top, tabSpace]);

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />
      <ScreenBackground />

      {loading ? <ActivityIndicator style={styles.loading} size="large" color={color.text} /> : list}

      <Popup visible={showInfoModal} title="Why have a Reward System?" onClose={() => setShowInfoModal(false)}>
        <Text style={styles.infoBody}>
          The brain’s reward system is a network of regions and pathways that drives how we feel pleasure, form habits, and motivate behavior.
        </Text>
        <Text style={styles.infoBody}>
          It works by releasing chemicals (like dopamine) in response to rewarding activities, whether it’s eating, socializing, or achieving a goal. This evolved mechanism reinforces behaviors that are beneficial or enjoyable by making us feel good when we do them.
        </Text>
      </Popup>

      <RewardForm
        visible={showCreateModal}
        badge="NEW REWARD"
        title="Create Reward"
        saveLabel="Save Reward"
        name={newRewardName}
        onChangeName={setNewRewardName}
        xp={newRewardXP}
        onChangeXP={setNewRewardXP}
        saving={saving}
        onSave={handleCreateReward}
        onClose={() => setShowCreateModal(false)}
      />
      <RewardForm
        visible={showEditModal}
        badge="EDIT REWARD"
        title="Edit Reward"
        saveLabel="Update Reward"
        name={editRewardName}
        onChangeName={setEditRewardName}
        xp={editRewardXP}
        onChangeXP={setEditRewardXP}
        saving={savingEdit}
        onSave={handleSaveEdit}
        onClose={() => setShowEditModal(false)}
      />
    </View>
  );
}

function RewardCard({ reward, currentXP, onEdit, onDelete, onRedeem }) {
  const { reward_name: name, xp_required: cost, redeemedStatus: redeemed } = reward;
  const unlocked = currentXP >= cost;
  const ready = unlocked && !redeemed;
  const progress = redeemed ? 1 : Math.min(currentXP / cost, 1);

  return (
    <View style={[cardSurface, styles.card, redeemed && styles.redeemed]}>
      <View style={styles.cardRow}>
        <View>
          <ProgressRing
            progress={progress}
            color={redeemed || unlocked ? color.done : color.accent}
            size={52}
            stroke={5}
            label={redeemed || unlocked ? undefined : `${Math.floor(progress * 100)}%`}
            labelSize={13}
            labelStyle={styles.percent}
          />
          {(redeemed || unlocked) && (
            <View style={styles.ringIcon} pointerEvents="none">
              <Ionicons name={redeemed ? 'checkmark' : 'gift'} size={20} color={color.text} />
            </View>
          )}
        </View>

        <View style={styles.cardText}>
          <Text style={type.heading} numberOfLines={2}>{name}</Text>
          <Text style={type.label}>
            {redeemed
              ? `${cost.toLocaleString()} XP · Redeemed`
              : `${Math.min(currentXP, cost).toLocaleString()}/${cost.toLocaleString()} XP`}
          </Text>
          {!redeemed && !unlocked && <Text style={type.label}>{(cost - currentXP).toLocaleString()} XP to go</Text>}
        </View>

        <IconButton icon="create-outline" label={`Edit ${name}`} onPress={() => onEdit(reward)} />
        <IconButton icon="trash-outline" label={`Delete ${name}`} tint={color.danger} onPress={() => onDelete(reward)} />
      </View>

      {ready && <HomeButton variant="primary" icon="gift" label="Redeem" accessibilityLabel={`Redeem ${name}`} onPress={() => onRedeem(reward)} />}
    </View>
  );
}

function Popup({ visible, badge, title, onClose, children }) {
  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={onClose}>
      <View style={ms.overlay}>
        <View style={ms.card}>
          <View style={[ms.header, styles.popupHeader]}>
            <View style={ms.headerLeft}>
              {badge && (
                <View style={ms.badge}>
                  <Text style={ms.badgeText}>{badge}</Text>
                </View>
              )}
              <Text style={ms.title}>{title}</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={ms.closeBtn} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close">
              <Ionicons name="close" size={20} color={M.INK} />
            </TouchableOpacity>
          </View>
          <View style={styles.popupBody}>{children}</View>
        </View>
      </View>
    </Modal>
  );
}

// Create and Edit share this form
function RewardForm({ visible, badge, title, saveLabel, name, onChangeName, xp, onChangeXP, saving, onSave, onClose }) {
  return (
    <Popup visible={visible} badge={badge} title={title} onClose={onClose}>
      <View>
        <Text style={ms.fieldLabel}>REWARD NAME</Text>
        <TextInput
          style={ms.textInput}
          placeholder="e.g. New Shoes"
          placeholderTextColor={M.PLACEHOLDER}
          value={name}
          onChangeText={onChangeName}
        />
      </View>
      <View>
        <Text style={ms.fieldLabel}>XP REQUIRED</Text>
        <DoneInput
          style={ms.textInput}
          placeholder="e.g. 500"
          placeholderTextColor={M.PLACEHOLDER}
          keyboardType="number-pad"
          value={xp}
          onChangeText={onChangeXP}
        />
      </View>
      <TouchableOpacity
        style={[ms.saveButton, saving && ms.saveButtonDisabled]}
        onPress={onSave}
        disabled={saving}
        activeOpacity={0.85}
        accessibilityRole="button"
      >
        {saving ? <ActivityIndicator color={M.WHITE} size="small" /> : <Text style={ms.saveButtonText}>{saveLabel}</Text>}
      </TouchableOpacity>
    </Popup>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: color.bg },
  loading: { flex: 1 },
  content: { paddingHorizontal: space(4), gap: space(3) },
  pressed: { opacity: 0.6 },
  centred: { textAlign: 'center' },

  header: { gap: space(3) },
  logo: { marginBottom: 0 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space(3) },
  title: { ...type.display, fontSize: 28, lineHeight: 34, flexShrink: 1 },
  xp: { flexDirection: 'row', alignItems: 'center', gap: space(1) },
  info: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: space(2), minHeight: 32 },
  empty: { alignItems: 'center', gap: space(2), paddingVertical: space(8) },

  card: { gap: space(4) },
  redeemed: { opacity: 0.6 },
  cardRow: { flexDirection: 'row', alignItems: 'center', gap: space(2) },
  cardText: { flex: 1, gap: 2, marginLeft: space(1) },
  percent: { fontWeight: '700' },
  ringIcon: { position: 'absolute', width: 52, height: 52, alignItems: 'center', justifyContent: 'center' },

  popupHeader: { marginBottom: space(4) },
  popupBody: { gap: space(4) },
  infoBody: { ...type.body, color: M.INK, lineHeight: 22 },
});
