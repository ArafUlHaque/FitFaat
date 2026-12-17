import assert from "node:assert/strict";
import { test } from "node:test";
import {
  addAmountFor,
  buildHistoryWeeks,
  changeMessage,
  HABIT_IDEAS,
  splitToday,
  describeCell,
  draftFromHabit,
  emptyDraft,
  formatAmount,
  formatRepeatDays,
  habitDetailLine,
  historyStats,
  localDateISO,
  localTimeHHMM,
  quickStep,
  ringLabel,
  tileSubline,
  todaySummary,
  validateHabitDraft,
  weekdayColumn,
} from "../src/features/habits/habitFormat.js";

function habit(overrides = {}) {
  const { today, ...rest } = overrides;
  return {
    id: "h1",
    name: "Drink water",
    goalType: "measurable",
    targetValue: 2500,
    unit: "ml",
    repeatDays: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"],
    reminderEnabled: true,
    reminderTime: "09:00",
    today: { date: "2026-11-03", scheduled: true, value: 1500, status: "in_progress", progressPercent: 60, ...today },
    ...rest,
  };
}

test("localDateISO and localTimeHHMM use the browser's own calendar day and clock, zero padded", () => {
  const morning = new Date(2026, 0, 5, 7, 4);
  assert.equal(localDateISO(morning), "2026-01-05");
  assert.equal(localTimeHHMM(morning), "07:04");
});

test("weekdayColumn puts Monday first and Sunday last", () => {
  assert.equal(weekdayColumn("2026-11-02"), 0); // Monday
  assert.equal(weekdayColumn("2026-11-08"), 6); // Sunday
});

test("todaySummary counts only the habits due today", () => {
  const habits = [
    habit({ today: { status: "complete" } }),
    habit({ today: { status: "to_do" } }),
    habit({ today: { scheduled: false, status: "not_scheduled" } }),
  ];
  assert.equal(todaySummary("2026-11-03", habits), "Today · Tue 3 Nov · 1 of 2 done");
  assert.equal(todaySummary("2026-11-03", [habits[2]]), "Today · Tue 3 Nov · nothing due today");
  assert.equal(todaySummary("2026-11-03", []), "Today · Tue 3 Nov");
});

test("splitToday separates habits due today from the rest, keeping their order", () => {
  const a = habit({ id: "a" });
  const b = habit({ id: "b", today: { scheduled: false, status: "not_scheduled" } });
  const c = habit({ id: "c" });
  const { dueToday, notToday } = splitToday([a, b, c]);
  assert.deepEqual(dueToday.map((h) => h.id), ["a", "c"]);
  assert.deepEqual(notToday.map((h) => h.id), ["b"]);
});

test("formatAmount adds thousands separators and trims long decimals", () => {
  assert.equal(formatAmount(2500), "2,500");
  assert.equal(formatAmount(0.5), "0.5");
  assert.equal(formatAmount(1.2345), "1.23");
});

test("quickStep picks an easy number about a sixth of the goal", () => {
  assert.equal(quickStep(2500), 250); // water in ml
  assert.equal(quickStep(5), 1); // portions
  assert.equal(quickStep(30), 5); // minutes
  assert.equal(quickStep(10000), 1000); // steps
  assert.equal(quickStep(0.5), 0.13); // small goals use a quarter of the goal
  assert.equal(quickStep(0), 1);
});

test("addAmountFor uses the user's own amount per tap, else one picked from the goal", () => {
  assert.equal(addAmountFor(habit({ quickAddAmount: 330 })), 330);
  assert.equal(addAmountFor(habit({ quickAddAmount: null })), 250);
  assert.equal(addAmountFor(habit()), 250);
});

test("changeMessage describes what changed, naming the day when it isn't today", () => {
  const water = habit();
  const tick = habit({ name: "Lights out", goalType: "completion", targetValue: 1, unit: "session" });
  assert.equal(changeMessage(water, { delta: 250 }, "2026-11-03", "2026-11-03"), "Added 250 ml to Drink water");
  assert.equal(changeMessage(water, { value: 1800 }, "2026-11-02", "2026-11-03"), "Set Drink water to 1,800 ml for Mon 2 Nov");
  assert.equal(changeMessage(water, { value: 0 }, "2026-11-03", "2026-11-03"), "Cleared Drink water");
  assert.equal(changeMessage(tick, { value: 1 }, "2026-11-03", "2026-11-03"), "Marked Lights out done");
  assert.equal(changeMessage(tick, { value: 0 }, "2026-11-01", "2026-11-03"), "Cleared Lights out for Sun 1 Nov");
});

test("formatRepeatDays names common patterns and lists the rest", () => {
  assert.equal(formatRepeatDays(["mon", "tue", "wed", "thu", "fri", "sat", "sun"]), "Every day");
  assert.equal(formatRepeatDays(["mon", "tue", "wed", "thu", "fri"]), "Weekdays");
  assert.equal(formatRepeatDays(["sat", "sun"]), "Weekends");
  assert.equal(formatRepeatDays(["fri", "mon", "wed"]), "Mon, Wed, Fri");
});

test("ringLabel shows a count for small goals and a percentage for big ones", () => {
  assert.equal(ringLabel(habit()), "60%");
  assert.equal(ringLabel(habit({ targetValue: 5, unit: "portions", today: { value: 5, progressPercent: 100 } })), "5 / 5");
  assert.equal(ringLabel(habit({ goalType: "completion", targetValue: 1, unit: "session", today: { value: 0, progressPercent: 0 } })), "0 / 1");
  assert.equal(ringLabel(habit({ goalType: "completion", targetValue: 1, unit: "session", today: { value: 1, progressPercent: 100 } })), "1 / 1");
});

test("tileSubline describes what is left to do today", () => {
  assert.equal(tileSubline(habit()), "1,500 / 2,500 ml");
  assert.equal(tileSubline(habit({ targetValue: 5, unit: "portions" })), "5 portions a day");
  assert.equal(tileSubline(habit({ goalType: "completion", reminderTime: "18:00" })), "Due 18:00");
  assert.equal(tileSubline(habit({ goalType: "completion", reminderTime: null })), "Once a day");
  assert.equal(tileSubline(habit({ today: { status: "not_scheduled" } })), "Not scheduled today");
});

test("habitDetailLine joins the schedule, goal and reminder", () => {
  assert.equal(habitDetailLine(habit()), "Every day · goal 2,500 ml · reminder 09:00");
  assert.equal(
    habitDetailLine(habit({ goalType: "completion", repeatDays: ["sat", "sun"], reminderEnabled: false, reminderTime: null })),
    "Weekends · tick when done",
  );
});

test("buildHistoryWeeks pads the first week so each day sits under its weekday", () => {
  // Wed 4 Nov to Mon 9 Nov: Mon and Tue are empty slots, then six days
  const cells = ["2026-11-04", "2026-11-05", "2026-11-06", "2026-11-07", "2026-11-08", "2026-11-09"].map((date) => ({ date }));
  const weeks = buildHistoryWeeks(cells);
  assert.equal(weeks.length, 2);
  assert.deepEqual(weeks[0].slice(0, 2), [null, null]);
  assert.equal(weeks[0][2].date, "2026-11-04");
  assert.equal(weeks[0][6].date, "2026-11-08");
  assert.equal(weeks[1][0].date, "2026-11-09");
  assert.deepEqual(buildHistoryWeeks([]), []);
});

test("describeCell reads out the day, its state and the amount", () => {
  const water = habit();
  assert.equal(
    describeCell({ date: "2026-11-03", value: 2500, state: "met", isToday: false }, water),
    "Tue 3 Nov: goal met (2,500 ml)",
  );
  assert.equal(describeCell({ date: "2026-11-03", value: 0, state: "missed", isToday: true }, water), "Tue 3 Nov: not done yet");
  assert.equal(describeCell({ date: "2026-11-03", value: 0, state: "missed", isToday: false }, water), "Tue 3 Nov: missed");
});

test("historyStats shows an average for measured habits and a rate for tick habits", () => {
  const measured = historyStats({ days: 28, daysMet: 19, scheduledDays: 28, unit: "ml", averagePerDay: 2180, completionRate: 68 });
  assert.deepEqual(measured, [
    { label: "Last 4 weeks", value: "19 of 28 days" },
    { label: "Average a day", value: "2,180 ml" },
  ]);
  const ticked = historyStats({ days: 28, daysMet: 12, scheduledDays: 20, unit: "session", averagePerDay: 0.6, completionRate: 60 });
  assert.deepEqual(ticked[1], { label: "Completion rate", value: "60%" });
});

test("historyStats adds the streak when the server sends one", () => {
  const base = { days: 28, daysMet: 6, scheduledDays: 10, unit: "ml", averagePerDay: 2000, completionRate: 60 };
  assert.deepEqual(historyStats({ ...base, streak: { current: 6, best: 14 } })[2], { label: "Streak", value: "6 days", note: "Best 14" });
  assert.equal(historyStats({ ...base, streak: { current: 1, best: 1 } })[2].value, "1 day");
  assert.equal(historyStats({ ...base, daysMet: 0, scheduledDays: 1 })[0].value, "0 of 1 day");
  assert.equal(historyStats(base).length, 2);
});

test("describeCell explains days before the habit started", () => {
  assert.equal(
    describeCell({ date: "2026-11-01", value: 0, state: "not_started", isToday: false }, habit()),
    "Sun 1 Nov: before this habit started",
  );
});

test("validateHabitDraft accepts a tick habit with a name and sends the fixed goal of one", () => {
  const { errors, payload } = validateHabitDraft({ ...emptyDraft(), name: "  Mobility session ", reminderTime: "18:00" });
  assert.deepEqual(errors, {});
  assert.equal(payload.name, "Mobility session");
  assert.equal(payload.goalType, "completion");
  assert.equal(payload.targetValue, 1);
  assert.equal(payload.unit, "session");
  assert.equal(payload.reminderTime, "18:00");
  assert.equal(payload.reminderEnabled, true);
  assert.equal(payload.repeatDays.length, 7);
});

test("validateHabitDraft reads a measured goal typed with a thousands comma", () => {
  const { errors, payload } = validateHabitDraft({ ...emptyDraft(), name: "Drink water", goalType: "measurable", target: "2,500", unit: " ml " });
  assert.deepEqual(errors, {});
  assert.equal(payload.targetValue, 2500);
  assert.equal(payload.unit, "ml");
  assert.equal(payload.quickAddAmount, null);
  assert.equal(payload.reminderTime, null);
  assert.equal(payload.reminderEnabled, false);
});

test("validateHabitDraft keeps the days in week order", () => {
  const { payload } = validateHabitDraft({ ...emptyDraft(), name: "Run", repeatDays: ["fri", "mon", "wed"] });
  assert.deepEqual(payload.repeatDays, ["mon", "wed", "fri"]);
});

test("validateHabitDraft rejects a missing name, a name over 60 characters, and no days", () => {
  assert.ok(validateHabitDraft({ ...emptyDraft(), name: "   " }).errors.name);
  assert.ok(validateHabitDraft({ ...emptyDraft(), name: "x".repeat(61) }).errors.name);
  assert.ok(validateHabitDraft({ ...emptyDraft(), name: "Run", repeatDays: [] }).errors.repeatDays);
});

test("validateHabitDraft rejects a goal of zero, a negative or non-numeric goal, and a missing unit", () => {
  const base = { ...emptyDraft(), name: "Water", goalType: "measurable", unit: "ml" };
  assert.ok(validateHabitDraft({ ...base, target: "0" }).errors.targetValue);
  assert.ok(validateHabitDraft({ ...base, target: "-5" }).errors.targetValue);
  assert.ok(validateHabitDraft({ ...base, target: "lots" }).errors.targetValue);
  assert.ok(validateHabitDraft({ ...base, target: "" }).errors.targetValue);
  assert.ok(validateHabitDraft({ ...base, target: "2500", unit: "  " }).errors.unit);
  assert.ok(validateHabitDraft({ ...base, target: "2500", unit: "x".repeat(21) }).errors.unit);
});

test("validateHabitDraft ignores the goal fields for a tick habit", () => {
  const { errors } = validateHabitDraft({ ...emptyDraft(), name: "Stretch", goalType: "completion", target: "abc", unit: "" });
  assert.deepEqual(errors, {});
});

test("validateHabitDraft rejects a reminder that is not a 24-hour time", () => {
  assert.ok(validateHabitDraft({ ...emptyDraft(), name: "Run", reminderTime: "25:00" }).errors.reminderTime);
  assert.ok(validateHabitDraft({ ...emptyDraft(), name: "Run", reminderTime: "6pm" }).errors.reminderTime);
});

test("draftFromHabit fills the edit form from a saved habit", () => {
  const draft = draftFromHabit(habit());
  assert.equal(draft.name, "Drink water");
  assert.equal(draft.goalType, "measurable");
  assert.equal(draft.target, "2500");
  assert.equal(draft.unit, "ml");
  assert.equal(draft.reminderTime, "09:00");

  const ticked = draftFromHabit(habit({ goalType: "completion", targetValue: 1, unit: "session", reminderTime: null }));
  assert.equal(ticked.target, "");
  assert.equal(ticked.unit, "");
  assert.equal(ticked.reminderTime, "");
});

test("validateHabitDraft reads an optional amount per tap for measured habits only", () => {
  const base = { ...emptyDraft(), name: "Water", goalType: "measurable", target: "2500", unit: "ml" };
  assert.equal(validateHabitDraft({ ...base, quickAdd: "330" }).payload.quickAddAmount, 330);
  assert.equal(validateHabitDraft({ ...base, quickAdd: "1,000" }).payload.quickAddAmount, 1000);
  assert.ok(validateHabitDraft({ ...base, quickAdd: "0" }).errors.quickAddAmount);
  assert.ok(validateHabitDraft({ ...base, quickAdd: "a glass" }).errors.quickAddAmount);
  assert.equal(validateHabitDraft({ ...emptyDraft(), name: "Stretch", quickAdd: "abc" }).payload.quickAddAmount, null);
});

test("every habit idea passes the form's own checks", () => {
  for (const idea of HABIT_IDEAS) {
    assert.deepEqual(validateHabitDraft(idea.draft).errors, {}, idea.label);
  }
});

test("draftFromHabit fills the amount per tap when one was set", () => {
  assert.equal(draftFromHabit(habit({ quickAddAmount: 330 })).quickAdd, "330");
  assert.equal(draftFromHabit(habit({ quickAddAmount: null })).quickAdd, "");
});
