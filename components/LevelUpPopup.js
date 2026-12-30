import React, { useEffect, useState } from 'react';
import { Keyboard } from 'react-native';
import XPRewardSuccessModal from './XPRewardSuccessModal';
import { clearLevelUp, useLevelUp } from '../utils/levelUp';

// "You reached Level X!" — in App.js once, so it shows on any screen. Nothing else is needed:
// any XP given with awardXP() that reaches a new level opens it.
export default function LevelUpPopup() {
  const level = useLevelUp();
  const [visible, setVisible] = useState(false);

  // A moment for the screen underneath to finish, e.g. a form closing after saving
  useEffect(() => {
    if (level === null) return undefined;
    const timer = setTimeout(() => {
      Keyboard.dismiss();
      setVisible(true);
    }, 500);
    return () => clearTimeout(timer);
  }, [level]);

  return (
    <XPRewardSuccessModal
      visible={visible}
      level={level}
      onClose={() => {
        setVisible(false);
        clearLevelUp();
      }}
    />
  );
}
