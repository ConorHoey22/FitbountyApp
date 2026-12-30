import { useSyncExternalStore } from 'react';

// The new level waiting to be celebrated (null = none). Set by awardXP (lib/rewards.js), shown
// by components/LevelUpPopup.js on whichever screen is open.

let level = null;
const listeners = new Set();

const set = (value) => {
  level = value;
  listeners.forEach((listener) => listener());
};

export const levelReached = (newLevel) => set(Math.max(newLevel, level ?? 0));
export const clearLevelUp = () => set(null);

const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const useLevelUp = () => useSyncExternalStore(subscribe, () => level);
