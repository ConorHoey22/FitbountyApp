
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getTodayNutritionFromHealth } from './appleHealth';
import { oneDecimal } from './oneDecimal';

const MACROS_KEY = 'todayMacros';
const MACROS_DATE_KEY = 'todayMacrosDate';
const HEALTH_ADDED_KEY = 'todayHealthMacrosAdded'; // { date, macros } — Health amounts already added today

export const getLocalDateKey = (date = new Date()) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
};

// Several places can ask at the same moment, so a check already running is shared —
// both then show the same totals.
let macrosCheck = null;
export const checkAndResetDailyMacros = async ({
  setCaloriesConsumed,
  setProteinConsumed,
  setCarbohydratesConsumed,
  setFatsConsumed,
}) => {
  if (!macrosCheck) macrosCheck = loadTodayMacros().finally(() => { macrosCheck = null; });
  const macros = await macrosCheck;

  setCaloriesConsumed(Number(macros.calories) || 0);
  setProteinConsumed(Number(macros.protein) || 0);
  setCarbohydratesConsumed(Number(macros.carbohydrates) || 0);
  setFatsConsumed(Number(macros.fats) || 0);
};

const loadTodayMacros = async () => {
  const today = getLocalDateKey();

  const [savedDate, savedMacros] = await Promise.all([
    AsyncStorage.getItem(MACROS_DATE_KEY),
    AsyncStorage.getItem(MACROS_KEY),
  ]);

  let macros;
  if (savedDate !== today) {
    // New day — start from 0 (Apple Health food, if any, is added below)
    macros = {
      calories: 0,
      protein: 0,
      carbohydrates: 0,
      fats: 0,
    };

    await AsyncStorage.multiSet([
      [MACROS_KEY, JSON.stringify(macros)],
      [MACROS_DATE_KEY, today],
    ]);
  } else {
    macros = savedMacros ? JSON.parse(savedMacros) : {};
  }

  // Apple Health (e.g. food logged in MyFitnessPal) is ADDED on top of FitBounty's
  // total — FitBounty's total stays the master. Only what's new in Health since the last
  // check is added (HEALTH_ADDED_KEY remembers how much has already gone in today), so
  // nothing is counted twice. If something is deleted in MyFitnessPal, it comes off again.
  try {
    const health = await getTodayNutritionFromHealth();
    if (health) {
      const savedAdded = JSON.parse((await AsyncStorage.getItem(HEALTH_ADDED_KEY)) || 'null');
      const added = savedAdded?.date === today ? savedAdded.macros : {};
      let changed = false;
      for (const key of ['calories', 'protein', 'carbohydrates', 'fats']) {
        const delta = (health[key] || 0) - (Number(added[key]) || 0);
        if (delta !== 0) {
          macros[key] = Math.max(0, oneDecimal((Number(macros[key]) || 0) + delta));
          added[key] = health[key] || 0;
          changed = true;
        }
      }
      if (changed) {
        await AsyncStorage.multiSet([
          [MACROS_KEY, JSON.stringify(macros)],
          [HEALTH_ADDED_KEY, JSON.stringify({ date: today, macros: added })],
        ]);
      }
    }
  } catch (err) {
    console.error('Apple Health nutrition sync failed:', err.message);
  }

  return macros;
};

// The food totals saved for a day, or null if what's saved is from another day
export const getSavedMacros = async (dateKey) => {
  const [savedDate, saved] = await Promise.all([AsyncStorage.getItem(MACROS_DATE_KEY), AsyncStorage.getItem(MACROS_KEY)]);
  return savedDate === dateKey && saved ? JSON.parse(saved) : null;
};

// Override today's totals (Add Food → "Set total"). Whatever is in Apple Health right now
// (e.g. MyFitnessPal) is marked as already counted, so only food logged in Health AFTER
// this is added on top — the totals stay exactly what was entered.
export const setTodayMacrosTotals = async (totals) => {
  const today = getLocalDateKey();
  const macros = {
    calories: Math.max(0, Number(totals.calories) || 0),
    protein: Math.max(0, Number(totals.protein) || 0),
    carbohydrates: Math.max(0, Number(totals.carbohydrates) || 0),
    fats: Math.max(0, Number(totals.fats) || 0),
  };

  const entries = [
    [MACROS_KEY, JSON.stringify(macros)],
    [MACROS_DATE_KEY, today],
  ];
  try {
    const health = await getTodayNutritionFromHealth();
    if (health) entries.push([HEALTH_ADDED_KEY, JSON.stringify({ date: today, macros: health })]);
  } catch (err) {
    console.error('Apple Health read failed while setting totals:', err.message);
  }

  await AsyncStorage.multiSet(entries);
  return macros;
};
