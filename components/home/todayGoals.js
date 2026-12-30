import { color } from '../homeDesign';
import { getProgram } from '../../utils/program';

// Everything needed today is done. A rest day (no workout or cardio planned) is never "complete",
// except when only steps are followed: the steps goal is then the whole plan.
export const isTodayPlanComplete = (profile, plan, goals) => {
  const program = getProgram(profile);
  const planned = !program.workouts && !program.cardio
    ? goals.some((g) => g.needed)
    : (plan?.workout ?? plan?.type === 'Workout') || Number(plan?.cardio) > 0;
  return planned && goals.every((g) => !g.needed || g.progress >= 1);
};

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

  // Left out of the program (no weekly goal) → nothing to do, so the bar shows complete and says N/A
  const cardioOut = !cardioGoal && !(profile.cardioGoal > 0);
  const stepsOut = !(stepsGoal > 0);
  const workoutsOut = !workoutToday && !(profile.workoutSessionsGoal > 0);

  // Nothing planned at all is a rest day; otherwise the missing one is just "Not today"
  const offLabel = !workoutToday && !cardioGoal ? 'Rest day' : 'Not today';

  const goal = ({ title, icon, tint, done, target, unit = '', met = false, out = false }) => {
    const progress = met || out ? 1 : target ? Math.min(done / target, 1) : 0;
    const off = !met && !out && !target;
    return {
      title,
      icon: met || out ? 'checkmark-circle' : icon,
      color: tint,
      progress,
      off,
      out, // N/A
      hit: target > 0 && done >= target, // today's own target reached → success popup (utils/targetHits.js)
      needed: met || target > 0, // counts towards completing the day
      value: met ? '✓' : out ? 'N/A' : off ? offLabel : `${done}/${target}`,
      // The same, split over two lines for the tiles on the card
      tile: {
        icon,
        big: met ? 'Done' : out ? 'N/A' : off ? '–' : String(done),
        small: met ? 'this week' : out ? ' ' : off ? offLabel : `of ${target}${unit}`,
      },
    };
  };

  return [
    goal({ title: 'Steps', icon: 'footsteps', tint: color.steps, done: today.steps, target: stepsGoal, out: stepsOut }),
    goal({ title: 'Cardio', icon: 'heart', tint: color.cardio, done: today.cardio, target: cardioGoal, unit: ' min', met: cardioMet, out: cardioOut }),
    goal({ title: 'Workout', icon: 'barbell', tint: color.workout, done: today.workouts > 0 ? 1 : 0, target: workoutToday ? 1 : 0, met: workoutsMet, out: workoutsOut }),
  ];
}
