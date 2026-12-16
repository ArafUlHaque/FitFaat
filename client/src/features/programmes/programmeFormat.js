// Labels, checks and schedule edits for the Programmes pages (requirement 4.7).
// Plain functions with no React and no network, so they are easy to test
// (client/test/programmeFormat.test.js). The keys and limits match the server's
// (server/src/modules/programmes/programme.constants.js and programme.validation.js).

// ---------- Quiz answers ----------

export const QUIZ_STEPS = 5;

export const GOALS = [
  { value: "build_muscle", label: "Build muscle" },
  { value: "lose_fat", label: "Lose fat" },
  { value: "get_stronger", label: "Get stronger" },
  { value: "general_fitness", label: "Stay active" },
];

export const LEVELS = [
  { value: "beginner", label: "Beginner", hint: "New, or under 6 months" },
  { value: "intermediate", label: "Intermediate", hint: "6 months to 2 years" },
  { value: "advanced", label: "Advanced", hint: "2+ years, structured" },
];

// Bodyweight is always available, so it isn't an item: "Bodyweight only" means none of these.
export const EQUIPMENT = [
  { value: "barbell", label: "Barbell" },
  { value: "dumbbells", label: "Dumbbells" },
  { value: "bench", label: "Bench" },
  { value: "pullup_bar", label: "Pull-up bar" },
  { value: "cable_machine", label: "Cable machine" },
  { value: "kettlebell", label: "Kettlebell" },
  { value: "resistance_band", label: "Resistance band" },
];

// The shortest template takes about 30 min, so 20 min leads to "no template fits",
// which explains the limit (requirement 4.7). The server accepts 15 to 180.
export const SESSION_LENGTHS = [20, 30, 40, 50, 60, 75, 90, 120];

export const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const WEEKDAY_NAMES = {
  mon: "Monday",
  tue: "Tuesday",
  wed: "Wednesday",
  thu: "Thursday",
  fri: "Friday",
  sat: "Saturday",
  sun: "Sunday",
};

export const dayName = (weekday) => WEEKDAY_NAMES[weekday];
export const dayShort = (weekday) => WEEKDAY_NAMES[weekday].slice(0, 3); // "Mon"
export const dayLetter = (weekday) => WEEKDAY_NAMES[weekday][0]; // "M"

const labelOf = (list, value) => list.find((item) => item.value === value)?.label ?? value;
export const goalLabel = (value) => labelOf(GOALS, value);
export const levelLabel = (value) => labelOf(LEVELS, value);

export function emptyAnswers() {
  return { goal: null, trainingDays: [], experience: null, equipment: [], bodyweightOnly: false, sessionMinutes: null };
}

// Can the user press Continue on this quiz step (1 to 5)?
export function isStepComplete(step, answers) {
  switch (step) {
    case 1:
      return Boolean(answers.goal);
    case 2:
      return answers.trainingDays.length > 0;
    case 3:
      return Boolean(answers.experience);
    case 4:
      return answers.bodyweightOnly || answers.equipment.length > 0;
    case 5:
      return Boolean(answers.sessionMinutes);
    default:
      return false;
  }
}

// Turn a day on or off, keeping the list Monday first.
export function toggleDay(days, weekday) {
  const next = days.includes(weekday) ? days.filter((d) => d !== weekday) : [...days, weekday];
  return WEEKDAYS.filter((d) => next.includes(d));
}

// The equipment chips: an item, "Full gym" (every item) or "Bodyweight only" (none).
// Returns the new { equipment, bodyweightOnly }.
export function toggleEquipment(answers, choice) {
  const all = EQUIPMENT.map((e) => e.value);
  if (choice === "bodyweight") return { equipment: [], bodyweightOnly: !answers.bodyweightOnly };
  if (choice === "full_gym") {
    return { equipment: isFullGym(answers.equipment) ? [] : all, bodyweightOnly: false };
  }
  const has = answers.equipment.includes(choice);
  const next = has ? answers.equipment.filter((e) => e !== choice) : [...answers.equipment, choice];
  return { equipment: all.filter((e) => next.includes(e)), bodyweightOnly: false };
}

export const isFullGym = (equipment) => EQUIPMENT.every((e) => equipment.includes(e.value));

// The body of POST /programmes/generate, and "answers" when saving.
export function toApiAnswers(answers) {
  return {
    goal: answers.goal,
    experience: answers.experience,
    equipment: answers.equipment,
    trainingDays: answers.trainingDays,
    sessionMinutes: answers.sessionMinutes,
  };
}

// ["mon", "wed", "fri"] → "Mon · Wed · Fri"
export const formatDays = (days) => days.map(dayShort).join(" · ");

export function plural(count, word, plural = `${word}s`) {
  return `${count} ${count === 1 ? word : plural}`;
}

// "Mon · Wed · Fri · 3 days a week" under the day toggles.
export function daysSummary(days) {
  if (!days.length) return "No days picked yet";
  return `${formatDays(days)} · ${plural(days.length, "day")} a week`;
}

export function equipmentSummary(equipment) {
  if (!equipment.length) return "Bodyweight only";
  if (isFullGym(equipment)) return "Full gym";
  const labels = equipment.map((value) => labelOf(EQUIPMENT, value));
  return labels.length <= 2 ? labels.join(" and ") : `${labels.slice(0, 2).join(", ")} +${labels.length - 2}`;
}

// The small pills that repeat the answers: Build muscle, Mon · Wed · Fri, Beginner, Full gym, 45 min.
// Works for quiz answers and for a saved programme's answers (which may only have daysPerWeek).
export function answerPills(answers) {
  const days = answers.trainingDays?.length ? formatDays(answers.trainingDays) : `${plural(answers.daysPerWeek, "day")} a week`;
  return [
    goalLabel(answers.goal),
    days,
    levelLabel(answers.experience),
    equipmentSummary(answers.equipment ?? []),
    `${answers.sessionMinutes} min`,
  ];
}

// ---------- Matching templates ----------

// The Template Card's 5 segments: one per 20 points of the server's score out of 100.
export function matchSegments(score) {
  return Math.min(5, Math.max(1, Math.round(score / 20)));
}

// ---------- Exercises and days ----------

export const MAX_EXERCISES_PER_DAY = 12;
export const MAX_SETS = 10;
export const MAX_REPS_LENGTH = 20;
export const REST_CHOICES = [0, 30, 45, 60, 90, 120, 150, 180, 240, 300];
export const NEW_EXERCISE_PLAN = { sets: 3, reps: "8-12", restSeconds: 90 };

// Movement patterns from the templates, shown as the row's muscle pill.
const PATTERN_LABELS = {
  squat: "Legs",
  lunge: "Legs",
  hinge: "Hips",
  deadlift: "Back",
  horizontal_push: "Chest",
  vertical_push: "Shoulders",
  horizontal_pull: "Back",
  vertical_pull: "Back",
  biceps: "Biceps",
  triceps: "Triceps",
  lateral_raise: "Shoulders",
  calves: "Calves",
  core: "Core",
  conditioning: "Cardio",
};

// An exercise the user added has no pattern.
export const patternLabel = (pattern) => PATTERN_LABELS[pattern] ?? "Added";

export function formatRest(seconds) {
  if (seconds === 0) return "No rest";
  if (seconds < 120 || seconds % 60 !== 0) return `${seconds} s rest`;
  return `${seconds / 60} min rest`;
}

// "3 × 8-10 · 90 s rest"
export const formatPlan = (exercise) => `${exercise.sets} × ${exercise.reps} · ${formatRest(exercise.restSeconds)}`;

// Same estimate as the server (programme.rules.js → estimateDayMinutes): a 5-minute
// warm-up, then 45 s of work plus the rest for every set, rounded up to 5 minutes.
export function estimateDayMinutes(exercises) {
  const seconds = exercises.reduce((total, e) => total + e.sets * (45 + e.restSeconds), 5 * 60);
  return Math.ceil(seconds / 60 / 5) * 5;
}

// Check the Edit exercise form. Inputs arrive as text from the form.
// Returns { errors, value }; errors is empty when everything is fine.
export function checkExerciseEdit({ sets, reps, restSeconds }) {
  const errors = {};
  const setsNumber = Number(sets);
  if (!/^\d+$/.test(String(sets).trim()) || setsNumber < 1 || setsNumber > MAX_SETS) {
    errors.sets = `Sets must be a whole number from 1 to ${MAX_SETS}.`;
  }
  const repsText = String(reps ?? "").trim();
  if (!repsText) errors.reps = 'Enter the reps, for example "8-10" or "30s".';
  else if (repsText.length > MAX_REPS_LENGTH) errors.reps = `Reps can be up to ${MAX_REPS_LENGTH} characters.`;

  const rest = Number(restSeconds);
  if (!REST_CHOICES.includes(rest)) errors.restSeconds = "Pick a rest time from the list.";

  return { errors, value: { sets: setsNumber, reps: repsText, restSeconds: rest } };
}

// ---------- Editing the proposed schedule ----------
// Each function returns a new schedule and leaves the old one unchanged, so React sees the change.
// A schedule is [{ weekday, title, exercises: [{ pattern, exerciseId, name, sets, reps, restSeconds, alternatives }] }].

function changeDay(schedule, weekday, change) {
  return schedule.map((day) => (day.weekday === weekday ? { ...day, exercises: change(day.exercises) } : day));
}

// Swap an exercise for one of its alternatives; the old one becomes an alternative.
export function swapExercise(schedule, weekday, index, alternativeId) {
  return changeDay(schedule, weekday, (exercises) =>
    exercises.map((exercise, i) => {
      if (i !== index) return exercise;
      const chosen = exercise.alternatives.find((a) => a.exerciseId === alternativeId);
      if (!chosen) return exercise;
      const others = exercise.alternatives.filter((a) => a.exerciseId !== alternativeId);
      return {
        ...exercise,
        exerciseId: chosen.exerciseId,
        name: chosen.name,
        alternatives: [{ exerciseId: exercise.exerciseId, name: exercise.name }, ...others],
      };
    }),
  );
}

export function removeExercise(schedule, weekday, index) {
  return changeDay(schedule, weekday, (exercises) => exercises.filter((_, i) => i !== index));
}

// `exercise` is a library result: { id, name }.
export function addExercise(schedule, weekday, exercise) {
  return changeDay(schedule, weekday, (exercises) => [
    ...exercises,
    { exerciseId: exercise.id, name: exercise.name, ...NEW_EXERCISE_PLAN, alternatives: [] },
  ]);
}

export function updateExercise(schedule, weekday, index, changes) {
  return changeDay(schedule, weekday, (exercises) =>
    exercises.map((exercise, i) => (i === index ? { ...exercise, ...changes } : exercise)),
  );
}

// Move a whole training day to another weekday, keeping the days Monday first.
export function moveDay(schedule, from, to) {
  return schedule
    .map((day) => (day.weekday === from ? { ...day, weekday: to } : day))
    .sort((a, b) => WEEKDAYS.indexOf(a.weekday) - WEEKDAYS.indexOf(b.weekday));
}

// The user's training days that have no session yet: where a day can be moved.
// Without chosen training days (a custom programme) every weekday is open.
export function freeWeekdays(schedule, trainingDays = WEEKDAYS) {
  const used = new Set(schedule.map((day) => day.weekday));
  return trainingDays.filter((d) => !used.has(d));
}

// ---------- Custom programmes (built by the user, no quiz) ----------

export const isCustom = (programme) => programme.source === "custom";

// The minutes to show for a programme day: the session length from the quiz, or for
// a custom programme (no quiz answers) the estimate from the day's exercises.
export const dayMinutes = (programme, day) => programme.answers?.sessionMinutes ?? estimateDayMinutes(day.exercises);

export const MAX_DAY_TITLE = 40;
const DAY_LETTERS = ["A", "B", "C", "D", "E", "F", "G"];

// A new custom programme: one empty day per chosen weekday, called Day A, Day B, ...
export function newCustomProgramme(name, weekdays) {
  return {
    name: name.trim(),
    schedule: weekdays.map((weekday, i) => ({ weekday, title: `Day ${DAY_LETTERS[i]}`, exercises: [] })),
  };
}

// Check the setup form: a name and at least one day. Returns { name?, days? } messages.
export function checkCustomSetup({ name, days }) {
  const errors = {};
  const trimmed = name.trim();
  if (!trimmed) errors.name = "Give your programme a name.";
  else if (trimmed.length > 60) errors.name = "The name can be up to 60 characters.";
  if (!days.length) errors.days = "Pick at least one day to train.";
  return errors;
}

// The first "Day X" title the schedule isn't using yet.
export function nextDayTitle(schedule) {
  const used = new Set(schedule.map((day) => day.title));
  const letter = DAY_LETTERS.find((l) => !used.has(`Day ${l}`));
  return letter ? `Day ${letter}` : `Day ${schedule.length + 1}`;
}

// Add an empty training day on a rest day, keeping the days Monday first.
export function addDay(schedule, weekday) {
  if (schedule.some((day) => day.weekday === weekday)) return schedule;
  return [...schedule, { weekday, title: nextDayTitle(schedule), exercises: [] }].sort(
    (a, b) => WEEKDAYS.indexOf(a.weekday) - WEEKDAYS.indexOf(b.weekday),
  );
}

export const removeDay = (schedule, weekday) => schedule.filter((day) => day.weekday !== weekday);

export const renameDay = (schedule, weekday, title) =>
  schedule.map((day) => (day.weekday === weekday ? { ...day, title } : day));

// Check a day's new name. Returns the message, or null when it's fine.
export function checkDayTitle(text) {
  const trimmed = text.trim();
  if (!trimmed) return "Give the day a name, for example \"Legs\".";
  if (trimmed.length > MAX_DAY_TITLE) return `The name can be up to ${MAX_DAY_TITLE} characters.`;
  return null;
}

// The server needs at least one exercise on every day. Returns a message about the
// first empty day, or null when every day has exercises.
export function emptyDayProblem(schedule) {
  const day = schedule.find((d) => d.exercises.length === 0);
  return day ? `${dayName(day.weekday)} (${day.title}) has no exercises yet. Add at least one, or remove the day.` : null;
}

// ---------- Saving ----------

// A match from POST /generate becomes the proposal the user edits.
export function proposalFromMatch(match) {
  return {
    templateKey: match.templateKey,
    name: match.name,
    reasons: match.reasons,
    schedule: structuredClone(match.schedule),
  };
}

// A schedule as the API takes it. Alternatives are only for swapping here, so they aren't sent.
export function toScheduleBody(schedule) {
  return schedule.map((day) => ({
    weekday: day.weekday,
    title: day.title,
    exercises: day.exercises.map(({ pattern, exerciseId, name, sets, reps, restSeconds }) => ({
      ...(pattern ? { pattern } : {}),
      exerciseId,
      name,
      sets,
      reps,
      restSeconds,
    })),
  }));
}

// The body of POST /programmes.
export function toSaveBody(proposal, answers) {
  return {
    templateKey: proposal.templateKey,
    name: proposal.name.trim(),
    answers: toApiAnswers(answers),
    schedule: toScheduleBody(proposal.schedule),
  };
}

// The body of POST /programmes/custom.
export const toCustomBody = (proposal) => ({ name: proposal.name.trim(), schedule: toScheduleBody(proposal.schedule) });

// The body of PATCH /programmes/:id after editing a saved programme.
export function toUpdateBody(edit) {
  return { name: edit.name.trim(), schedule: toScheduleBody(edit.schedule) };
}

// A saved programme's name and schedule, copied so edits don't touch the loaded data.
export const editableCopy = (programme) => ({
  name: programme.name,
  schedule: structuredClone(programme.schedule),
});

// The server's per-field errors ("schedule[0].exercises[2].reps": "...") sorted for the page:
// byExercise is keyed "mon:2" so the row can show its message; other holds the rest.
export function saveErrors(details, schedule) {
  const byExercise = {};
  const other = [];
  for (const [field, message] of Object.entries(details ?? {})) {
    const match = /^schedule\[(\d+)\]\.exercises\[(\d+)\]/.exec(field);
    const day = match && schedule[Number(match[1])];
    if (day) byExercise[`${day.weekday}:${match[2]}`] ??= message;
    else other.push(message);
  }
  return { byExercise, other };
}

// "2026-12-12T09:30:00.000Z" → "12 Dec 2026"
export function formatSavedDate(iso) {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

// After "Use in Workouts": the chosen programme first, the way the server now lists them.
export const makeCurrent = (list, programme) => [programme, ...(list ?? []).filter((p) => p.id !== programme.id)];

// The day to show first: today if it's a programme day, otherwise the next one.
export function firstDayToShow(schedule, todayKey) {
  const start = WEEKDAYS.indexOf(todayKey);
  for (let offset = 0; offset < 7; offset += 1) {
    const day = schedule.find((d) => d.weekday === WEEKDAYS[(start + offset) % 7]);
    if (day) return day.weekday;
  }
  return schedule[0]?.weekday;
}
