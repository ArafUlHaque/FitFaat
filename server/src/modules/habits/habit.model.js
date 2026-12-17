import mongoose from "mongoose";
import { cleanJSON } from "../../utils/cleanJSON.js";
import { HABIT_TYPES, WEEKDAYS } from "./habit.rules.js";

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const habitLogSchema = new mongoose.Schema(
  {
    date: { type: String, required: true, match: DATE_PATTERN },
    value: { type: Number, required: true, min: 0 },
  },
  { _id: false },
);

// The goal from one day on (habit.rules.js → Goal versions). Past days are judged by the
// goal they had, so editing a habit doesn't rewrite its history.
const habitVersionSchema = new mongoose.Schema(
  {
    from: { type: String, required: true, match: DATE_PATTERN },
    targetValue: { type: Number, required: true, min: 0.01 },
    unit: { type: String, required: true, trim: true, maxlength: 20 },
    repeatDays: { type: [String], enum: WEEKDAYS },
  },
  { _id: false },
);

const habitSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    goalType: { type: String, enum: HABIT_TYPES, default: "completion" },
    targetValue: { type: Number, required: true, min: 0.01, default: 1 },
    unit: { type: String, required: true, trim: true, maxlength: 20, default: "session" },
    // Amount added by the tile's "+" button; null lets the app pick one from the goal.
    quickAddAmount: { type: Number, min: 0.01, default: null },
    repeatDays: { type: [String], enum: WEEKDAYS, default: () => [...WEEKDAYS] },
    reminderEnabled: { type: Boolean, default: false },
    reminderTime: { type: String, default: null },
    dismissedReminderDate: { type: String, default: null },
    // The user's calendar day the habit began. Days before it aren't counted as missed.
    // Older habits have none, and their history is counted as it was before.
    startDate: { type: String, match: DATE_PATTERN, default: null },
    versions: { type: [habitVersionSchema], default: [] },
    logs: { type: [habitLogSchema], default: [] },
  },
  {
    timestamps: true,
    toJSON: cleanJSON,
    // Two saves of the same habit at once (say, two quick "+" taps) can't overwrite each other:
    // the second one fails with a VersionError and the controller tries it again.
    optimisticConcurrency: true,
  },
);

habitSchema.index({ user: 1, createdAt: 1 });

export const Habit = mongoose.model("Habit", habitSchema);
