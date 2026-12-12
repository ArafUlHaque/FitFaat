import assert from "node:assert/strict";
import { test } from "node:test";
import {
  checkSet,
  describeSets,
  firstUnfinished,
  formatClock,
  formatDate,
  formatKg,
  formatMinutes,
  formatRest,
  latestTickedSet,
  nextSetLabel,
  parseNumber,
  planLabel,
  restOptions,
  restSecondsFor,
  restSecondsLeft,
  setErrorMessage,
  volumeChangeLabel,
} from "../src/features/workouts/workoutFormat.js";

test("dates read as calendar days", () => {
  assert.equal(formatDate("2026-12-07"), "Mon 7 Dec");
  assert.equal(formatDate("2026-12-09"), "Wed 9 Dec");
});

test("numbers, minutes and clocks", () => {
  assert.equal(formatKg(12600), "12,600 kg");
  assert.equal(formatKg(62.5), "62.5 kg");
  assert.equal(formatMinutes(47), "47 min");
  assert.equal(formatMinutes(100), "1 h 40 min");
  assert.equal(formatMinutes(120), "2 h");
  assert.equal(formatClock(72), "1:12");
  assert.equal(formatClock(1450), "24:10");
  assert.equal(formatClock(3725), "1:02:05");
  assert.equal(formatClock(-3), "0:00");
});

test("parseNumber: empty is null, text is NaN", () => {
  assert.equal(parseNumber(""), null);
  assert.equal(parseNumber(" 62.5 "), 62.5);
  assert.equal(parseNumber("-5"), -5);
  assert.ok(Number.isNaN(parseNumber("abc")));
});

test("checkSet rejects bad values like the server", () => {
  assert.deepEqual(checkSet({ weightKg: 62.5, reps: 8, effort: "good" }, { forDone: true }), {});
  assert.deepEqual(Object.keys(checkSet({ weightKg: -5, reps: 0, effort: "hard" })), ["weightKg", "reps"]);
  assert.ok(checkSet({ weightKg: 62.4, reps: 8, effort: null }).weightKg); // not a 0.25 step
  assert.ok(checkSet({ weightKg: 60, reps: 8.5, effort: null }).reps);
  assert.ok(checkSet({ weightKg: 501, reps: 101, effort: null }).reps);
  // Empty is fine while typing, but not for ticking.
  assert.deepEqual(checkSet({ weightKg: null, reps: null, effort: null }), {});
  assert.deepEqual(Object.keys(checkSet({ weightKg: null, reps: null, effort: null }, { forDone: true })), [
    "weightKg",
    "reps",
    "effort",
  ]);
});

test("setErrorMessage ends every reason with a full stop", () => {
  assert.equal(
    setErrorMessage(3, { reps: "Enter the number of reps" }),
    "Set 3 can't be ticked yet. Enter the number of reps.",
  );
});

test("describeSets groups like the comparison table", () => {
  const set = (weightKg, reps) => ({ weightKg, reps });
  assert.equal(describeSets([set(60, 8), set(60, 8), set(60, 8)]), "3 × 8 @ 60 kg");
  assert.equal(describeSets([set(62.5, 8), set(62.5, 7), set(62.5, 8)]), "8, 7, 8 @ 62.5 kg");
  assert.equal(describeSets([set(60, 8), set(65, 6)]), "8 @ 60 kg, 6 @ 65 kg");
  assert.equal(describeSets([]), "–");
});

test("planLabel", () => {
  assert.equal(planLabel({ sets: 3, reps: "8-10", restSeconds: 90 }), "Plan: 3 sets × 8–10 reps · rest 90 s");
  assert.equal(planLabel(null), null);
});

const exercise = (id, name, doneFlags, plan = null, exerciseId = 0) => ({
  id,
  exerciseId,
  name,
  plan,
  sets: doneFlags.map((done, i) => ({ done, completedAt: done ? `2026-12-09T10:0${i}:00.000Z` : null })),
});

test("firstUnfinished and nextSetLabel", () => {
  const exercises = [exercise("a", "Bench press", [true, true, true]), exercise("b", "Overhead press", [true, false])];
  assert.equal(firstUnfinished(exercises).id, "b");
  assert.equal(nextSetLabel(exercises, "a"), "Next: set 2 of overhead press");
  assert.equal(nextSetLabel([exercise("a", "Row", [true])], "a"), "All sets done. Finish when you're ready.");
});

test("the rest timer runs from the latest ticked set", () => {
  const exercises = [
    exercise("a", "Bench press", [true, true], { restSeconds: 120 }),
    exercise("b", "Curl", [true, false]),
  ];
  const latest = latestTickedSet(exercises);
  assert.deepEqual(latest, { completedAt: "2026-12-09T10:01:00.000Z", restSeconds: 120, exerciseId: "a" });
  const now = new Date("2026-12-09T10:01:30.000Z").getTime();
  assert.equal(restSecondsLeft(latest, 0, now), 90);
  assert.equal(restSecondsLeft(latest, -15, now), 75);
  assert.equal(latestTickedSet([exercise("x", "Row", [false])]), null);
});

test("the rest time the user picked wins over the plan and the 90 s default", () => {
  const planned = exercise("a", "Bench press", [true], { restSeconds: 120 }, 192);
  const byHand = exercise("b", "Curl", [true], null, 74);
  assert.equal(restSecondsFor(byHand), 90);
  assert.equal(restSecondsFor(planned), 120);
  assert.equal(restSecondsFor(planned, { 192: 45 }), 45);
  assert.equal(restSecondsFor(byHand, { 192: 45 }), 90); // a pick is for that exercise only
  assert.equal(latestTickedSet([byHand], { 74: 180 }).restSeconds, 180);
});

test("rest picker options and labels", () => {
  assert.ok(restOptions(90).includes(90));
  assert.deepEqual(restOptions(75).slice(0, 5), [30, 45, 60, 75, 90]); // an odd planned rest is kept
  assert.equal(formatRest(45), "45 s");
  assert.equal(formatRest(60), "1 min");
  assert.equal(formatRest(150), "2 min 30 s");
});

test("volumeChangeLabel", () => {
  assert.equal(volumeChangeLabel(4), "Up 4%");
  assert.equal(volumeChangeLabel(-3), "Down 3%");
  assert.equal(volumeChangeLabel(0), "Same");
  assert.equal(volumeChangeLabel(null), "First time");
});
