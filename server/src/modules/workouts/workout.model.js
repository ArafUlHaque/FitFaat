import mongoose from "mongoose";
import { cleanJSON } from "../../utils/cleanJSON.js";
import { EFFORTS, MAX_DURATION_MINUTES, MAX_REPS, MAX_WEIGHT_KG, STATUSES, WEEKDAYS } from "./workout.rules.js";

// Collection: "workoutsessions". One document per workout the user starts.
// Exercises and sets live inside it, so the whole session loads in one read.
// Everything is a copy (name, muscles, plan): changing or deleting the
// programme later never rewrites a saved session (requirement 4.4).

// One set. Empty values are allowed while the user is still typing; a set can
// only be ticked done once weight, reps and effort are filled in.
const setSchema = new mongoose.Schema(
  {
    weightKg: { type: Number, default: null, min: 0, max: MAX_WEIGHT_KG },
    reps: { type: Number, default: null, min: 1, max: MAX_REPS },
    effort: { type: String, enum: EFFORTS, default: null },
    done: { type: Boolean, default: false },
    // When the set was ticked. The client starts the rest timer from this, so
    // the timer survives a page refresh.
    completedAt: { type: Date, default: null },
  },
  { toJSON: cleanJSON }, // keeps an "id" so the client can edit this set
);

// What the programme planned for this exercise, e.g. 3 sets x "8-10" reps, rest 90 s.
const planSchema = new mongoose.Schema(
  {
    sets: { type: Number, required: true },
    reps: { type: String, required: true },
    restSeconds: { type: Number, required: true },
  },
  { _id: false },
);

const exerciseSchema = new mongoose.Schema(
  {
    exerciseId: { type: Number, required: true, min: 1 }, // wger exercise id
    name: { type: String, required: true, trim: true },
    muscles: { type: [String], default: [] }, // from wger; empty if it was down
    plan: { type: planSchema, default: null }, // null for exercises added by hand
    sets: { type: [setSchema], default: [] },
  },
  { toJSON: cleanJSON },
);

const workoutSessionSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ }, // the user's local date
    status: { type: String, enum: STATUSES, default: "in_progress" },

    // Where it came from, if it was started from a saved programme.
    programme: { type: mongoose.Schema.Types.ObjectId, ref: "Programme", default: null },
    weekday: { type: String, enum: WEEKDAYS, default: null },
    programmeVersion: { type: Number, default: null }, // which version of it (4.8)

    startedAt: { type: Date, required: true },
    reopenedAt: { type: Date, default: null }, // set while a finished session is reopened
    finishedAt: { type: Date, default: null },
    durationMinutes: { type: Number, default: null, min: 1, max: MAX_DURATION_MINUTES },
    edited: { type: Boolean, default: false }, // sets changed after finishing ("Edited" badge)

    exercises: { type: [exerciseSchema], default: [] },
  },
  { timestamps: true, toJSON: cleanJSON },
);

// Past sessions list and weekly totals.
workoutSessionSchema.index({ user: 1, status: 1, date: -1 });
// "Last time" lookups for one exercise.
workoutSessionSchema.index({ user: 1, "exercises.exerciseId": 1, status: 1, date: -1 });
// A user can have only one unfinished session at a time. The controller checks
// this first for a friendly message; the index makes it safe if two requests race.
workoutSessionSchema.index(
  { user: 1 },
  { unique: true, partialFilterExpression: { status: "in_progress" }, name: "one_open_session_per_user" },
);

export const WorkoutSession = mongoose.model("WorkoutSession", workoutSessionSchema);
