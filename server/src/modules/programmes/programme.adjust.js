import { EQUIPMENT, WEEKDAYS } from "./programme.constants.js";
import { canUseWith, dayLabel, estimateDayMinutes, joinWithAnd, smallestGap } from "./programme.rules.js";
import { EXERCISE_OPTIONS } from "./templates.data.js";
import { addDays, weekRange } from "../workouts/workout.rules.js";

/*
 * Programme adjustment rules (requirement 4.8)
 * ----------------------------------------------
 * Three kinds of adjustment. Each one looks at the saved programme and returns a
 * PROPOSAL: a list of changes, each with a "why" sentence. Nothing is saved here;
 * the user ticks the changes they want and only those become a new version.
 *
 *   equipment  Some equipment is unavailable. Every exercise that uses it is swapped
 *              for the next exercise of the same movement pattern that works without
 *              it. If none does, the exercise is dropped. Exercises the user added by
 *              hand have no pattern, so we can't tell what they need: they get a note.
 *   time       Less time per session. Each day that is too long is trimmed, one small
 *              step at a time, until it fits:
 *                1. rest above 60 s is cut to 60 s, last exercise first;
 *                2. one set at a time comes off, last exercise first, never below 2;
 *                3. the last exercise is dropped, never the only one.
 *   missed     A session was missed. That day moves to a free weekday, choosing the
 *              one that leaves the most rest between sessions (ties: the soonest
 *              after the missed day). A generated programme prefers the user's own
 *              training days.
 *
 * Every change has a stable id (e.g. "swap:mon:2"), so the server can work out the
 * same proposal again when the user saves and check the ids they accepted.
 *
 * Like programme.rules.js, everything here is pure: no database, no network.
 */

const MIN_REST_SECONDS = 60;
const MIN_SETS = 2;

// "horizontal_push" -> "horizontal push"
const patternLabel = (pattern) => pattern.replaceAll("_", " ");

// ["barbell", "bench"] -> "a barbell and a bench"; dumbbells need no "a".
function withArticles(keys) {
  return joinWithAnd(keys.map((k) => (k === "dumbbells" ? "dumbbells" : `a ${EQUIPMENT[k] || k}`)));
}

const copySchedule = (schedule) =>
  schedule.map((day) => ({
    weekday: day.weekday,
    title: day.title,
    exercises: day.exercises.map((e) => ({
      pattern: e.pattern ?? undefined,
      exerciseId: e.exerciseId,
      name: e.name,
      sets: e.sets,
      reps: e.reps,
      restSeconds: e.restSeconds,
    })),
  }));

const byWeekday = (a, b) => WEEKDAYS.indexOf(a.weekday) - WEEKDAYS.indexOf(b.weekday);

// ---------- Equipment ----------

// The option in EXERCISE_OPTIONS this exercise is, or null if it was added by hand.
function findOption(exercise) {
  return EXERCISE_OPTIONS[exercise.pattern]?.find((o) => o.exerciseId === exercise.exerciseId) ?? null;
}

// The equipment the user has, before this adjustment. A generated programme saved
// it from the quiz. A custom programme never asked, so any equipment counts as
// available except what the user now says is missing.
function equipmentBefore(programme) {
  return programme.source === "custom" ? Object.keys(EQUIPMENT) : (programme.answers?.equipment ?? []);
}

export function proposeEquipment(programme, missing) {
  const available = equipmentBefore(programme).filter((item) => !missing.includes(item));
  const canUse = canUseWith(new Set(available));
  const changes = [];
  const unknown = new Set();

  for (const day of programme.schedule) {
    day.exercises.forEach((exercise, index) => {
      const current = findOption(exercise);
      if (!current) {
        unknown.add(exercise.name);
        return;
      }
      const needs = current.equipment.filter((item) => missing.includes(item));
      if (!needs.length) return;

      const pattern = patternLabel(exercise.pattern);
      const replacement = EXERCISE_OPTIONS[exercise.pattern].find((o) => o !== current && canUse(o));
      if (replacement) {
        const using = replacement.equipment.length
          ? `with ${withArticles(replacement.equipment)}`
          : "with just your bodyweight";
        changes.push({
          id: `swap:${day.weekday}:${index}`,
          type: "swap",
          weekday: day.weekday,
          index,
          before: { exerciseId: exercise.exerciseId, name: exercise.name },
          after: { exerciseId: replacement.exerciseId, name: replacement.name },
          why: `${exercise.name} needs ${withArticles(needs)}. ${replacement.name} trains the same ${pattern} movement ${using}.`,
        });
      } else {
        changes.push({
          id: `remove:${day.weekday}:${index}`,
          type: "remove",
          weekday: day.weekday,
          index,
          before: { exerciseId: exercise.exerciseId, name: exercise.name },
          why: `${exercise.name} needs ${withArticles(needs)}, and no other ${pattern} exercise works without it, so it is dropped.`,
        });
      }
    });
  }

  const notes = [];
  if (!changes.length) notes.push(`None of your planned exercises use ${withArticles(missing)}, so nothing needs to change.`);
  if (unknown.size) {
    notes.push(
      `You added ${joinWithAnd([...unknown])} yourself, so we can't tell what equipment ${unknown.size === 1 ? "it needs" : "they need"}. If ${unknown.size === 1 ? "it uses" : "any use"} ${withArticles(missing)}, swap ${unknown.size === 1 ? "it" : "them"} on the Edit page.`,
    );
  }

  // A generated programme remembers its equipment, so later swap options leave the
  // missing items out too.
  const answers = programme.source === "custom" ? undefined : { ...programme.answers, equipment: available };
  return { changes, notes, answers };
}

// ---------- Time ----------

// Trim one day until it fits in `minutes`. Returns the changes, in exercise order.
function trimDay(day, minutes) {
  const exercises = day.exercises.map((e) => ({ ...e }));
  const removed = new Set();
  const kept = () => exercises.filter((_, i) => !removed.has(i));
  const fits = () => estimateDayMinutes(kept()) <= minutes;
  const lastFirst = () => exercises.map((_, i) => i).filter((i) => !removed.has(i)).reverse();

  // 1. Shorter rest.
  for (const i of lastFirst()) {
    if (fits()) break;
    if (exercises[i].restSeconds > MIN_REST_SECONDS) exercises[i].restSeconds = MIN_REST_SECONDS;
  }
  // 2. Fewer sets, one at a time, going round from the last exercise.
  while (!fits() && exercises.some((e, i) => !removed.has(i) && e.sets > MIN_SETS)) {
    for (const i of lastFirst()) {
      if (fits()) break;
      if (exercises[i].sets > MIN_SETS) exercises[i].sets -= 1;
    }
  }
  // 3. Drop the last exercise, keeping at least one.
  while (!fits() && kept().length > 1) removed.add(lastFirst()[0]);

  const name = dayLabel(day.weekday);
  const changes = [];
  day.exercises.forEach((before, index) => {
    if (removed.has(index)) {
      changes.push({
        id: `remove:${day.weekday}:${index}`,
        type: "remove",
        weekday: day.weekday,
        index,
        before: { exerciseId: before.exerciseId, name: before.name },
        why: `Even with shorter rest and fewer sets, ${name} doesn't fit in ${minutes} minutes, so ${before.name}, near the end of the session, is dropped.`,
      });
      return;
    }
    const after = exercises[index];
    if (after.sets === before.sets && after.restSeconds === before.restSeconds) return;
    changes.push({
      id: `trim:${day.weekday}:${index}`,
      type: "trim",
      weekday: day.weekday,
      index,
      before: { name: before.name, sets: before.sets, restSeconds: before.restSeconds },
      after: { sets: after.sets, restSeconds: after.restSeconds },
      why: trimReason(before, after, name, minutes),
    });
  });
  return { changes, minutesAfter: estimateDayMinutes(kept()) };
}

// Why a trim was needed. The row already shows the numbers, so this says why.
function trimReason(before, after, day, minutes) {
  const setsOff = before.sets - after.sets;
  const fewer = setsOff === 1 ? "one set fewer" : `${setsOff} sets fewer`;
  if (!setsOff) return `Shorter rest comes first because it keeps all your sets, and it helps ${day} fit in ${minutes} minutes.`;
  if (after.restSeconds !== before.restSeconds) {
    return `Shorter rest wasn't enough on its own, so ${fewer} as well helps ${day} fit in ${minutes} minutes.`;
  }
  return `Rest is already as short as it goes (${MIN_REST_SECONDS} s), so ${fewer} helps ${day} fit in ${minutes} minutes. Never below ${MIN_SETS} sets.`;
}

export function proposeTime(programme, minutes) {
  const changes = [];
  const days = programme.schedule.map((day) => {
    const minutesBefore = estimateDayMinutes(day.exercises);
    if (minutesBefore <= minutes) return { weekday: day.weekday, title: day.title, minutesBefore, minutesAfter: minutesBefore };
    const trimmed = trimDay(day, minutes);
    changes.push(...trimmed.changes);
    return { weekday: day.weekday, title: day.title, minutesBefore, minutesAfter: trimmed.minutesAfter };
  });

  const notes = changes.length ? [] : [`Every session already fits in ${minutes} minutes, so nothing needs to change.`];
  const answers = programme.source === "custom" ? undefined : { ...programme.answers, sessionMinutes: minutes };
  return { changes, notes, days, answers };
}

// ---------- Missed session ----------

// How many days from `from` round to `to` (mon -> wed = 2, sun -> mon = 1).
const daysAfter = (from, to) => (WEEKDAYS.indexOf(to) - WEEKDAYS.indexOf(from) + 7) % 7;

// The free weekdays the day could move to, best first.
export function moveOptions(programme, weekday) {
  const used = programme.schedule.map((d) => d.weekday);
  const free = WEEKDAYS.filter((d) => !used.includes(d));
  const own = programme.answers?.trainingDays?.filter((d) => free.includes(d)) ?? [];
  const candidates = own.length ? own : free;
  const others = used.filter((d) => d !== weekday);
  const gapIfMovedTo = (d) => smallestGap(WEEKDAYS.filter((w) => w === d || others.includes(w)));
  return [...candidates].sort(
    (a, b) => gapIfMovedTo(b) - gapIfMovedTo(a) || daysAfter(weekday, a) - daysAfter(weekday, b),
  );
}

export function proposeMove(programme, weekday, toWeekday) {
  const day = programme.schedule.find((d) => d.weekday === weekday);
  const options = moveOptions(programme, weekday);
  if (!options.length) {
    return {
      changes: [],
      options,
      notes: ["Every day of the week already has a session, so there is no free day to move it to."],
    };
  }
  const to = toWeekday ?? options[0];
  const others = programme.schedule.map((d) => d.weekday).filter((d) => d !== weekday);
  const restKept = others.length === 0 || smallestGap([...others, to].sort((a, b) => WEEKDAYS.indexOf(a) - WEEKDAYS.indexOf(b))) >= 2;
  const change = {
    id: `move:${weekday}`,
    type: "move",
    weekday,
    before: { weekday, title: day.title },
    after: { weekday: to },
    why: `${day.title} moves from ${dayLabel(weekday)} to ${dayLabel(to)}${restKept ? ", which keeps a rest day between sessions" : ""}.`,
  };

  // A generated programme with chosen training days only allows those days, so the
  // new day takes the old one's place in the list.
  let answers;
  if (programme.source !== "custom") {
    const trainingDays = programme.answers?.trainingDays;
    answers = trainingDays?.length && !trainingDays.includes(to)
      ? { ...programme.answers, trainingDays: WEEKDAYS.filter((d) => d === to || (d !== weekday && trainingDays.includes(d))) }
      : { ...programme.answers };
  }
  return { changes: [change], options, notes: [], answers };
}

// ---------- Applying the accepted changes ----------

// The schedule with only the accepted changes made. Exercises are removed last,
// so the indexes in the other changes still point at the right exercise.
export function applyChanges(schedule, changes) {
  const result = copySchedule(schedule);
  for (const change of changes) {
    const day = result.find((d) => d.weekday === change.weekday);
    if (change.type === "swap") Object.assign(day.exercises[change.index], change.after);
    if (change.type === "trim") Object.assign(day.exercises[change.index], change.after);
  }
  for (const change of changes) {
    if (change.type !== "remove") continue;
    result.find((d) => d.weekday === change.weekday).exercises[change.index] = null;
  }
  for (const change of changes) {
    if (change.type === "move") result.find((d) => d.weekday === change.weekday).weekday = change.after.weekday;
  }
  return result
    .map((day) => ({ ...day, exercises: day.exercises.filter(Boolean) }))
    .sort(byWeekday);
}

// A day can't be left with no exercises. Returns the first one that would be, or null.
export function emptiedDay(schedule) {
  return schedule.find((d) => d.exercises.length === 0) ?? null;
}

// ---------- Finding missed sessions ----------

// The weekday of a "YYYY-MM-DD" date: "2026-12-16" -> "wed".
export function weekdayOf(iso) {
  const sundayIsZero = new Date(`${iso}T00:00:00Z`).getUTCDay();
  return WEEKDAYS[(sundayIsZero + 6) % 7];
}

/*
 * A planned day counts as done if a workout was started from that day of this
 * programme in the same Monday-to-Sunday week (Workouts lets you do Wednesday's
 * session on Thursday). Dates before `since` (when the programme was saved) and
 * today itself are never counted as missed.
 *
 *   schedule  the programme's days
 *   sessions  [{ weekday, date }] workouts started from this programme
 *   today     the user's local date
 *
 * Returns
 *   missed   planned days in the last 7 days with no workout, newest first
 *   history  for each planned weekday, how often it was missed in the last 4 weeks
 */
export function findMissed(schedule, sessions, today, since) {
  const done = (weekday, date) => {
    const { start, end } = weekRange(date);
    return sessions.some((s) => s.weekday === weekday && s.date >= start && s.date <= end);
  };
  const titleOf = Object.fromEntries(schedule.map((d) => [d.weekday, d.title]));

  const missed = [];
  for (let back = 1; back <= 7; back += 1) {
    const date = addDays(today, -back);
    const weekday = weekdayOf(date);
    if (date < since || !titleOf[weekday] || done(weekday, date)) continue;
    missed.push({ weekday, title: titleOf[weekday], date });
  }

  const history = schedule
    .map((day) => {
      let planned = 0;
      let missedCount = 0;
      for (let back = 1; back <= 28; back += 1) {
        const date = addDays(today, -back);
        if (date < since || weekdayOf(date) !== day.weekday) continue;
        planned += 1;
        if (!done(day.weekday, date)) missedCount += 1;
      }
      return { weekday: day.weekday, title: day.title, missed: missedCount, planned };
    })
    .filter((h) => h.planned > 0);

  return { missed, history };
}

// "You've missed Wednesday 3 of the last 4 weeks." when a day is missed often.
export function missedPatternNote(history, weekday) {
  const entry = history.find((h) => h.weekday === weekday);
  if (!entry || entry.missed < 2) return null;
  const full = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" };
  return `You've missed ${full[weekday]}'s session ${entry.missed} of the last ${entry.planned} weeks, so a different day may suit you better.`;
}

// ---------- Version summaries ----------

export function summarise(kind, inputs, changes) {
  if (kind === "equipment") return `Adjusted for no ${joinWithAnd(inputs.missingEquipment.map((k) => EQUIPMENT[k]))}`;
  if (kind === "time") return `Fitted into ${inputs.sessionMinutes} minutes per session`;
  const move = changes[0];
  return `Moved ${move.before.title} from ${dayLabel(move.weekday)} to ${dayLabel(move.after.weekday)}`;
}

// Work out a proposal from validated inputs (see validateAdjustment).
export function propose(programme, inputs) {
  if (inputs.kind === "equipment") return proposeEquipment(programme, inputs.missingEquipment);
  if (inputs.kind === "time") return proposeTime(programme, inputs.sessionMinutes);
  return proposeMove(programme, inputs.weekday, inputs.toWeekday);
}
