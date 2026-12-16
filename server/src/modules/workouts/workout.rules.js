/*
 * Workout session rules (requirement 4.4)
 * ---------------------------------------
 * Totals
 *   Only ticked ("done") sets count. Volume = weight x reps, added up.
 *
 * Comparing an exercise with last time
 *   "Last time" is the most recent finished session, before this one, that has
 *   at least one done set of the same exercise, whatever that workout was called.
 *   1. Never done before                -> "new"
 *   2. No done sets today               -> "not_done"
 *   3. Heaviest set is heavier/lighter  -> "up"/"down", in kg   (e.g. "+2.5 kg")
 *   4. Same heaviest weight             -> compare total reps   (e.g. "-4 reps")
 *   5. Same weight and same total reps  -> "same"
 *
 * Volume vs last time
 *   Compared with the last finished session of the same name (e.g. the last
 *   "Push day"), as a whole percentage. Null when there is none to compare.
 *
 * Time
 *   A session is timed from Start (or Reopen) to Finish, in whole minutes,
 *   at least 1 and at most MAX_DURATION_MINUTES. The user can correct it later.
 *
 * All functions here are pure (no database, no network) so they are easy to test.
 */

export const STATUSES = ["in_progress", "completed"];
export const EFFORTS = ["easy", "good", "hard"];
export const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

export const MAX_WEIGHT_KG = 500;
export const WEIGHT_STEP_KG = 0.25; // allows 1.25 kg plates
export const MAX_REPS = 100;
export const MAX_EXERCISES = 20;
export const MAX_SETS = 20; // per exercise
export const DEFAULT_SETS = 1; // sets an exercise added by hand starts with (a programme day uses its plan); Add set adds more
export const MAX_DURATION_MINUTES = 600;
export const DEFAULT_NAME = "Workout";

// Weights are multiples of 0.25 and reps are whole, so rounding to 2 decimal
// places only removes floating-point noise (0.1 + 0.2 = 0.30000000000000004).
const round2 = (n) => Math.round(n * 100) / 100;

// ---------- Dates ("YYYY-MM-DD", the user's own calendar date) ----------

export function isValidISODate(raw) {
  if (typeof raw !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return false;
  const [year, month, day] = raw.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

export function todayISO(now = new Date()) {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

// addDays("2026-12-31", 1) -> "2027-01-01"
export function addDays(iso, days) {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

// The Monday-to-Sunday week that contains `iso`.
//   weekRange("2026-12-09") -> { start: "2026-12-07", end: "2026-12-13" }  (a Wednesday)
export function weekRange(iso) {
  const [year, month, day] = iso.split("-").map(Number);
  const sundayIsZero = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  const daysSinceMonday = (sundayIsZero + 6) % 7;
  const start = addDays(iso, -daysSinceMonday);
  return { start, end: addDays(start, 6) };
}

// A session can't be dated in the future. One day ahead is allowed, because a
// user ahead of the server's timezone (Bangladesh is UTC+6) can already be on
// "tomorrow" while the server is still on "today".
export function isFutureDate(iso, now = new Date()) {
  return iso > addDays(todayISO(now), 1); // "YYYY-MM-DD" strings sort like dates
}

// ---------- Sets ----------

// n empty sets, ready to be filled in during the session.
export function emptySets(count) {
  return Array.from({ length: count }, () => ({ weightKg: null, reps: null, effort: null, done: false }));
}

// A set can only be ticked done once it has a weight, reps and an effort.
// Returns field errors; an empty object means the set is complete.
export function checkDoneSet(set) {
  const errors = {};
  if (set.weightKg === null || set.weightKg === undefined) errors.weightKg = "Enter the weight in kg (0 for bodyweight)";
  if (set.reps === null || set.reps === undefined) errors.reps = "Enter the number of reps";
  if (!set.effort) errors.effort = "Choose how hard it felt: Easy, Good or Hard";
  return errors;
}

export const doneSets = (exercise) => exercise.sets.filter((s) => s.done);

export function exerciseVolume(exercise) {
  return round2(doneSets(exercise).reduce((sum, s) => sum + s.weightKg * s.reps, 0));
}

// The numbers shown in the Past sessions table and the finish summary.
export function sessionTotals(session) {
  const sets = session.exercises.flatMap((e) => e.sets);
  return {
    exerciseCount: session.exercises.length,
    setsDone: sets.filter((s) => s.done).length,
    setsTotal: sets.length,
    volumeKg: round2(session.exercises.reduce((sum, e) => sum + exerciseVolume(e), 0)),
  };
}

// ---------- Comparison ----------

const signed = (n) => (n > 0 ? `+${n}` : `−${Math.abs(n)}`); // a real minus sign, as in the design

// today: an exercise in this session. last: the same exercise in the previous
// session that did it, or null if it was never done before.
export function compareExercise(today, last) {
  if (!last) return { status: "new", label: "New" };

  const todaySets = doneSets(today);
  if (!todaySets.length) return { status: "not_done", label: "Not done today" };
  const lastSets = doneSets(last);

  const heaviest = (sets) => Math.max(...sets.map((s) => s.weightKg));
  const kgChange = round2(heaviest(todaySets) - heaviest(lastSets));
  if (kgChange !== 0) {
    return { status: kgChange > 0 ? "up" : "down", label: `${signed(kgChange)} kg`, kgChange };
  }

  const totalReps = (sets) => sets.reduce((sum, s) => sum + s.reps, 0);
  const repsChange = totalReps(todaySets) - totalReps(lastSets);
  if (repsChange === 0) return { status: "same", label: "Same as last time", repsChange };
  return {
    status: repsChange > 0 ? "up" : "down",
    label: `${signed(repsChange)} ${Math.abs(repsChange) === 1 ? "rep" : "reps"}`,
    repsChange,
  };
}

// Whole-number percentage change: (6090, 5860) -> 4. Null if there's nothing to compare.
export function volumeChangePercent(todayKg, lastKg) {
  if (!lastKg) return null;
  return Math.round(((todayKg - lastKg) / lastKg) * 100);
}

// The "Last time" column of the live set table: only the done sets, values only.
export function toLastTime(previousSession, exerciseId) {
  if (!previousSession) return null;
  const exercise = previousSession.exercises.find((e) => e.exerciseId === exerciseId);
  if (!exercise) return null;
  return {
    sessionId: String(previousSession._id),
    date: previousSession.date,
    sets: doneSets(exercise).map(({ weightKg, reps, effort }) => ({ weightKg, reps, effort })),
  };
}

// ---------- Time ----------

// Minutes from `since` to `now`, at least 1 and at most MAX_DURATION_MINUTES.
export function minutesBetween(since, now = new Date()) {
  const minutes = Math.round((now.getTime() - new Date(since).getTime()) / 60000);
  return Math.min(Math.max(minutes, 1), MAX_DURATION_MINUTES);
}
