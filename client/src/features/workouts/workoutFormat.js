// Formatting and small calculations for the Workouts pages.
// Plain functions with no React and no network, so they are easy to test
// (client/test/workoutFormat.test.js). The limits match the server's
// (server/src/modules/workouts/workout.rules.js).

export const MAX_WEIGHT_KG = 500;
export const WEIGHT_STEP_KG = 0.25;
export const MAX_REPS = 100;
export const MAX_SETS = 20;
export const DEFAULT_REST_SECONDS = 90; // until the user picks a rest time, for exercises with no plan
export const REST_CHOICES = [30, 45, 60, 90, 120, 150, 180, 240, 300]; // the rest timer's picker
export const EFFORTS = [
  { value: "easy", label: "Easy" },
  { value: "good", label: "Good" },
  { value: "hard", label: "Hard" },
];

// Date.getDay() counts from Sunday; programmes use these keys.
const WEEKDAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

// ---------- Dates ("YYYY-MM-DD", the user's own calendar date) ----------

export function todayISO(now = new Date()) {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

export const weekdayKey = (now = new Date()) => WEEKDAY_KEYS[now.getDay()];

// "2026-12-07" → "Tue 7 Dec", as in the Figma tables. Read as a calendar date,
// so the user's timezone can't move it to the day before.
export function formatDate(iso) {
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  const weekday = date.toLocaleDateString("en-GB", { weekday: "short" });
  const dayMonth = date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  return `${weekday} ${dayMonth}`;
}

// ---------- Numbers ----------

// 12600 → "12,600 kg"; 62.5 → "62.5 kg".
export const formatKg = (kg) => `${kg.toLocaleString("en-GB", { maximumFractionDigits: 2 })} kg`;

// 47 → "47 min"; 100 → "1 h 40 min"; 120 → "2 h".
export function formatMinutes(minutes) {
  if (!minutes) return "0 min";
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${rest} min`;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

// Seconds on a clock: 72 → "1:12"; 1450 → "24:10"; 3725 → "1:02:05".
export function formatClock(totalSeconds) {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = String(seconds % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

export const plural = (count, word, many = `${word}s`) => `${count} ${count === 1 ? word : many}`;

// ---------- Sets ----------

// The text in a weight or reps box → a number for the server, or null when empty.
// Returns NaN for text that isn't a number, so validation can report it.
export function parseNumber(text) {
  const trimmed = String(text ?? "").trim();
  if (trimmed === "") return null;
  return /^-?\d+(\.\d+)?$/.test(trimmed) ? Number(trimmed) : Number.NaN;
}

// Field errors for a set's values, in the same words as the server.
// With `forDone`, the empty fields a ticked set needs are reported too.
export function checkSet({ weightKg, reps, effort }, { forDone = false } = {}) {
  const errors = {};
  if (Number.isNaN(weightKg) || (weightKg !== null && (weightKg < 0 || weightKg > MAX_WEIGHT_KG))) {
    errors.weightKg = `Weight can't be below 0 kg or above ${MAX_WEIGHT_KG} kg.`;
  } else if (weightKg !== null && !Number.isInteger(weightKg / WEIGHT_STEP_KG)) {
    errors.weightKg = `Weight goes in steps of ${WEIGHT_STEP_KG} kg.`;
  } else if (forDone && weightKg === null) {
    errors.weightKg = "Enter the weight in kg (0 for bodyweight).";
  }

  if (Number.isNaN(reps) || (reps !== null && (!Number.isInteger(reps) || reps < 1 || reps > MAX_REPS))) {
    errors.reps = `Reps must be a whole number from 1 to ${MAX_REPS}.`;
  } else if (forDone && reps === null) {
    errors.reps = "Enter the number of reps.";
  }

  if (forDone && !effort) errors.effort = "Choose how hard it felt: Easy, Good or Hard.";
  return errors;
}

// The banner under the set table: "Set 3 can't be ticked yet. Weight can't be below 0 kg. ..."
export function setErrorMessage(setNumber, errors, { ticking = true } = {}) {
  // The server's messages have no full stop; ours do.
  const reasons = Object.values(errors)
    .map((reason) => (/[.!?]$/.test(reason) ? reason : `${reason}.`))
    .join(" ");
  return ticking ? `Set ${setNumber} can't be ticked yet. ${reasons}` : `Set ${setNumber} wasn't saved. ${reasons}`;
}

// "Last time" for one row: { weightKg: 60, reps: 8 } → "60 × 8".
export const lastTimeLabel = (set) => (set ? `${set.weightKg} × ${set.reps}` : "–");

// Done sets in one line, for the comparison table:
//   all the same     → "3 × 8 @ 60 kg"
//   same weight      → "8, 7, 8 @ 62.5 kg"
//   different weights → "8 @ 60 kg, 6 @ 65 kg"
export function describeSets(sets) {
  if (!sets?.length) return "–";
  const sameWeight = sets.every((s) => s.weightKg === sets[0].weightKg);
  if (!sameWeight) return sets.map((s) => `${s.reps} @ ${formatKg(s.weightKg)}`).join(", ");
  const sameReps = sets.every((s) => s.reps === sets[0].reps);
  const reps = sameReps ? `${sets.length} × ${sets[0].reps}` : sets.map((s) => s.reps).join(", ");
  return `${reps} @ ${formatKg(sets[0].weightKg)}`;
}

// "Plan: 3 sets × 8–10 reps · rest 90 s". Null for exercises added by hand.
export function planLabel(plan) {
  if (!plan) return null;
  return `Plan: ${plural(plan.sets, "set")} × ${plan.reps.replace("-", "–")} reps · rest ${plan.restSeconds} s`;
}

export const setsDone = (exercise) => exercise.sets.filter((s) => s.done).length;

// The exercise to show when a session opens: the first one with sets left to do.
export function firstUnfinished(exercises) {
  return exercises.find((e) => setsDone(e) < e.sets.length) ?? exercises[0] ?? null;
}

// The next set to do after the one just ticked, for "Next: set 3 of bench press".
// Looks through the current exercise first, then the ones after it.
export function nextSetLabel(exercises, currentId) {
  const start = Math.max(0, exercises.findIndex((e) => e.id === currentId));
  const ordered = [...exercises.slice(start), ...exercises.slice(0, start)];
  for (const exercise of ordered) {
    const index = exercise.sets.findIndex((s) => !s.done);
    if (index !== -1) return `Next: set ${index + 1} of ${exercise.name.toLowerCase()}`;
  }
  return "All sets done. Finish when you're ready.";
}

// ---------- Timers ----------

// The rest timer runs from the most recently ticked set, so it survives a refresh.
// How long to rest after a set of this exercise. `choices` holds the times the user
// picked, by library exercise id ({ 192: 120 }); then the programme's plan; then 90 s.
export function restSecondsFor(exercise, choices = {}) {
  return choices[exercise.exerciseId] ?? exercise.plan?.restSeconds ?? DEFAULT_REST_SECONDS;
}

// The picker's options. A programme's rest that isn't one of them (say 75 s) is added,
// so the picker can still show it.
export function restOptions(current) {
  if (REST_CHOICES.includes(current)) return REST_CHOICES;
  return [...REST_CHOICES, current].sort((a, b) => a - b);
}

// 45 → "45 s", 60 → "1 min", 90 → "1 min 30 s".
export function formatRest(seconds) {
  if (seconds < 60) return `${seconds} s`;
  const rest = seconds % 60;
  return `${Math.floor(seconds / 60)} min${rest ? ` ${rest} s` : ""}`;
}

// Returns { completedAt, restSeconds, exerciseId } or null if no set is ticked yet.
export function latestTickedSet(exercises, choices = {}) {
  let latest = null;
  for (const exercise of exercises) {
    for (const set of exercise.sets) {
      if (set.done && set.completedAt && (!latest || set.completedAt > latest.completedAt)) {
        latest = {
          completedAt: set.completedAt,
          restSeconds: restSecondsFor(exercise, choices),
          exerciseId: exercise.id,
        };
      }
    }
  }
  return latest;
}

// Seconds of rest left (may be negative once it's over).
export function restSecondsLeft({ completedAt, restSeconds }, adjustSeconds = 0, now = Date.now()) {
  return restSeconds + adjustSeconds - (now - new Date(completedAt).getTime()) / 1000;
}

// "Up 4%", "Down 3%", "Same" or "First time" (no earlier session of the same name).
export function volumeChangeLabel(percent) {
  if (percent === null || percent === undefined) return "First time";
  if (percent === 0) return "Same";
  return `${percent > 0 ? "Up" : "Down"} ${Math.abs(percent)}%`;
}
