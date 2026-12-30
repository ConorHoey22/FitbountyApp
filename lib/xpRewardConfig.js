// lib/xpRewardConfig.js

export const REWARD_TYPES = {
    workout: { xp: 50 },
    cardio: { xp: 50 },
    steps: { xp: 20 },
    weeklyWorkoutGoalMet: { xp: 150 },
    weeklyCardioGoalMet: { xp: 150 },
    weeklyStepGoalMet: { xp: 150 },
    todayPlan: { xp: 100 },  // Today's Plan complete — once per day (utils/ringRewards.js)
    nutrition: { xp: 100 },  // calorie goal reached — once per day
    weeklyPlan: { xp: 200 }, // Weekly Plan complete — once per week
    weight: { xp: 100 },     // weight logged — once per day (utils/weightLog.js)
    dailyTask: { xp: 10 }, // Mind Dump task ticked off (max DAILY_TASK_XP_LIMIT tasks a day)
  };

  // Mind Dump — only this many ticked tasks a day earn XP (stops endless add-and-tick farming)
  export const DAILY_TASK_XP_LIMIT = 5;
  
  // Uncapped leveling, linear growth — each level costs a flat amount more
  // than the last, so it never snowballs into an unreachable grind.
  const BASE_XP_FOR_LEVEL_2 = 100;
  const XP_INCREASE_PER_LEVEL = 50; // each level costs 50 XP more than the previous level
  
  export const getLevelForXP = (xp) => {
    let level = 1;
    let xpForNext = BASE_XP_FOR_LEVEL_2;
    let xpAccumulated = 0;
  
    while (xp >= xpAccumulated + xpForNext) {
      xpAccumulated += xpForNext;
      level += 1;
      xpForNext += XP_INCREASE_PER_LEVEL;
    }
  
    return level;
  };
  
  // Gives level + progress within that level — matches what XPBar expects
  // (currentXP, levelXP, level)
  export const getLevelProgress = (xp) => {
    let level = 1;
    let xpForNext = BASE_XP_FOR_LEVEL_2;
    let xpAccumulated = 0;
  
    while (xp >= xpAccumulated + xpForNext) {
      xpAccumulated += xpForNext;
      level += 1;
      xpForNext += XP_INCREASE_PER_LEVEL;
    }
  
    return {
      level,
      currentXP: xp - xpAccumulated, // XP earned within this level
      levelXP: xpForNext,            // XP needed to complete this level
    };
  };