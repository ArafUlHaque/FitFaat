import { ApiError } from "../../utils/ApiError.js";
import { Habit } from "./habit.model.js";
import {
  buildHabitHistory,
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

  const habit = await Habit.create({ user: req.userId, ...value });
  res.status(201).json({
    success: true,
    data: {
      habit: toHabitSummary(habit),
      history: buildHabitHistory(habit),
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
export async function updateHabit(req, res) {
  const habit = await findOwnHabit(req);
  const { errors, value } = validateHabitPatch(req.body, habit);
  failIfInvalid(errors);

  Object.assign(habit, value);
  await habit.save();

  res.json({
    success: true,
    data: {
      habit: toHabitSummary(habit),
      history: buildHabitHistory(habit),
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
export async function recordHabitProgress(req, res) {
  const { errors, value } = validateHabitProgress(req.body);
  failIfInvalid(errors);

  const habit = await findOwnHabit(req);
  const existing = habit.logs.find((l) => l.date === value.date);
  const currentVal = existing ? existing.value : 0;
  const nextVal = value.delta !== undefined ? currentVal + value.delta : value.value;

  if (nextVal <= 0) {
    habit.logs = habit.logs.filter((l) => l.date !== value.date);
  } else if (existing) {
    existing.value = nextVal;
  } else {
    habit.logs.push({ date: value.date, value: nextVal });
  }

  await habit.save();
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
  const habit = await findOwnHabit(req);
  habit.dismissedReminderDate = trimmedDate;
  await habit.save();

  res.json({ success: true, data: { habit: toHabitSummary(habit, trimmedDate) } });
}