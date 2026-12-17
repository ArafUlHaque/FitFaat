import mongoose from "mongoose";
import { ApiError } from "../../utils/ApiError.js";
import { Habit } from "./habit.model.js";
import {
  addHabitVersion,
  buildHabitHistory,
  habitVersions,
  getDueReminders,
  isValidISODate,
  todayLocalISO,
  toHabitSummary,
} from "./habit.rules.js";
import {
  validateHabit,
  validateHabitPatch,
  validateHabitProgress,
  validateHistoryQuery,
} from "./habit.validation.js";

function failIfInvalid(errors) {
  if (Object.keys(errors).length) throw new ApiError(400, "Validation failed", errors);
}

async function findOwnHabit(req) {
  const habit = await Habit.findOne({ _id: req.params.id, user: req.userId });
  if (!habit) throw new ApiError(404, "Habit not found");
  return habit;
}

// Loads the user's habit, applies `change` and saves it. If another request saved the same habit
// in between (two quick taps), the save fails with a VersionError (habit.model.js) and the change
// is applied again to a fresh copy, so neither request is lost.
async function changeOwnHabit(req, change) {
  for (let attempt = 1; ; attempt += 1) {
    const habit = await findOwnHabit(req);
    change(habit);
    try {
      await habit.save();
      return habit;
    } catch (err) {
      if (!(err instanceof mongoose.Error.VersionError)) throw err;
      if (attempt >= 3) throw new ApiError(409, "This habit was changed at the same time. Try again.");
    }
  }
}

const GOAL_FIELDS = ["goalType", "targetValue", "unit", "repeatDays"];

// GET /api/v1/habits?date=YYYY-MM-DD&time=HH:MM
export async function listHabits(req, res) {
  const { errors, value } = validateHistoryQuery(req.query);
  failIfInvalid(errors);

  const habits = await Habit.find({ user: req.userId }).sort({ createdAt: 1 });
  const summaries = habits.map((h) => toHabitSummary(h, value.date, value.time));
  const completedCount = summaries.filter((s) => s.today.status === "complete").length;

  res.json({
    success: true,
    data: {
      date: value.date,
      completedCount,
      totalCount: summaries.length,
      habits: summaries,
      reminders: getDueReminders(habits, value.date, value.time),
    },
  });
}

// GET /api/v1/habits/reminders?date=YYYY-MM-DD&time=HH:MM
export async function listReminders(req, res) {
  const { errors, value } = validateHistoryQuery(req.query);
  failIfInvalid(errors);

  const habits = await Habit.find({ user: req.userId, reminderEnabled: true }).sort({
    createdAt: 1,
  });

  res.json({
    success: true,
    data: {
      date: value.date,
      reminders: getDueReminders(habits, value.date, value.time),
    },
  });
}

// POST /api/v1/habits
export async function createHabit(req, res) {
  const { errors, value } = validateHabit(req.body);
  failIfInvalid(errors);

  const habit = await Habit.create({
    user: req.userId,
    ...value,
    versions: [
      { from: value.startDate, targetValue: value.targetValue, unit: value.unit, repeatDays: value.repeatDays },
    ],
  });
  res.status(201).json({
    success: true,
    data: {
      habit: toHabitSummary(habit, value.startDate),
      history: buildHabitHistory(habit, value.startDate),
    },
  });
}

// GET /api/v1/habits/:id?date=YYYY-MM-DD&days=28&time=HH:MM
export async function getHabit(req, res) {
  const { errors, value } = validateHistoryQuery(req.query);
  failIfInvalid(errors);

  const habit = await findOwnHabit(req);
  res.json({
    success: true,
    data: {
      habit: toHabitSummary(habit, value.date, value.time),
      history: buildHabitHistory(habit, value.date, value.days),
    },
  });
}

// PATCH /api/v1/habits/:id
// A new goal or schedule applies from `date` (the user's today) on; earlier days keep the old one.
export async function updateHabit(req, res) {
  let effectiveDate;
  const habit = await changeOwnHabit(req, (h) => {
    const { errors, value, effectiveDate: from } = validateHabitPatch(req.body, h);
    failIfInvalid(errors);
    effectiveDate = from;

    const goalChanged = GOAL_FIELDS.some((field) => value[field] !== undefined);
    // Worked out before the update, so a habit saved without versions keeps its old goal for past days.
    const versionsBefore = goalChanged ? habitVersions(h) : null;
    Object.assign(h, value);
    if (goalChanged) {
      h.versions = addHabitVersion({ versions: versionsBefore }, from, {
        targetValue: h.targetValue,
        unit: h.unit,
        repeatDays: h.repeatDays,
      });
    }
  });

  res.json({
    success: true,
    data: {
      habit: toHabitSummary(habit, effectiveDate),
      history: buildHabitHistory(habit, effectiveDate),
    },
  });
}

// DELETE /api/v1/habits/:id
export async function deleteHabit(req, res) {
  const habit = await findOwnHabit(req);
  await habit.deleteOne();
  res.json({ success: true, data: { id: habit.id, deleted: true } });
}

// POST /api/v1/habits/:id/progress
// { value } sets the day's total and { delta } adds to it; a total of 0 clears the day.
// Logging a day before the habit's start date moves the start back to that day.
export async function recordHabitProgress(req, res) {
  const { errors, value } = validateHabitProgress(req.body);
  failIfInvalid(errors);

  const habit = await changeOwnHabit(req, (h) => {
    const existing = h.logs.find((l) => l.date === value.date);
    const currentVal = existing ? existing.value : 0;
    const nextVal = value.delta !== undefined ? currentVal + value.delta : value.value;

    if (nextVal <= 0) {
      h.logs = h.logs.filter((l) => l.date !== value.date);
    } else if (existing) {
      existing.value = nextVal;
    } else {
      h.logs.push({ date: value.date, value: nextVal });
    }

    if (nextVal > 0 && h.startDate && value.date < h.startDate) {
      h.startDate = value.date;
      const versions = habitVersions(h);
      versions[0].from = value.date;
      if (h.versions?.length) h.versions = versions;
    }
  });

  res.json({
    success: true,
    data: {
      habit: toHabitSummary(habit, value.date),
      history: buildHabitHistory(habit, value.date),
    },
  });
}

// POST /api/v1/habits/:id/dismiss-reminder
export async function dismissReminder(req, res) {
  const date = req.body?.date === undefined ? todayLocalISO() : req.body.date;
  if (!isValidISODate(date)) {
    throw new ApiError(400, "Validation failed", {
      date: "date must be a valid calendar date in YYYY-MM-DD format",
    });
  }

  const trimmedDate = date.trim();
  const habit = await changeOwnHabit(req, (h) => {
    h.dismissedReminderDate = trimmedDate;
  });

  res.json({ success: true, data: { habit: toHabitSummary(habit, trimmedDate) } });
}