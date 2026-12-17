// Habit history rules added for robustness: start dates, goal versions, streaks,
// quick-add amounts and dates in the future. Pure functions, no database.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addDays,
  addHabitVersion,
  buildHabitHistory,
  buildHabitStreaks,
  habitVersions,
  versionOn,
} from "../src/modules/habits/habit.rules.js";
import {
  validateHabit,
  validateHabitPatch,
  validateHabitProgress,
} from "../src/modules/habits/habit.validation.js";

const EVERY_DAY = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
// Noon on Tue 17 Nov 2026, so "today" is 2026-11-17 in any time zone the tests run in.
const NOW = new Date(2026, 10, 17, 12, 0);

function water(overrides = {}) {
  return {
    name: "Drink water",
    goalType: "measurable",
    targetValue: 2500,
    unit: "ml",
    repeatDays: EVERY_DAY,
    logs: [],
    ...overrides,
  };
}

const cellOn = (history, date) => history.cells.find((c) => c.date === date);

test("addDays moves across month and year ends", () => {
  assert.equal(addDays("2026-11-30", 1), "2026-12-01");
  assert.equal(addDays("2027-01-01", -1), "2026-12-31");
  assert.equal(addDays("2028-02-28", 1), "2028-02-29");
});

test("days before the start date are not_started and don't count against the habit", () => {
  const habit = water({ startDate: "2026-11-15", logs: [{ date: "2026-11-15", value: 2500 }] });
  const history = buildHabitHistory(habit, "2026-11-17", 7); // 11 Nov .. 17 Nov

  assert.equal(cellOn(history, "2026-11-11").state, "not_started");
  assert.equal(cellOn(history, "2026-11-14").scheduled, false);
  assert.equal(cellOn(history, "2026-11-15").state, "met");
  // Only 15, 16 and 17 Nov are counted: one met out of three, not one out of seven.
  assert.equal(history.scheduledDays, 3);
  assert.equal(history.daysMet, 1);
  assert.equal(history.completionRate, 33);
});

test("a habit saved without a start date counts every day, as before", () => {
  const history = buildHabitHistory(water(), "2026-11-17", 7);
  assert.equal(history.scheduledDays, 7);
  assert.ok(history.cells.every((c) => c.state === "missed"));
});

test("raising the goal doesn't turn earlier met days into partly", () => {
  const habit = water({
    startDate: "2026-11-01",
    targetValue: 3000,
    versions: [
      { from: "2026-11-01", targetValue: 2500, unit: "ml", repeatDays: EVERY_DAY },
      { from: "2026-11-10", targetValue: 3000, unit: "ml", repeatDays: EVERY_DAY },
    ],
    logs: [
      { date: "2026-11-05", value: 2500 },
      { date: "2026-11-12", value: 2500 },
    ],
  });
  const history = buildHabitHistory(habit, "2026-11-17", 17);

  assert.equal(cellOn(history, "2026-11-05").state, "met");
  assert.equal(cellOn(history, "2026-11-05").targetValue, 2500);
  assert.equal(cellOn(history, "2026-11-12").state, "partly");
  assert.equal(cellOn(history, "2026-11-12").targetValue, 3000);
});

test("changing the repeat days keeps the old schedule for earlier days", () => {
  const habit = water({
    startDate: "2026-11-02",
    repeatDays: ["sat", "sun"],
    versions: [
      { from: "2026-11-02", targetValue: 2500, unit: "ml", repeatDays: EVERY_DAY },
      { from: "2026-11-16", targetValue: 2500, unit: "ml", repeatDays: ["sat", "sun"] },
    ],
  });
  const history = buildHabitHistory(habit, "2026-11-17", 16);

  assert.equal(cellOn(history, "2026-11-10").state, "missed"); // a Tuesday, scheduled back then
  assert.equal(cellOn(history, "2026-11-17").state, "not_scheduled"); // a Tuesday, no longer scheduled
});

test("the average a day only adds up days measured in the current unit", () => {
  const habit = water({
    startDate: "2026-11-15",
    unit: "glasses",
    targetValue: 8,
    versions: [
      { from: "2026-11-15", targetValue: 2500, unit: "ml", repeatDays: EVERY_DAY },
      { from: "2026-11-17", targetValue: 8, unit: "glasses", repeatDays: EVERY_DAY },
    ],
    logs: [
      { date: "2026-11-15", value: 2500 },
      { date: "2026-11-17", value: 6 },
    ],
  });
  const history = buildHabitHistory(habit, "2026-11-17", 3);
  assert.equal(history.averagePerDay, 6);
});

test("versionOn picks the goal in force on a day and uses the first one for earlier days", () => {
  const versions = habitVersions({
    versions: [
      { from: "2026-11-10", targetValue: 3000, unit: "ml", repeatDays: EVERY_DAY },
      { from: "2026-11-01", targetValue: 2500, unit: "ml", repeatDays: EVERY_DAY },
    ],
  });
  assert.equal(versions[0].from, "2026-11-01"); // sorted by date
  assert.equal(versionOn(versions, "2026-10-20").targetValue, 2500);
  assert.equal(versionOn(versions, "2026-11-09").targetValue, 2500);
  assert.equal(versionOn(versions, "2026-11-10").targetValue, 3000);
});

test("addHabitVersion replaces a change made the same day and never goes before the first version", () => {
  const habit = { versions: [{ from: "2026-11-01", targetValue: 2500, unit: "ml", repeatDays: EVERY_DAY }] };
  const goal = (targetValue) => ({ targetValue, unit: "ml", repeatDays: EVERY_DAY });

  const once = addHabitVersion(habit, "2026-11-10", goal(3000));
  const twice = addHabitVersion({ versions: once }, "2026-11-10", goal(3500));
  assert.deepEqual(twice.map((v) => [v.from, v.targetValue]), [["2026-11-01", 2500], ["2026-11-10", 3500]]);

  const early = addHabitVersion(habit, "2026-10-01", goal(2000));
  assert.deepEqual(early.map((v) => [v.from, v.targetValue]), [["2026-11-01", 2000]]);
});

test("a habit saved without versions keeps its old goal for past days after its first edit", () => {
  const legacy = { targetValue: 2500, unit: "ml", repeatDays: EVERY_DAY };
  const versions = addHabitVersion(legacy, "2026-11-10", { targetValue: 3000, unit: "ml", repeatDays: EVERY_DAY });
  assert.equal(versionOn(versions, "2026-11-01").targetValue, 2500);
  assert.equal(versionOn(versions, "2026-11-10").targetValue, 3000);
});

test("streaks skip days the habit isn't scheduled and don't break on today before it is done", () => {
  // Mon/Wed/Fri habit. Met on Mon 2, Wed 4, Fri 6, Mon 9 and Wed 11 Nov; Fri 13 missed;
  // met Mon 16. Today is Tue 17 (not scheduled).
  const habit = {
    goalType: "completion",
    targetValue: 1,
    unit: "session",
    repeatDays: ["mon", "wed", "fri"],
    startDate: "2026-11-02",
    logs: ["2026-11-02", "2026-11-04", "2026-11-06", "2026-11-09", "2026-11-11", "2026-11-16"].map((date) => ({
      date,
      value: 1,
    })),
  };
  assert.deepEqual(buildHabitStreaks(habit, "2026-11-17"), { current: 1, best: 5 });

  // Wed 18: scheduled, not done yet. The streak stays at 1 until the day is over.
  assert.deepEqual(buildHabitStreaks(habit, "2026-11-18"), { current: 1, best: 5 });
  // Thu 19: Wed 18 is now missed, so the streak is broken.
  assert.deepEqual(buildHabitStreaks(habit, "2026-11-19"), { current: 0, best: 5 });
});

test("streaks use the goal in force each day", () => {
  const habit = water({
    startDate: "2026-11-15",
    targetValue: 3000,
    versions: [
      { from: "2026-11-15", targetValue: 2000, unit: "ml", repeatDays: EVERY_DAY },
      { from: "2026-11-17", targetValue: 3000, unit: "ml", repeatDays: EVERY_DAY },
    ],
    logs: [
      { date: "2026-11-15", value: 2000 },
      { date: "2026-11-16", value: 2000 },
      { date: "2026-11-17", value: 3000 },
    ],
  });
  assert.deepEqual(buildHabitStreaks(habit, "2026-11-17"), { current: 3, best: 3 });
});

test("the history includes the streak", () => {
  const habit = water({ startDate: "2026-11-16", logs: [{ date: "2026-11-16", value: 2500 }] });
  assert.deepEqual(buildHabitHistory(habit, "2026-11-17").streak, { current: 1, best: 1 });
});

test("validateHabit starts a habit today unless a start date is given, and rejects a future one", () => {
  assert.equal(validateHabit({ name: "Run" }, NOW).value.startDate, "2026-11-17");
  assert.equal(validateHabit({ name: "Run", startDate: "2026-11-18" }, NOW).value.startDate, "2026-11-18"); // a time zone ahead
  assert.ok(validateHabit({ name: "Run", startDate: "2026-11-20" }, NOW).errors.startDate);
  assert.ok(validateHabit({ name: "Run", startDate: "17/11/2026" }, NOW).errors.startDate);
});

test("validateHabit keeps a quick-add amount only for measurable habits", () => {
  const measured = validateHabit({ name: "Water", goalType: "measurable", targetValue: 2500, unit: "ml", quickAddAmount: 330 }, NOW);
  assert.deepEqual(measured.errors, {});
  assert.equal(measured.value.quickAddAmount, 330);

  assert.equal(validateHabit({ name: "Stretch", quickAddAmount: 5 }, NOW).value.quickAddAmount, null);
  assert.equal(validateHabit({ name: "Water", goalType: "measurable", targetValue: 2500, unit: "ml", quickAddAmount: null }, NOW).value.quickAddAmount, null);
  assert.ok(validateHabit({ name: "Water", goalType: "measurable", targetValue: 2500, unit: "ml", quickAddAmount: 0 }, NOW).errors.quickAddAmount);
  assert.ok(validateHabit({ name: "Water", goalType: "measurable", targetValue: 2500, unit: "ml", quickAddAmount: "330" }, NOW).errors.quickAddAmount);
});

test("validateHabitPatch returns the day a change applies from, and clears quick-add for a tick habit", () => {
  const existing = { goalType: "measurable", targetValue: 2500, unit: "ml", quickAddAmount: 330 };

  const dated = validateHabitPatch({ targetValue: 3000, date: "2026-11-17" }, existing, NOW);
  assert.deepEqual(dated.errors, {});
  assert.equal(dated.effectiveDate, "2026-11-17");
  assert.equal(validateHabitPatch({ targetValue: 3000 }, existing, NOW).effectiveDate, "2026-11-17");
  assert.ok(validateHabitPatch({ targetValue: 3000, date: "2026-12-01" }, existing, NOW).errors.date);

  const toTick = validateHabitPatch({ goalType: "completion" }, existing, NOW);
  assert.deepEqual(toTick.errors, {});
  assert.equal(toTick.value.quickAddAmount, null);
  assert.equal(toTick.value.targetValue, 1);

  assert.equal(validateHabitPatch({ quickAddAmount: 250 }, existing, NOW).value.quickAddAmount, 250);
  assert.ok(validateHabitPatch({ quickAddAmount: -1 }, existing, NOW).errors.quickAddAmount);
});

test("validateHabitProgress allows past days and today, and rejects the future", () => {
  assert.deepEqual(validateHabitProgress({ date: "2026-10-01", value: 1 }, NOW).errors, {});
  assert.deepEqual(validateHabitProgress({ date: "2026-11-18", value: 1 }, NOW).errors, {}); // a time zone ahead
  assert.ok(validateHabitProgress({ date: "2026-11-19", value: 1 }, NOW).errors.date);
  assert.equal(validateHabitProgress({ value: 1 }, NOW).value.date, "2026-11-17");
});
