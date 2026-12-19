import mongoose from "mongoose";
import { isText, trimText } from "../../utils/validation.js";
import {
  ACTIVITY_TYPES,
  MAX_DAILY_STEP_GOAL,
  MAX_DAILY_STEPS,
  MAX_DISTANCE_KM,
  MAX_DURATION_MINUTES,
  MAX_NOTES_LENGTH,
  MIN_DAILY_STEP_GOAL,
  isValidISODate,
} from "./activity.model.js";

export function isObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

export function validateCreateActivity(body) {
  const errors = {};
  const data = body && typeof body === "object" ? body : {};

  if (!ACTIVITY_TYPES.includes(data.type)) {
    errors.type = `type must be one of: ${ACTIVITY_TYPES.join(", ")}`;
  }

  const date = trimText(data.date);
  if (!isValidISODate(date)) {
    errors.date = "date must be a valid YYYY-MM-DD calendar date";
  }

  const durationMinutes = Number(data.durationMinutes);
  if (
    data.durationMinutes === undefined ||
    data.durationMinutes === null ||
    data.durationMinutes === "" ||
    !Number.isFinite(durationMinutes) ||
    durationMinutes <= 0 ||
    durationMinutes > MAX_DURATION_MINUTES
  ) {
    errors.durationMinutes = `durationMinutes must be a number greater than 0 and at most ${MAX_DURATION_MINUTES}`;
  }

  let distanceKm = null;
  if (data.distanceKm !== undefined && data.distanceKm !== null && data.distanceKm !== "") {
    const parsedDistance = Number(data.distanceKm);
    if (!Number.isFinite(parsedDistance) || parsedDistance < 0 || parsedDistance > MAX_DISTANCE_KM) {
      errors.distanceKm = `distanceKm must be a non-negative number up to ${MAX_DISTANCE_KM}`;
    } else {
      distanceKm = parsedDistance;
    }
  }

  let notes = "";
  if (data.notes !== undefined && data.notes !== null) {
    if (typeof data.notes !== "string") {
      errors.notes = "notes must be a string";
    } else if (!isText(data.notes, 0, MAX_NOTES_LENGTH)) {
      errors.notes = `notes must be at most ${MAX_NOTES_LENGTH} characters`;
    } else {
      notes = data.notes.trim();
    }
  }

  return {
    errors,
    value: {
      type: data.type,
      date,
      durationMinutes,
      distanceKm,
      notes,
    },
  };
}

export function validateUpdateActivity(body) {
  const errors = {};
  const data = body && typeof body === "object" ? body : {};
  const value = {};

  const updatableKeys = ["type", "date", "durationMinutes", "distanceKm", "notes"];
  const hasAny = updatableKeys.some((k) => Object.prototype.hasOwnProperty.call(data, k));
  if (!hasAny) {
    errors.body = "Provide at least one field to update (type, date, durationMinutes, distanceKm, notes)";
    return { errors, value };
  }

  if (Object.prototype.hasOwnProperty.call(data, "type")) {
    if (!ACTIVITY_TYPES.includes(data.type)) {
      errors.type = `type must be one of: ${ACTIVITY_TYPES.join(", ")}`;
    } else {
      value.type = data.type;
    }
  }

  if (Object.prototype.hasOwnProperty.call(data, "date")) {
    const date = trimText(data.date);
    if (!isValidISODate(date)) {
      errors.date = "date must be a valid YYYY-MM-DD calendar date";
    } else {
      value.date = date;
    }
  }

  if (Object.prototype.hasOwnProperty.call(data, "durationMinutes")) {
    const durationMinutes = Number(data.durationMinutes);
    if (
      data.durationMinutes === null ||
      data.durationMinutes === "" ||
      !Number.isFinite(durationMinutes) ||
      durationMinutes <= 0 ||
      durationMinutes > MAX_DURATION_MINUTES
    ) {
      errors.durationMinutes = `durationMinutes must be a number greater than 0 and at most ${MAX_DURATION_MINUTES}`;
    } else {
      value.durationMinutes = durationMinutes;
    }
  }

  if (Object.prototype.hasOwnProperty.call(data, "distanceKm")) {
    if (data.distanceKm === null || data.distanceKm === "") {
      value.distanceKm = null;
    } else {
      const parsedDistance = Number(data.distanceKm);
      if (!Number.isFinite(parsedDistance) || parsedDistance < 0 || parsedDistance > MAX_DISTANCE_KM) {
        errors.distanceKm = `distanceKm must be a non-negative number up to ${MAX_DISTANCE_KM}`;
      } else {
        value.distanceKm = parsedDistance;
      }
    }
  }

  if (Object.prototype.hasOwnProperty.call(data, "notes")) {
    if (data.notes === null) {
      value.notes = "";
    } else if (typeof data.notes !== "string") {
      errors.notes = "notes must be a string";
    } else if (!isText(data.notes, 0, MAX_NOTES_LENGTH)) {
      errors.notes = `notes must be at most ${MAX_NOTES_LENGTH} characters`;
    } else {
      value.notes = data.notes.trim();
    }
  }

  return { errors, value };
}

export function validateListActivitiesQuery(query) {
  const errors = {};
  const q = query && typeof query === "object" ? query : {};
  const value = {};

  if (q.type !== undefined && q.type !== "") {
    if (!ACTIVITY_TYPES.includes(q.type)) {
      errors.type = `type must be one of: ${ACTIVITY_TYPES.join(", ")}`;
    } else {
      value.type = q.type;
    }
  }

  if (q.startDate !== undefined && q.startDate !== "") {
    const startDate = trimText(q.startDate);
    if (!isValidISODate(startDate)) {
      errors.startDate = "startDate must be a valid YYYY-MM-DD calendar date";
    } else {
      value.startDate = startDate;
    }
  }

  if (q.endDate !== undefined && q.endDate !== "") {
    const endDate = trimText(q.endDate);
    if (!isValidISODate(endDate)) {
      errors.endDate = "endDate must be a valid YYYY-MM-DD calendar date";
    } else {
      value.endDate = endDate;
    }
  }

  if (value.startDate && value.endDate && value.startDate > value.endDate) {
    errors.dateRange = "startDate must be on or before endDate";
  }

  return { errors, value };
}

export function validateListStepsQuery(query) {
  const errors = {};
  const q = query && typeof query === "object" ? query : {};
  const value = { days: 14 };

  if (q.days !== undefined && q.days !== "") {
    const days = Number(q.days);
    if (!Number.isInteger(days) || days < 1 || days > 365) {
      errors.days = "days must be an integer between 1 and 365";
    } else {
      value.days = days;
    }
  }

  if (q.startDate !== undefined && q.startDate !== "") {
    const startDate = trimText(q.startDate);
    if (!isValidISODate(startDate)) {
      errors.startDate = "startDate must be a valid YYYY-MM-DD calendar date";
    } else {
      value.startDate = startDate;
    }
  }

  if (q.endDate !== undefined && q.endDate !== "") {
    const endDate = trimText(q.endDate);
    if (!isValidISODate(endDate)) {
      errors.endDate = "endDate must be a valid YYYY-MM-DD calendar date";
    } else {
      value.endDate = endDate;
    }
  }

  if (value.startDate && value.endDate && value.startDate > value.endDate) {
    errors.dateRange = "startDate must be on or before endDate";
  }

  return { errors, value };
}

export function validateUpsertSteps(rawDate, body) {
  const errors = {};
  const date = trimText(rawDate);
  if (!isValidISODate(date)) {
    errors.date = "date must be a valid YYYY-MM-DD calendar date";
  }

  const data = body && typeof body === "object" ? body : {};
  const mode = data.mode === "increment" ? "increment" : "set";

  if (data.mode !== undefined && data.mode !== "set" && data.mode !== "increment") {
    errors.mode = "mode must be 'set' or 'increment'";
  }

  const rawSteps = data.steps;
  const parsed = typeof rawSteps === "number" ? rawSteps : Number(rawSteps);
  if (
    rawSteps === undefined ||
    rawSteps === null ||
    rawSteps === "" ||
    !Number.isInteger(parsed) ||
    parsed < 0 ||
    parsed > MAX_DAILY_STEPS
  ) {
    errors.steps = `steps must be an integer between 0 and ${MAX_DAILY_STEPS}`;
  }

  return {
    errors,
    value: {
      date,
      steps: parsed,
      mode,
    },
  };
}

export function validateDailyStepGoal(body) {
  const errors = {};
  const data = body && typeof body === "object" ? body : {};
  const rawGoal = data.dailyStepGoal;
  const parsed = typeof rawGoal === "number" ? rawGoal : Number(rawGoal);

  if (
    rawGoal === undefined ||
    rawGoal === null ||
    rawGoal === "" ||
    !Number.isInteger(parsed) ||
    parsed < MIN_DAILY_STEP_GOAL ||
    parsed > MAX_DAILY_STEP_GOAL
  ) {
    errors.dailyStepGoal = `dailyStepGoal must be an integer between ${MIN_DAILY_STEP_GOAL} and ${MAX_DAILY_STEP_GOAL}`;
  }

  return {
    errors,
    value: {
      dailyStepGoal: parsed,
    },
  };
}
