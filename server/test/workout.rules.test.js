import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addDays,
  checkDoneSet,
  compareExercise,
  emptySets,
  isFutureDate,
  isValidISODate,
  minutesBetween,
  sessionTotals,
  toLastTime,
  volumeChangePercent,
  weekRange,
} from "../src/modules/workouts/workout.rules.js";
import {
  validateAddExercise,
  validateListQuery,
  validateSessionPatch,
  validateSetValues,
  validateStart,
} from "../src/modules/workouts/workout.validation.js";
import { WorkoutSession } from "../src/modules/workouts/workout.model.js";

const set = (weightKg, reps, done = true, effort = "good") => ({ weightKg, reps, effort, done });
const exercise = (exerciseId, sets) => ({ exerciseId, name: `Exercise ${exerciseId}`, sets });

// ---------- Dates ----------

test("isValidISODate accepts real dates only", () => {
  assert.equal(isValidISODate("2026-12-09"), true);
  assert.equal(isValidISODate("2028-02-29"), true); // leap year
  assert.equal(isValidISODate("2026-02-29"), false);
  assert.equal(isValidISODate("2026-13-01"), false);
  assert.equal(isValidISODate("9/12/2026"), false);
  assert.equal(isValidISODate(20261209), false);
});

test("addDays crosses month and year ends", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2026-03-01", -1), "2026-02-28");
});

test("weekRange runs Monday to Sunday", () => {
  assert.deepEqual(weekRange("2026-12-09"), { start: "2026-12-07", end: "2026-12-13" }); // Wednesday
  assert.deepEqual(weekRange("2026-12-07"), { start: "2026-12-07", end: "2026-12-13" }); // Monday
  assert.deepEqual(weekRange("2026-12-13"), { start: "2026-12-07", end: "2026-12-13" }); // Sunday
});

test("isFutureDate allows today and tomorrow (timezones), not later", () => {
  const now = new Date(2026, 11, 9, 12); // 9 Dec 2026, local time
  assert.equal(isFutureDate("2026-12-01", now), false);
  assert.equal(isFutureDate("2026-12-10", now), false);
  assert.equal(isFutureDate("2026-12-11", now), true);
});

// ---------- Sets and totals ----------

test("emptySets makes blank, not-done sets", () => {
  assert.deepEqual(emptySets(2), [
    { weightKg: null, reps: null, effort: null, done: false },
    { weightKg: null, reps: null, effort: null, done: false },
  ]);
});

test("checkDoneSet needs weight, reps and effort; 0 kg (bodyweight) is fine", () => {
  assert.deepEqual(checkDoneSet(set(0, 10)), {});
  const errors = checkDoneSet({ weightKg: null, reps: null, effort: null });
  assert.deepEqual(Object.keys(errors).sort(), ["effort", "reps", "weightKg"]);
});

test("sessionTotals counts only done sets in the volume", () => {
  const session = {
    exercises: [
      exercise(1, [set(62.5, 8), set(62.5, 7), set(62.5, 8, false)]),
      exercise(2, [set(0, 12)]),
    ],
  };
  assert.deepEqual(sessionTotals(session), { exerciseCount: 2, setsDone: 3, setsTotal: 4, volumeKg: 937.5 });
});

// ---------- Comparison (examples from the Figma finish summary) ----------

test("heavier top set reports the kg change", () => {
  const last = exercise(1, [set(60, 8), set(60, 8), set(60, 8)]);
  const today = exercise(1, [set(62.5, 8), set(62.5, 7), set(62.5, 8)]);
  assert.deepEqual(compareExercise(today, last), { status: "up", label: "+2.5 kg", kgChange: 2.5 });
});

test("same weight compares total reps", () => {
  const last = exercise(2, [set(8, 12), set(8, 12), set(8, 12)]);
  const fewer = exercise(2, [set(8, 12), set(8, 10), set(8, 10)]);
  assert.deepEqual(compareExercise(fewer, last), { status: "down", label: "−4 reps", repsChange: -4 });

  const oneMore = exercise(2, [set(8, 12), set(8, 12), set(8, 13)]);
  assert.equal(compareExercise(oneMore, last).label, "+1 rep");

  assert.equal(compareExercise(last, last).status, "same");
});

test("lighter top set reports a drop in kg", () => {
  const last = exercise(1, [set(60, 8)]);
  const today = exercise(1, [set(57.5, 10)]);
  assert.equal(compareExercise(today, last).label, "−2.5 kg");
});

test("an exercise never done before is New; one with no done sets today is not_done", () => {
  assert.equal(compareExercise(exercise(5, [set(20, 12)]), null).status, "new");
  const last = exercise(5, [set(20, 12)]);
  assert.equal(compareExercise(exercise(5, [set(20, 12, false)]), last).status, "not_done");
});

test("volumeChangePercent rounds, and is null with nothing to compare", () => {
  assert.equal(volumeChangePercent(6090, 5860), 4);
  assert.equal(volumeChangePercent(5000, 6000), -17);
  assert.equal(volumeChangePercent(5000, 0), null);
});

test("toLastTime returns only the done sets of that exercise", () => {
  const previous = {
    _id: "665f1c2b9a1e4b0012345678",
    date: "2026-12-02",
    exercises: [exercise(1, [set(60, 8), set(60, 7, false)])],
  };
  assert.deepEqual(toLastTime(previous, 1), {
    sessionId: "665f1c2b9a1e4b0012345678",
    date: "2026-12-02",
    sets: [{ weightKg: 60, reps: 8, effort: "good" }],
  });
  assert.equal(toLastTime(previous, 2), null);
  assert.equal(toLastTime(null, 1), null);
});

test("minutesBetween rounds and stays between 1 and 600", () => {
  const start = new Date("2026-12-09T10:00:00Z");
  assert.equal(minutesBetween(start, new Date("2026-12-09T10:47:20Z")), 47);
  assert.equal(minutesBetween(start, new Date("2026-12-09T10:00:10Z")), 1);
  assert.equal(minutesBetween(start, new Date("2026-12-11T10:00:00Z")), 600);
});

// ---------- Validation ----------

test("set values: rejects negative, fractional and out-of-range numbers", () => {
  const { errors } = validateSetValues({ weightKg: -5, reps: 7.5, effort: "brutal", done: "yes" });
  assert.deepEqual(Object.keys(errors).sort(), ["done", "effort", "reps", "weightKg"]);

  assert.ok(validateSetValues({ weightKg: 501 }).errors.weightKg);
  assert.ok(validateSetValues({ weightKg: 62.3 }).errors.weightKg); // not a 0.25 kg step
  assert.ok(validateSetValues({ weightKg: "60" }).errors.weightKg); // text, not a number
  assert.ok(validateSetValues({ reps: 0 }).errors.reps);
  assert.ok(validateSetValues({ reps: 101 }).errors.reps);
});

test("set values: accepts valid values and null to clear a field", () => {
  const { errors, value } = validateSetValues({ weightKg: 62.5, reps: 8, effort: "hard", done: true });
  assert.deepEqual(errors, {});
  assert.deepEqual(value, { weightKg: 62.5, reps: 8, effort: "hard", done: true });
  assert.deepEqual(validateSetValues({ weightKg: null, reps: null }).value, { weightKg: null, reps: null });
});

test("a new set can't be sent already done", () => {
  assert.ok(validateSetValues({ done: true }, { allowDone: false }).errors.done);
});

test("start: programme needs a weekday; dates must be real and not in the future", () => {
  assert.deepEqual(validateStart({ date: "2026-12-01" }).errors, {});
  assert.ok(validateStart({ programmeId: "665f1c2b9a1e4b0012345678" }).errors.weekday);
  assert.ok(validateStart({ programmeId: "abc", weekday: "mon" }).errors.programmeId);
  assert.ok(validateStart({ weekday: "mon" }).errors.weekday);
  assert.ok(validateStart({ date: "2026-02-30" }).errors.date);
  assert.ok(validateStart({ date: "2999-01-01" }).errors.date);
  assert.ok(validateStart({ name: "" }).errors.name);
});

test("session patch needs at least one valid field", () => {
  assert.ok(validateSessionPatch({}).errors.body);
  assert.ok(validateSessionPatch({ durationMinutes: 0 }).errors.durationMinutes);
  assert.deepEqual(validateSessionPatch({ name: " Leg day " }).value, { name: "Leg day" });
});

test("add exercise: wger id required; sets default to 3", () => {
  assert.ok(validateAddExercise({}).errors.exerciseId);
  assert.ok(validateAddExercise({ exerciseId: 73, sets: 21 }).errors.sets);
  assert.deepEqual(validateAddExercise({ exerciseId: 73 }).value, { exerciseId: 73, sets: 1 });
});

test("list query: status and paging", () => {
  assert.deepEqual(validateListQuery({}).value, { status: "completed", page: 1, limit: 20 });
  assert.ok(validateListQuery({ status: "deleted" }).errors.status);
  assert.ok(validateListQuery({ limit: "51" }).errors.limit);
  assert.ok(validateListQuery({ page: "0" }).errors.page);
});

// ---------- Model (the database's last line of defence) ----------

test("the model rejects values the validators would reject", () => {
  const session = new WorkoutSession({
    user: "665f1c2b9a1e4b0012345678",
    name: "Push day",
    date: "2026-12-09",
    startedAt: new Date(),
    exercises: [{ exerciseId: 1, name: "Bench press", sets: [{ weightKg: -1, reps: 0, effort: "brutal" }] }],
  });
  const err = session.validateSync();
  assert.ok(err.errors["exercises.0.sets.0.weightKg"]);
  assert.ok(err.errors["exercises.0.sets.0.reps"]);
  assert.ok(err.errors["exercises.0.sets.0.effort"]);
});

test("the model accepts an empty, not-done set", () => {
  const session = new WorkoutSession({
    user: "665f1c2b9a1e4b0012345678",
    name: "Workout",
    date: "2026-12-09",
    startedAt: new Date(),
    exercises: [{ exerciseId: 1, name: "Bench press", sets: emptySets(1) }],
  });
  assert.equal(session.validateSync(), undefined);
});
