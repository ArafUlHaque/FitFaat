// Extra unit tests for the workout rules, validators and model (4.4): boundary
// values, odd inputs and the guarantees the schema makes. No database, no network.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addDays,
  checkDoneSet,
  compareExercise,
  emptySets,
  isFutureDate,
  isValidISODate,
  MAX_DURATION_MINUTES,
  minutesBetween,
  sessionTotals,
  todayISO,
  toLastTime,
  volumeChangePercent,
  weekRange,
} from "../src/modules/workouts/workout.rules.js";
import {
  isObjectId,
  validateAddExercise,
  validateListQuery,
  validateSessionPatch,
  validateSetValues,
  validateStart,
  validateSummaryQuery,
} from "../src/modules/workouts/workout.validation.js";
import { WorkoutSession } from "../src/modules/workouts/workout.model.js";

const set = (weightKg, reps, done = true, effort = "good") => ({ weightKg, reps, effort, done });
const exercise = (exerciseId, sets) => ({ exerciseId, name: `Exercise ${exerciseId}`, sets });
const OBJECT_ID = "665f1c2b9a1e4b0012345678";

// ---------- Dates ----------

test("isValidISODate rejects every non-canonical shape", () => {
  for (const bad of [
    "2026-1-9",
    " 2026-12-09",
    "2026-12-09 ",
    "2026-12-09T10:00:00Z",
    "",
    null,
    undefined,
    {},
    "2026-00-10",
    "2026-12-00",
    "2026-04-31",
    "2100-02-29", // 2100 is not a leap year
    "1900-02-29",
  ]) {
    assert.equal(isValidISODate(bad), false, `should reject ${JSON.stringify(bad)}`);
  }
  assert.equal(isValidISODate("2000-02-29"), true); // 2000 is a leap year
});

test("todayISO zero-pads the month and day", () => {
  assert.equal(todayISO(new Date(2026, 0, 5)), "2026-01-05");
  assert.equal(todayISO(new Date(2026, 11, 31)), "2026-12-31");
});

test("addDays handles leap days and large offsets", () => {
  assert.equal(addDays("2028-02-28", 1), "2028-02-29");
  assert.equal(addDays("2027-02-28", 1), "2027-03-01");
  assert.equal(addDays("2026-12-09", 0), "2026-12-09");
  assert.equal(addDays("2026-12-09", -365), "2025-12-09");
});

test("weekRange works across a year end, a leap day and a Sunday", () => {
  assert.deepEqual(weekRange("2026-12-28"), { start: "2026-12-28", end: "2027-01-03" }); // Monday
  assert.deepEqual(weekRange("2027-01-01"), { start: "2026-12-28", end: "2027-01-03" }); // Friday
  assert.deepEqual(weekRange("2028-02-29"), { start: "2028-02-28", end: "2028-03-05" }); // leap day
  assert.deepEqual(weekRange("2026-12-06"), { start: "2026-11-30", end: "2026-12-06" }); // Sunday
});

test("isFutureDate is based on the clock it is given, one day ahead allowed", () => {
  const lateNight = new Date(2026, 11, 31, 23, 30);
  assert.equal(isFutureDate("2027-01-01", lateNight), false);
  assert.equal(isFutureDate("2027-01-02", lateNight), true);
  assert.equal(isFutureDate("2026-12-31", lateNight), false);
});

// ---------- Sets and totals ----------

test("emptySets(0) is empty and each set is its own object", () => {
  assert.deepEqual(emptySets(0), []);
  const [a, b] = emptySets(2);
  a.weightKg = 50;
  assert.equal(b.weightKg, null);
});

test("checkDoneSet: an empty effort string and undefined fields count as missing", () => {
  assert.deepEqual(Object.keys(checkDoneSet({ weightKg: 10, reps: 5, effort: "" })), ["effort"]);
  assert.deepEqual(Object.keys(checkDoneSet({})).sort(), ["effort", "reps", "weightKg"]);
  assert.deepEqual(checkDoneSet({ weightKg: 0, reps: 1, effort: "easy" }), {});
});

test("sessionTotals: empty session, bodyweight sets and decimal weights", () => {
  assert.deepEqual(sessionTotals({ exercises: [] }), { exerciseCount: 0, setsDone: 0, setsTotal: 0, volumeKg: 0 });
  assert.deepEqual(sessionTotals({ exercises: [exercise(1, [])] }), {
    exerciseCount: 1,
    setsDone: 0,
    setsTotal: 0,
    volumeKg: 0,
  });
  // A done bodyweight set counts as done but adds no volume.
  assert.deepEqual(sessionTotals({ exercises: [exercise(1, [set(0, 15)])] }), {
    exerciseCount: 1,
    setsDone: 1,
    setsTotal: 1,
    volumeKg: 0,
  });
  // 62.25 x 8 x 3 = 1494 and 1.25 x 7 = 8.75 are exact, with no floating-point tail.
  const decimals = sessionTotals({ exercises: [exercise(1, [set(62.25, 8), set(62.25, 8), set(62.25, 8)]), exercise(2, [set(1.25, 7)])] });
  assert.equal(decimals.volumeKg, 1502.75);
});

// ---------- Comparison ----------

test("compare: only the heaviest set decides the kg change; lighter sets don't matter", () => {
  const last = exercise(1, [set(100, 5)]);
  const today = exercise(1, [set(100, 3), set(40, 10)]);
  // Same top weight, so total reps are compared: 13 vs 5.
  assert.deepEqual(compareExercise(today, last), { status: "up", label: "+8 reps", repsChange: 8 });
  // A heavier set wins even with far fewer reps.
  assert.equal(compareExercise(exercise(1, [set(102.5, 1)]), last).label, "+2.5 kg");
});

test("compare: bodyweight exercises (0 kg) fall through to reps", () => {
  const last = exercise(3, [set(0, 10), set(0, 10)]);
  assert.equal(compareExercise(exercise(3, [set(0, 12), set(0, 10)]), last).label, "+2 reps");
  assert.equal(compareExercise(exercise(3, [set(0, 9), set(0, 10)]), last).label, "−1 rep"); // real minus, singular
});

test("compare: small plate steps keep their decimals", () => {
  const result = compareExercise(exercise(1, [set(62.5, 8)]), exercise(1, [set(62.25, 8)]));
  assert.deepEqual(result, { status: "up", label: "+0.25 kg", kgChange: 0.25 });
  assert.equal(compareExercise(exercise(1, [set(62.25, 8)]), exercise(1, [set(62.5, 8)])).label, "−0.25 kg");
});

test("compare: 'new' wins over 'not done' when there is no history", () => {
  assert.equal(compareExercise(exercise(9, [set(10, 10, false)]), null).status, "new");
});

test("volumeChangePercent: drop to zero, big rise, and a missing baseline", () => {
  assert.equal(volumeChangePercent(0, 100), -100);
  assert.equal(volumeChangePercent(150, 100), 50);
  assert.equal(volumeChangePercent(1005, 1000), 1);
  assert.equal(volumeChangePercent(100, null), null);
  assert.equal(volumeChangePercent(100, undefined), null);
});

test("toLastTime: exercise present but nothing ticked gives an empty set list", () => {
  const previous = { _id: OBJECT_ID, date: "2026-12-02", exercises: [exercise(1, [set(60, 8, false)])] };
  assert.deepEqual(toLastTime(previous, 1), { sessionId: OBJECT_ID, date: "2026-12-02", sets: [] });
});

// ---------- Time ----------

test("minutesBetween: 29 s rounds to 0 but is lifted to 1; 90 s rounds up; accepts a date string", () => {
  const start = new Date("2026-12-09T10:00:00Z");
  assert.equal(minutesBetween(start, new Date("2026-12-09T10:00:29Z")), 1);
  assert.equal(minutesBetween(start, new Date("2026-12-09T10:01:30Z")), 2);
  assert.equal(minutesBetween("2026-12-09T10:00:00Z", new Date("2026-12-09T10:30:00Z")), 30);
});

test("minutesBetween: exactly the maximum stays, a clock that runs backwards gives 1", () => {
  const start = new Date("2026-12-09T10:00:00Z");
  assert.equal(minutesBetween(start, new Date(start.getTime() + MAX_DURATION_MINUTES * 60000)), MAX_DURATION_MINUTES);
  assert.equal(minutesBetween(start, new Date(start.getTime() - 5 * 60000)), 1);
});

// ---------- Validation: ids ----------

test("isObjectId: 24 hex characters only", () => {
  assert.equal(isObjectId(OBJECT_ID), true);
  assert.equal(isObjectId(OBJECT_ID.toUpperCase()), true);
  for (const bad of [OBJECT_ID.slice(1), `${OBJECT_ID}0`, `${OBJECT_ID}\n`, "g".repeat(24), "", null, undefined, 123, {}, [OBJECT_ID]]) {
    assert.equal(isObjectId(bad), false, `should reject ${JSON.stringify(bad)}`);
  }
});

// ---------- Validation: start ----------

test("start: name length limits are on the trimmed text", () => {
  assert.deepEqual(validateStart({ name: "a".repeat(60) }).errors, {});
  assert.deepEqual(validateStart({ name: `  ${"a".repeat(60)}  ` }).value.name, "a".repeat(60));
  assert.ok(validateStart({ name: "a".repeat(61) }).errors.name);
  assert.ok(validateStart({ name: "   " }).errors.name);
  assert.ok(validateStart({ name: 123 }).errors.name);
  assert.ok(validateStart({ name: null }).errors.name);
});

test("start: date defaults to today, but an explicit empty or wrong-typed date is an error", () => {
  assert.equal(validateStart({}).value.date, todayISO());
  assert.equal(validateStart(undefined).value.date, todayISO());
  assert.equal(validateStart({ date: null }).value.date, todayISO());
  assert.ok(validateStart({ date: "" }).errors.date);
  assert.ok(validateStart({ date: 20261209 }).errors.date);
  assert.deepEqual(validateStart({ date: addDays(todayISO(), 1) }).errors, {}); // timezone allowance
  assert.ok(validateStart({ date: addDays(todayISO(), 2) }).errors.date);
});

test("start: a programme needs a valid id AND a valid weekday, and returns both cleaned", () => {
  const ok = validateStart({ programmeId: OBJECT_ID, weekday: "fri", name: " Friday " });
  assert.deepEqual(ok.errors, {});
  assert.equal(ok.value.programmeId, OBJECT_ID);
  assert.equal(ok.value.weekday, "fri");
  assert.equal(ok.value.name, "Friday");

  const bad = validateStart({ programmeId: OBJECT_ID, weekday: "monday" });
  assert.ok(bad.errors.weekday);
  assert.equal(bad.value.weekday, undefined);

  assert.ok(validateStart({ programmeId: null, weekday: "mon" }).errors.programmeId);
  assert.ok(validateStart({ programmeId: { $ne: null }, weekday: "mon" }).errors.programmeId); // operator object, not an id
  assert.ok(validateStart({ programmeId: OBJECT_ID }).errors.weekday);
});

// ---------- Validation: patch ----------

test("patch: duration bounds are 1..600 whole numbers", () => {
  assert.deepEqual(validateSessionPatch({ durationMinutes: 600 }).value, { durationMinutes: 600 });
  assert.deepEqual(validateSessionPatch({ durationMinutes: 1 }).value, { durationMinutes: 1 });
  for (const bad of [601, 0, -5, 1.5, "50", null, NaN, Infinity]) {
    assert.ok(validateSessionPatch({ durationMinutes: bad }).errors.durationMinutes, `should reject ${bad}`);
  }
});

test("patch: unknown fields alone are 'nothing to change'; bad values don't also report that", () => {
  assert.ok(validateSessionPatch({ status: "completed", user: OBJECT_ID }).errors.body);
  const both = validateSessionPatch({ name: "ok", date: "2026-13-01" });
  assert.ok(both.errors.date);
  assert.equal(both.errors.body, undefined);
  assert.ok(validateSessionPatch({ name: "   " }).errors.name);
  assert.ok(validateSessionPatch({ date: "2999-01-01" }).errors.date);
  assert.deepEqual(validateSessionPatch({ date: "2026-12-01" }).value, { date: "2026-12-01" });
  // Fields that aren't editable never reach `value`.
  assert.deepEqual(validateSessionPatch({ name: "x", status: "completed", user: OBJECT_ID }).value, { name: "x" });
});

// ---------- Validation: add exercise ----------

test("add exercise: id must be a positive whole number; sets 1..20", () => {
  for (const bad of [0, -1, 1.5, "73", null, undefined, 2 ** 53, NaN]) {
    assert.ok(validateAddExercise({ exerciseId: bad }).errors.exerciseId, `should reject ${bad}`);
  }
  assert.deepEqual(validateAddExercise({ exerciseId: 1, sets: 20 }).errors, {});
  for (const bad of [0, 21, 2.5, "3", null]) {
    assert.ok(validateAddExercise({ exerciseId: 1, sets: bad }).errors.sets, `should reject sets ${bad}`);
  }
});

test("add exercise: the fallback name is trimmed and capped at 100", () => {
  assert.equal(validateAddExercise({ exerciseId: 1, name: " Cable fly " }).value.name, "Cable fly");
  assert.deepEqual(validateAddExercise({ exerciseId: 1, name: "a".repeat(100) }).errors, {});
  assert.ok(validateAddExercise({ exerciseId: 1, name: "a".repeat(101) }).errors.name);
  assert.ok(validateAddExercise({ exerciseId: 1, name: "  " }).errors.name);
});

// ---------- Validation: set values ----------

test("set values: weight boundaries and awkward numbers", () => {
  for (const ok of [0, 0.25, 62.5, 500, -0]) {
    assert.equal(validateSetValues({ weightKg: ok }).errors.weightKg, undefined, `should accept ${ok}`);
  }
  for (const bad of [-0.25, 500.25, 0.1, 62.3, NaN, Infinity, -Infinity, true, [], {}, ""]) {
    assert.ok(validateSetValues({ weightKg: bad }).errors.weightKg, `should reject ${JSON.stringify(bad)}`);
  }
});

test("set values: reps boundaries and wrong types", () => {
  for (const ok of [1, 100]) assert.equal(validateSetValues({ reps: ok }).errors.reps, undefined);
  for (const bad of ["8", NaN, true, [], 100.5, -1]) {
    assert.ok(validateSetValues({ reps: bad }).errors.reps, `should reject ${JSON.stringify(bad)}`);
  }
});

test("set values: effort is case-sensitive; done must be a real boolean", () => {
  for (const bad of ["", "Easy", "HARD", 1, true, []]) {
    assert.ok(validateSetValues({ effort: bad }).errors.effort, `should reject ${JSON.stringify(bad)}`);
  }
  for (const bad of [1, 0, "true", null, []]) {
    assert.ok(validateSetValues({ done: bad }).errors.done, `should reject done=${JSON.stringify(bad)}`);
  }
  assert.deepEqual(validateSetValues({ done: false }).value, { done: false });
});

test("set values: unknown fields are dropped, and done is refused outright for a new set", () => {
  assert.deepEqual(validateSetValues({ foo: 1, completedAt: "2020-01-01", id: "x" }).value, {});
  assert.ok(validateSetValues({ done: false }, { allowDone: false }).errors.done);
  assert.deepEqual(validateSetValues({ weightKg: 5 }, { allowDone: false }).errors, {});
});

// ---------- Validation: queries ----------

test("list query: numbers must be plain digits", () => {
  for (const bad of ["1.5", "-1", " 1", "1e2", "abc", "", "0x10", ["1", "2"], { a: 1 }]) {
    assert.ok(validateListQuery({ page: bad }).errors.page, `page ${JSON.stringify(bad)} should be rejected`);
  }
  assert.equal(validateListQuery({ page: "01" }).value.page, 1);
  assert.equal(validateListQuery({ page: "9007199254740991" }).errors.page, undefined);
  assert.ok(validateListQuery({ page: "9007199254740992" }).errors.page);
  assert.equal(validateListQuery({ limit: "50" }).value.limit, 50);
  assert.ok(validateListQuery({ limit: "0" }).errors.limit);
});

test("list query: status must be exactly one known string", () => {
  assert.equal(validateListQuery({ status: "in_progress" }).value.status, "in_progress");
  for (const bad of [["completed"], { $ne: "completed" }, "COMPLETED", ""]) {
    assert.ok(validateListQuery({ status: bad }).errors.status, `status ${JSON.stringify(bad)} should be rejected`);
  }
});

test("summary query: defaults to today, rejects fake or non-string dates", () => {
  assert.equal(validateSummaryQuery({}).value.date, todayISO());
  assert.ok(validateSummaryQuery({ date: "2026-02-30" }).errors.date);
  assert.ok(validateSummaryQuery({ date: ["2026-12-01"] }).errors.date);
  assert.deepEqual(validateSummaryQuery({ date: "2026-12-01" }).errors, {});
});

// ---------- Model ----------

const baseSession = (overrides = {}) =>
  new WorkoutSession({ user: OBJECT_ID, name: "Push day", date: "2026-12-09", startedAt: new Date(), ...overrides });

async function invalidPaths(doc) {
  try {
    await doc.validate();
    return [];
  } catch (err) {
    return Object.keys(err.errors);
  }
}

test("model: required fields and field limits", async () => {
  assert.deepEqual(await invalidPaths(baseSession()), []);
  assert.ok((await invalidPaths(new WorkoutSession({}))).includes("user"));
  assert.ok((await invalidPaths(baseSession({ name: "a".repeat(61) }))).includes("name"));
  assert.ok((await invalidPaths(baseSession({ name: "" }))).includes("name"));
  assert.ok((await invalidPaths(baseSession({ date: "2026-1-1" }))).includes("date"));
  assert.ok((await invalidPaths(baseSession({ status: "paused" }))).includes("status"));
  assert.ok((await invalidPaths(baseSession({ weekday: "monday" }))).includes("weekday"));
  assert.ok((await invalidPaths(baseSession({ durationMinutes: 0 }))).includes("durationMinutes"));
  assert.ok((await invalidPaths(baseSession({ durationMinutes: 601 }))).includes("durationMinutes"));
  assert.ok((await invalidPaths(baseSession({ startedAt: undefined }))).includes("startedAt"));
});

test("model: exercises need a wger id and name; a plan needs all three parts", async () => {
  const paths = await invalidPaths(
    baseSession({ exercises: [{ exerciseId: 0, name: "", plan: { sets: 3 }, sets: [] }] }),
  );
  assert.ok(paths.includes("exercises.0.exerciseId"));
  assert.ok(paths.includes("exercises.0.name"));
  assert.ok(paths.includes("exercises.0.plan.reps"));
  assert.ok(paths.includes("exercises.0.plan.restSeconds"));
});

test("model: defaults for a brand-new session", () => {
  const session = baseSession();
  assert.equal(session.status, "in_progress");
  assert.equal(session.edited, false);
  assert.equal(session.programme, null);
  assert.equal(session.weekday, null);
  assert.equal(session.durationMinutes, null);
  assert.equal(session.finishedAt, null);
  assert.equal(session.reopenedAt, null);
  assert.equal(session.exercises.length, 0);
});

test("model: an exercise added by hand has no plan and no muscles; a set starts blank", () => {
  const session = baseSession({ exercises: [{ exerciseId: 5, name: "Row", sets: [{}] }] });
  assert.equal(session.exercises[0].plan, null);
  assert.deepEqual([...session.exercises[0].muscles], []);
  const blank = session.exercises[0].sets[0];
  assert.deepEqual(
    { weightKg: blank.weightKg, reps: blank.reps, effort: blank.effort, done: blank.done, completedAt: blank.completedAt },
    { weightKg: null, reps: null, effort: null, done: false, completedAt: null },
  );
});

test("model: JSON output uses 'id' everywhere and never leaks _id or __v", () => {
  const session = baseSession({ exercises: [{ exerciseId: 5, name: "Row", sets: [{ weightKg: 40, reps: 8 }] }] });
  const text = JSON.stringify(session.toJSON());
  assert.ok(!text.includes('"_id"'), "an _id leaked");
  assert.ok(!text.includes('"__v"'), "a __v leaked");
  const json = session.toJSON();
  assert.equal(typeof json.id, "string");
  assert.equal(typeof json.exercises[0].id, "string");
  assert.equal(typeof json.exercises[0].sets[0].id, "string");
});

test("model: only one unfinished session per user is enforced by a partial unique index", () => {
  const entry = WorkoutSession.schema.indexes().find(([, options]) => options?.name === "one_open_session_per_user");
  assert.ok(entry, "the one-open-session index is missing");
  const [fields, options] = entry;
  assert.deepEqual(fields, { user: 1 });
  assert.equal(options.unique, true);
  assert.deepEqual(options.partialFilterExpression, { status: "in_progress" });
});
