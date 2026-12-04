import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildHabitHistory,
  getDayStatus,
  getDueReminders,
  isValidISODate,
  toHabitSummary,
} from "../src/modules/habits/habit.rules.js";
import {
  validateHabit,
  validateHabitPatch,
  validateHabitProgress,
  validateHistoryQuery,
} from "../src/modules/habits/habit.validation.js";

test("isValidISODate rejects impossible calendar dates", () => {
  assert.equal(isValidISODate("2026-11-16"), true);
  assert.equal(isValidISODate("2026-13-45"), false);
  assert.equal(isValidISODate("2026-02-29"), false);
  assert.equal(isValidISODate("not-a-date"), false);
});

test("getDayStatus maps progress to to_do, in_progress, and complete", () => {
  assert.equal(getDayStatus(0, 2500), "to_do");
  assert.equal(getDayStatus(1500, 2500), "in_progress");
  assert.equal(getDayStatus(2500, 2500), "complete");
  assert.equal(getDayStatus(3000, 2500), "complete");
});

test("repeatDays marks off-days as not_scheduled and calculates completionRate on scheduled days only", () => {
  const habit = {
    id: "h1",
    name: "Gym",
    goalType: "completion",
    targetValue: 1,
    unit: "session",
    repeatDays: ["mon", "wed", "fri"],
    reminderEnabled: true,
    reminderTime: "09:00",
    logs: [
      { date: "2026-11-16", value: 1 }, // Monday
      { date: "2026-11-18", value: 1 }, // Wednesday
      { date: "2026-11-20", value: 1 }, // Friday
    ],
  };

  // Tuesday 2026-11-17 is not scheduled
  const tuesday = toHabitSummary(habit, "2026-11-17");
  assert.equal(tuesday.today.scheduled, false);
  assert.equal(tuesday.today.status, "not_scheduled");
  assert.equal(tuesday.today.reminderDue, false);

  // Over 7 days (Mon Nov 16 .. Sun Nov 22), 3 scheduled days were all met = 100%
  const history = buildHabitHistory(habit, "2026-11-22", 7);
  assert.equal(history.scheduledDays, 3);
  assert.equal(history.daysMet, 3);
  assert.equal(history.completionRate, 100);
});

test("getDueReminders filters by time, dismissed status, and scheduled day", () => {
  const habits = [
    {
      id: "h1",
      name: "Mobility session",
      goalType: "completion",
      targetValue: 1,
      unit: "session",
      repeatDays: ["mon", "wed", "fri"],
      reminderEnabled: true,
      reminderTime: "18:00",
      dismissedReminderDate: null,
      logs: [],
    },
  ];
  // Monday 2026-11-16 before 18:00 -> not due yet
  assert.equal(getDueReminders(habits, "2026-11-16", "12:00").length, 0);
  // Monday 2026-11-16 at 18:00 -> due
  const due = getDueReminders(habits, "2026-11-16", "18:00");
  assert.equal(due.length, 1);
  assert.equal(due[0].label, "Reminder · Mobility session at 18:00");
  // Tuesday 2026-11-17 -> off day, never due
  assert.equal(getDueReminders(habits, "2026-11-17", "20:00").length, 0);
});

test("validateHabit and validateHabitPatch reject bad types and preserve omitted fields", () => {
  assert.ok(validateHabit({ name: "Mobility", goalType: "completion", targetValue: -5 }).errors.targetValue);
  assert.ok(validateHabit({ name: "Mobility", reminderEnabled: "false" }).errors.reminderEnabled);

  const existing = {
    name: "Water",
    goalType: "measurable",
    targetValue: 2500,
    unit: "ml",
    repeatDays: ["mon", "fri"],
    reminderEnabled: true,
    reminderTime: "09:00",
  };
  const { errors, value } = validateHabitPatch({ targetValue: 3000 }, existing);
  assert.deepEqual(errors, {});
  assert.deepEqual(value, { targetValue: 3000 });

  assert.ok(validateHabitProgress({ date: "2026-13-45", value: 1 }).errors.date);
  assert.ok(validateHistoryQuery({ time: "25:99" }).errors.time);
});