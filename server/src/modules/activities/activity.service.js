import { ApiError } from "../../utils/ApiError.js";
import { failIfInvalid } from "../../utils/validation.js";
import { MeasurementLog } from "../measurements/measurement.model.js";
import {
  ActivityLog,
  ActivityPreference,
  DEFAULT_DAILY_STEP_GOAL,
  DailySteps,
  MAX_DAILY_STEPS,
  isValidISODate,
} from "./activity.model.js";
import {
  CALORIE_ESTIMATE_NOTE,
  DEFAULT_WEIGHT_KG,
  calculateActivityMetrics,
} from "./activity.calories.js";
import {
  isObjectId,
  validateCreateActivity,
  validateDailyStepGoal,
  validateListActivitiesQuery,
  validateListStepsQuery,
  validateUpdateActivity,
  validateUpsertSteps,
} from "./activity.validation.js";

const round2 = (n) => Math.round(n * 100) / 100;

function addDaysISO(iso, days) {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

function getCurrentWeekRangeUTC() {
  const todayISO = new Date().toISOString().slice(0, 10);
  const [year, month, day] = todayISO.split("-").map(Number);
  const utcDay = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  const daysSinceMonday = (utcDay + 6) % 7;
  const weekStart = addDaysISO(todayISO, -daysSinceMonday);
  const weekEnd = addDaysISO(weekStart, 6);
  return { todayISO, weekStart, weekEnd };
}

/**
 * Resolve the user's latest recorded weight from MeasurementLog, falling back
 * to 70 kg when no valid weight record exists.
 */
export async function resolveUserWeightKg(userId) {
  const latest = await MeasurementLog.findOne({ userId })
    .sort({ date: -1, createdAt: -1 })
    .lean();

  if (latest && typeof latest.weight === "number" && Number.isFinite(latest.weight) && latest.weight > 0) {
    return {
      weightKg: latest.weight,
      weightSource: "measurement",
    };
  }

  return {
    weightKg: DEFAULT_WEIGHT_KG,
    weightSource: "default",
  };
}

export async function getDailyStepGoal(userId) {
  const pref = await ActivityPreference.findOne({ user: userId }).lean();
  if (pref && Number.isInteger(pref.dailyStepGoal)) {
    return pref.dailyStepGoal;
  }
  return DEFAULT_DAILY_STEP_GOAL;
}

export async function updateDailyStepGoal(userId, payload) {
  const { errors, value } = validateDailyStepGoal(payload);
  failIfInvalid(errors);

  const record = await ActivityPreference.findOneAndUpdate(
    { user: userId },
    { $set: { dailyStepGoal: value.dailyStepGoal } },
    { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true },
  );

  return { dailyStepGoal: record.dailyStepGoal };
}

export async function listActivities(userId, query = {}) {
  const { errors, value } = validateListActivitiesQuery(query);
  failIfInvalid(errors);

  const filter = { user: userId };
  if (value.type) filter.type = value.type;
  if (value.startDate || value.endDate) {
    filter.date = {};
    if (value.startDate) filter.date.$gte = value.startDate;
    if (value.endDate) filter.date.$lte = value.endDate;
  }

  const { todayISO, weekStart, weekEnd } = getCurrentWeekRangeUTC();

  const [activities, weekActivities, weekSteps, weightContext, dailyStepGoal] = await Promise.all([
    ActivityLog.find(filter).sort({ date: -1, createdAt: -1 }),
    ActivityLog.find({
      user: userId,
      date: { $gte: weekStart, $lte: weekEnd },
    }).lean(),
    DailySteps.find({
      user: userId,
      date: { $gte: weekStart, $lte: weekEnd },
    }).lean(),
    resolveUserWeightKg(userId),
    getDailyStepGoal(userId),
  ]);

  let totalDurationMinutes = 0;
  let totalDistanceKm = 0;
  let totalEstimatedCalories = 0;

  for (const act of weekActivities) {
    totalDurationMinutes += act.durationMinutes || 0;
    totalDistanceKm += act.distanceKm || 0;
    totalEstimatedCalories += act.estimatedCalories || 0;
  }

  let weeklySteps = 0;
  let todaySteps = 0;
  for (const entry of weekSteps) {
    weeklySteps += entry.steps || 0;
    if (entry.date === todayISO) {
      todaySteps = entry.steps || 0;
    }
  }

  return {
    activities,
    summary: {
      weekStart,
      weekEnd,
      activityCount: weekActivities.length,
      totalDurationMinutes: round2(totalDurationMinutes),
      totalDistanceKm: round2(totalDistanceKm),
      totalEstimatedCalories,
      todaySteps,
      weeklySteps,
      dailyStepGoal,
    },
    weightContext,
    calorieNote: CALORIE_ESTIMATE_NOTE,
  };
}

export async function createActivity(userId, payload) {
  const { errors, value } = validateCreateActivity(payload);
  failIfInvalid(errors);

  const { weightKg, weightSource } = await resolveUserWeightKg(userId);
  const metrics = calculateActivityMetrics({
    type: value.type,
    durationMinutes: value.durationMinutes,
    distanceKm: value.distanceKm,
    weightKg,
  });

  const activity = await ActivityLog.create({
    user: userId,
    type: value.type,
    date: value.date,
    durationMinutes: value.durationMinutes,
    distanceKm: value.distanceKm,
    notes: value.notes,
    ...metrics,
    weightSource,
  });

  return activity;
}

export async function updateActivity(userId, activityId, payload) {
  if (!isObjectId(activityId)) {
    throw new ApiError(400, "Invalid id");
  }

  const { errors, value } = validateUpdateActivity(payload);
  failIfInvalid(errors);

  const existing = await ActivityLog.findOne({ _id: activityId, user: userId });
  if (!existing) {
    throw new ApiError(404, "Activity log not found");
  }

  if (value.type !== undefined) existing.type = value.type;
  if (value.date !== undefined) existing.date = value.date;
  if (value.durationMinutes !== undefined) existing.durationMinutes = value.durationMinutes;
  if (Object.prototype.hasOwnProperty.call(value, "distanceKm")) {
    existing.distanceKm = value.distanceKm;
  }
  if (value.notes !== undefined) existing.notes = value.notes;

  const { weightKg, weightSource } = await resolveUserWeightKg(userId);
  const metrics = calculateActivityMetrics({
    type: existing.type,
    durationMinutes: existing.durationMinutes,
    distanceKm: existing.distanceKm,
    weightKg,
  });

  existing.estimatedCalories = metrics.estimatedCalories;
  existing.isCalorieEstimate = metrics.isCalorieEstimate;
  existing.metUsed = metrics.metUsed;
  existing.weightUsedKg = metrics.weightUsedKg;
  existing.weightSource = weightSource;
  existing.speedKmh = metrics.speedKmh;
  existing.paceMinPerKm = metrics.paceMinPerKm;

  await existing.save();
  return existing;
}

export async function deleteActivity(userId, activityId) {
  if (!isObjectId(activityId)) {
    throw new ApiError(400, "Invalid id");
  }

  const deleted = await ActivityLog.findOneAndDelete({ _id: activityId, user: userId });
  if (!deleted) {
    throw new ApiError(404, "Activity log not found");
  }

  return { deleted: true, id: activityId };
}

export async function listDailySteps(userId, query = {}) {
  const { errors, value } = validateListStepsQuery(query);
  failIfInvalid(errors);

  const todayISO = new Date().toISOString().slice(0, 10);
  const startDate = value.startDate || addDaysISO(todayISO, -(value.days - 1));
  const endDate = value.endDate || todayISO;

  const filter = {
    user: userId,
    date: { $gte: startDate, $lte: endDate },
  };

  const [entries, dailyStepGoal] = await Promise.all([
    DailySteps.find(filter).sort({ date: -1 }),
    getDailyStepGoal(userId),
  ]);
  const totalSteps = entries.reduce((sum, entry) => sum + (entry.steps || 0), 0);

  return {
    steps: entries,
    totalSteps,
    dailyStepGoal,
    range: { startDate, endDate },
  };
}

export async function upsertDailySteps(userId, rawDate, payload) {
  const { errors, value } = validateUpsertSteps(rawDate, payload);
  failIfInvalid(errors);

  if (value.mode === "increment") {
    const existing = await DailySteps.findOne({ user: userId, date: value.date }).lean();
    const nextSteps = (existing ? existing.steps : 0) + value.steps;
    if (nextSteps > MAX_DAILY_STEPS) {
      throw new ApiError(400, "Validation failed", {
        steps: `Total daily steps cannot exceed ${MAX_DAILY_STEPS}`,
      });
    }

    const record = await DailySteps.findOneAndUpdate(
      { user: userId, date: value.date },
      { $set: { steps: nextSteps } },
      { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true },
    );

    return { record, mode: "increment" };
  }

  const record = await DailySteps.findOneAndUpdate(
    { user: userId, date: value.date },
    { $set: { steps: value.steps } },
    { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true },
  );

  return { record, mode: "set" };
}

export async function deleteDailySteps(userId, rawDate) {
  const date = typeof rawDate === "string" ? rawDate.trim() : "";
  if (!isValidISODate(date)) {
    throw new ApiError(400, "Validation failed", {
      date: "date must be a valid YYYY-MM-DD calendar date",
    });
  }

  const deleted = await DailySteps.findOneAndDelete({ user: userId, date });
  if (!deleted) {
    throw new ApiError(404, "Daily steps entry not found");
  }

  return { deleted: true, date };
}
