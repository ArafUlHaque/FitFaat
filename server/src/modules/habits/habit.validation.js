import { HABIT_TYPES, isValidISODate, todayLocalISO, WEEKDAYS } from "./habit.rules.js";

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

const isText = (s, min, max) =>
  typeof s === "string" && s.trim().length >= min && s.trim().length <= max;
const isPositiveNumber = (n, max = 100000) =>
  typeof n === "number" && Number.isFinite(n) && n > 0 && n <= max;
const isNonNegativeNumber = (n, max = 100000) =>
  typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= max;

function parseRepeatDays(raw, errors) {
  if (
    !Array.isArray(raw) ||
    raw.length < 1 ||
    raw.some((d) => typeof d !== "string" || !WEEKDAYS.includes(d))
  ) {
    errors.repeatDays = `repeatDays must be a non-empty list using: ${WEEKDAYS.join(", ")}`;
    return null;
  }
  return [...new Set(raw)].sort((a, b) => WEEKDAYS.indexOf(a) - WEEKDAYS.indexOf(b));
}

function parseReminderTime(raw, errors) {
  if (raw === null || raw === "") return null;
  if (typeof raw !== "string" || !TIME_PATTERN.test(raw.trim())) {
    errors.reminderTime = "Reminder time must be in 24-hour HH:MM format, e.g. 09:00";
    return null;
  }
  return raw.trim();
}

export function validateHabit(body = {}) {
  const errors = {};

  if (!isText(body.name, 1, 60)) {
    errors.name = "Habit name is required (1 to 60 characters)";
  }

  const goalType = body.goalType ?? "completion";
  if (!HABIT_TYPES.includes(goalType)) {
    errors.goalType = `goalType must be one of: ${HABIT_TYPES.join(", ")}`;
  }

  let targetValue = 1;
  let unit = "session";

  if (goalType === "completion") {
    if (body.targetValue !== undefined && body.targetValue !== 1) {
      errors.targetValue = "targetValue for a completion habit must be 1";
    }
    if (body.unit !== undefined) {
      if (!isText(body.unit, 1, 20)) errors.unit = "unit must be 1 to 20 characters";
      else unit = body.unit.trim();
    }
  } else if (goalType === "measurable") {
    if (!isPositiveNumber(body.targetValue, 100000)) {
      errors.targetValue = "Daily goal must be a number greater than zero";
    } else {
      targetValue = body.targetValue;
    }
    if (!isText(body.unit, 1, 20)) {
      errors.unit = "Unit is required (e.g. ml, portions, mins)";
    } else {
      unit = body.unit.trim();
    }
  }

  let repeatDays = [...WEEKDAYS];
  if (body.repeatDays !== undefined) {
    const parsed = parseRepeatDays(body.repeatDays, errors);
    if (parsed) repeatDays = parsed;
  }

  let reminderTime = null;
  if (body.reminderTime !== undefined) {
    reminderTime = parseReminderTime(body.reminderTime, errors);
  }

  let reminderEnabled = Boolean(reminderTime);
  if (body.reminderEnabled !== undefined) {
    if (typeof body.reminderEnabled !== "boolean") {
      errors.reminderEnabled = "reminderEnabled must be true or false";
    } else {
      reminderEnabled = body.reminderEnabled;
    }
  }

  return {
    errors,
    value: {
      name: body.name?.trim?.(),
      goalType,
      targetValue,
      unit,
      repeatDays,
      reminderEnabled,
      reminderTime,
    },
  };
}

// Partial validation for PATCH /api/v1/habits/:id. Only validates and returns supplied fields.
export function validateHabitPatch(body = {}, existingHabit = {}) {
  const errors = {};
  const updates = {};

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    errors.body = "Request body must be a JSON object";
    return { errors, value: updates };
  }

  const allowedFields = [
    "name",
    "goalType",
    "targetValue",
    "unit",
    "repeatDays",
    "reminderEnabled",
    "reminderTime",
  ];
  const providedKeys = allowedFields.filter((key) => body[key] !== undefined);
  if (providedKeys.length === 0) {
    errors.body = "Provide at least one field to update";
    return { errors, value: updates };
  }

  if (body.name !== undefined) {
    if (!isText(body.name, 1, 60)) {
      errors.name = "Habit name must be 1 to 60 characters";
    } else {
      updates.name = body.name.trim();
    }
  }

  const nextGoalType = body.goalType ?? existingHabit.goalType ?? "completion";
  if (body.goalType !== undefined) {
    if (!HABIT_TYPES.includes(body.goalType)) {
      errors.goalType = `goalType must be one of: ${HABIT_TYPES.join(", ")}`;
    } else {
      updates.goalType = body.goalType;
    }
  }

  if (body.targetValue !== undefined) {
    if (nextGoalType === "completion") {
      if (body.targetValue !== 1) {
        errors.targetValue = "targetValue for a completion habit must be 1";
      } else {
        updates.targetValue = 1;
      }
    } else if (!isPositiveNumber(body.targetValue, 100000)) {
      errors.targetValue = "Daily goal must be a number greater than zero";
    } else {
      updates.targetValue = body.targetValue;
    }
  } else if (body.goalType === "completion" && existingHabit.targetValue !== 1) {
    updates.targetValue = 1;
  } else if (body.goalType === "measurable" && existingHabit.goalType === "completion") {
    errors.targetValue = "targetValue is required when switching to a measurable habit";
  }

  if (body.unit !== undefined) {
    if (!isText(body.unit, 1, 20)) {
      errors.unit = "Unit must be 1 to 20 characters";
    } else {
      updates.unit = body.unit.trim();
    }
  } else if (
    body.goalType === "measurable" &&
    existingHabit.goalType === "completion" &&
    (!existingHabit.unit || existingHabit.unit === "session")
  ) {
    errors.unit = "unit is required when switching to a measurable habit";
  }

  if (body.repeatDays !== undefined) {
    const parsed = parseRepeatDays(body.repeatDays, errors);
    if (parsed) updates.repeatDays = parsed;
  }

  if (body.reminderTime !== undefined) {
    updates.reminderTime = parseReminderTime(body.reminderTime, errors);
    if (body.reminderEnabled === undefined && !errors.reminderTime) {
      updates.reminderEnabled = Boolean(updates.reminderTime);
    }
  }

  if (body.reminderEnabled !== undefined) {
    if (typeof body.reminderEnabled !== "boolean") {
      errors.reminderEnabled = "reminderEnabled must be true or false";
    } else {
      updates.reminderEnabled = body.reminderEnabled;
    }
  }

  return { errors, value: updates };
}

export function validateHabitProgress(body = {}) {
  const errors = {};

  const date = body.date === undefined ? todayLocalISO() : body.date;
  if (!isValidISODate(date)) {
    errors.date = "date must be a valid calendar date in YYYY-MM-DD format";
  }

  const hasValue = body.value !== undefined;
  const hasDelta = body.delta !== undefined;

  if (!hasValue && !hasDelta) {
    errors.value = "Provide either value (total for the day) or delta (amount to add)";
  } else if (hasValue && !isNonNegativeNumber(body.value, 100000)) {
    errors.value = "value must be a number of 0 or more";
  } else if (hasDelta && !isPositiveNumber(body.delta, 100000)) {
    errors.delta = "delta must be a number greater than 0";
  }

  return {
    errors,
    value: {
      date: typeof date === "string" ? date.trim() : todayLocalISO(),
      value: hasValue ? body.value : undefined,
      delta: hasDelta ? body.delta : undefined,
    },
  };
}

export function validateHistoryQuery(query = {}) {
  const errors = {};
  const endDate = query.date === undefined ? todayLocalISO() : query.date;
  let days = 28;
  let time = null;

  if (!isValidISODate(endDate)) {
    errors.date = "date must be a valid calendar date in YYYY-MM-DD format";
  }

  if (query.days !== undefined) {
    const parsed = Number(query.days);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 90) {
      errors.days = "days must be a whole number between 1 and 90";
    } else {
      days = parsed;
    }
  }

  if (query.time !== undefined && query.time !== "") {
    if (typeof query.time !== "string" || !TIME_PATTERN.test(query.time.trim())) {
      errors.time = "time must be in 24-hour HH:MM format, e.g. 09:00";
    } else {
      time = query.time.trim();
    }
  }

  return {
    errors,
    value: {
      date: typeof endDate === "string" ? endDate.trim() : todayLocalISO(),
      days,
      time,
    },
  };
}