import { color } from '../homeDesign';

// This week's Cardio, Steps and Workouts — used by the Weekly Plan card and its XP reward
export default function getWeekGoals(profile, totals) {
  return [
    { label: 'Cardio', unit: 'minutes', value: totals.cardio, goal: profile.cardioGoal, tint: color.cardio },
    { label: 'Steps', unit: 'Keep Moving!', value: totals.steps, goal: (profile.stepGoal || 0) * 7, tint: color.steps }, // stepGoal is daily
    { label: 'Workouts', unit: 'sessions', value: totals.workouts, goal: profile.workoutSessionsGoal, tint: color.workout },
  ];
}

// Every goal that's set has been reached (no goals set → not complete)
export const isWeekComplete = (goals) => {
  const set = goals.filter((g) => g.goal > 0);
  return set.length > 0 && set.every((g) => g.value >= g.goal);
};

// Left out of the plan (no goal) → nothing to do, so the bar shows full and N/A
export const isLeftOut = ({ goal }) => !(goal > 0);
