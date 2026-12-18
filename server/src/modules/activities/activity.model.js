import mongoose from "mongoose";
import { cleanJSON } from "../../utils/cleanJSON.js";

export const ACTIVITY_TYPES = ["walking", "running", "cycling", "other"];
export const WEIGHT_SOURCES = ["measurement", "default"];
export const MAX_DURATION_MINUTES = 1440;
export const MAX_DISTANCE_KM = 1000;
export const MAX_NOTES_LENGTH = 300;
export const MAX_DAILY_STEPS = 200000;
export const DEFAULT_DAILY_STEP_GOAL = 8000;
export const MIN_DAILY_STEP_GOAL = 100;
export const MAX_DAILY_STEP_GOAL = 200000;

export function isValidISODate(raw) {
  if (typeof raw !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return false;
  const [year, month, day] = raw.split("-").map(Number);
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

const isoDateValidator = {
  validator: isValidISODate,
  message: "date must be a valid YYYY-MM-DD calendar date",
};

const activityLogSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: ACTIVITY_TYPES,
      required: true,
    },
    date: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
      validate: isoDateValidator,
    },
    durationMinutes: {
      type: Number,
      required: true,
      min: [0.01, "durationMinutes must be greater than 0"],
      max: [MAX_DURATION_MINUTES, `durationMinutes must be at most ${MAX_DURATION_MINUTES}`],
    },
    distanceKm: {
      type: Number,
      default: null,
      min: [0, "distanceKm cannot be negative"],
      max: [MAX_DISTANCE_KM, `distanceKm must be at most ${MAX_DISTANCE_KM}`],
    },
    notes: {
      type: String,
      default: "",
      trim: true,
      maxlength: [MAX_NOTES_LENGTH, `notes must be at most ${MAX_NOTES_LENGTH} characters`],
    },
    estimatedCalories: {
      type: Number,
      required: true,
      min: 0,
    },
    isCalorieEstimate: {
      type: Boolean,
      default: true,
    },
    metUsed: {
      type: Number,
      required: true,
      min: 0,
    },
    weightUsedKg: {
      type: Number,
      required: true,
      min: 1,
    },
    weightSource: {
      type: String,
      enum: WEIGHT_SOURCES,
      required: true,
    },
    paceMinPerKm: {
      type: Number,
      default: null,
      min: 0,
    },
    speedKmh: {
      type: Number,
      default: null,
      min: 0,
    },
  },
  {
    timestamps: true,
    toJSON: cleanJSON,
  },
);

activityLogSchema.index({ user: 1, date: -1, createdAt: -1 });

const dailyStepsSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    date: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
      validate: isoDateValidator,
    },
    steps: {
      type: Number,
      required: true,
      min: [0, "steps cannot be negative"],
      max: [MAX_DAILY_STEPS, `steps must be at most ${MAX_DAILY_STEPS}`],
      validate: {
        validator: Number.isInteger,
        message: "steps must be an integer",
      },
    },
  },
  {
    timestamps: true,
    toJSON: cleanJSON,
  },
);

dailyStepsSchema.index({ user: 1, date: 1 }, { unique: true });

const activityPreferenceSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },
    dailyStepGoal: {
      type: Number,
      default: DEFAULT_DAILY_STEP_GOAL,
      min: [MIN_DAILY_STEP_GOAL, `dailyStepGoal must be at least ${MIN_DAILY_STEP_GOAL}`],
      max: [MAX_DAILY_STEP_GOAL, `dailyStepGoal must be at most ${MAX_DAILY_STEP_GOAL}`],
      validate: {
        validator: Number.isInteger,
        message: "dailyStepGoal must be an integer",
      },
    },
  },
  {
    timestamps: true,
    toJSON: cleanJSON,
  },
);

export const ActivityLog = mongoose.model("ActivityLog", activityLogSchema);
export const DailySteps = mongoose.model("DailySteps", dailyStepsSchema);
export const ActivityPreference = mongoose.model("ActivityPreference", activityPreferenceSchema);
