import { color } from '../homeDesign';

// Today's Steps, Cardio and Workout as { title, icon, color, progress, value }.
// Used by the Today's Plan card and its popup.
export default function getTodayGoals(profile, today, week) {
  const { plan } = today;
  const workoutToday = plan?.workout ?? plan?.type === 'Workout'; // older saved plans only have `type`
  const cardioGoal = plan?.cardio || 0;
  const stepsGoal = plan?.steps ? Math.round(plan.steps / 7) : profile.stepGoal || 0;

  // Once the weekly goal is met, today's target is no longer needed
  const cardioMet = profile.cardioGoal > 0 && week.cardio >= profile.cardioGoal;
  const workoutsMet = profile.workoutSessionsGoal > 0 && week.workouts >= profile.workoutSessionsGoal;

  // Nothing planned at all is a rest day; otherwise the missing one is just "Not today"
  const offLabel = !workoutToday && !cardioGoal ? 'Rest day' : 'Not today';

  const goal = ({ title, icon, tint, done, target, met = false }) => {
    const progress = met ? 1 : target ? Math.min(done / target, 1) : 0;
    const off = !met && !target && title !== 'Steps'; // steps always have a goal
    return {
      title,
      icon: met ? 'checkmark-circle' : icon,
      color: progress >= 1 ? color.done : tint,
      progress,
      off,
      value: met ? '✓' : off ? offLabel : `${done}/${target}`,
    };
  };

  return [
    goal({ title: 'Steps', icon: 'footsteps', tint: color.steps, done: today.steps, target: stepsGoal }),
    goal({ title: 'Cardio', icon: 'heart', tint: color.cardio, done: today.cardio, target: cardioGoal, met: cardioMet }),
    goal({ title: 'Workout', icon: 'barbell', tint: color.workout, done: today.workouts > 0 ? 1 : 0, target: workoutToday ? 1 : 0, met: workoutsMet }),
  ];
}
