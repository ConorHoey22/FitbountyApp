// What the user follows, picked in Plan Your Week: { workouts, cardio, steps } (true / false).
// Saving there sets the goals that are left out to exactly 0; a goal that was only skipped in
// setup is null until then, which leaves nothing out.
export const getProgram = (profile) => ({
  workouts: profile?.workoutSessionsGoal !== 0,
  cardio: profile?.cardioGoal !== 0,
  steps: profile?.stepGoal !== 0,
});
