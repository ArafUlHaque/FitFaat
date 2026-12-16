import mongoose from "mongoose";
import { cleanJSON } from "../../utils/cleanJSON.js";
import { WEEKDAYS } from "./programme.constants.js";

// Collection: "programmes". A programme the user generated from the quiz, reviewed and
// saved, or one they built themselves from scratch ("custom").

// Only a generated programme has a template and quiz answers.
function isGenerated() {
  return this.source !== "custom";
}

const exerciseSchema = new mongoose.Schema(
  {
    pattern: { type: String }, // e.g. "squat", used to offer swaps later
    exerciseId: { type: Number, required: true }, // wger exercise id
    name: { type: String, required: true, trim: true },
    sets: { type: Number, required: true, min: 1, max: 10 },
    reps: { type: String, required: true, trim: true },
    restSeconds: { type: Number, required: true, min: 0, max: 600 },
  },
  { _id: false },
);

// Exported: programme versions (4.8) keep a copy of the schedule in the same shape.
export const daySchema = new mongoose.Schema(
  {
    weekday: { type: String, enum: WEEKDAYS, required: true },
    title: { type: String, required: true, trim: true },
    exercises: { type: [exerciseSchema], required: true },
  },
  { _id: false },
);

const programmeSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    // "generated": from the quiz and a template. "custom": built by the user, any days.
    source: { type: String, enum: ["generated", "custom"], default: "generated" },
    templateKey: { type: String, required: isGenerated },
    // The quiz answers the programme was generated from (a custom programme has none).
    answers: {
      goal: { type: String, required: isGenerated },
      experience: { type: String, required: isGenerated },
      equipment: { type: [String], default: undefined },
      daysPerWeek: { type: Number, required: isGenerated },
      // The weekdays the user can train, if they chose them (e.g. ["sat", "sun"]).
      // Left out when they only gave daysPerWeek.
      trainingDays: { type: [{ type: String, enum: WEEKDAYS }], default: undefined },
      sessionMinutes: { type: Number, required: isGenerated },
    },
    schedule: { type: [daySchema], required: true },
    // When the user last chose this programme for Workouts. The programme with the
    // newest date is their current one (saving a new programme makes it current).
    activatedAt: { type: Date, default: Date.now },
    // The number of the current version (4.8). Every change to the schedule saves a
    // new version in "programmeversions" and moves this on by one. Programmes saved
    // before versions existed have none until their first version is written.
    version: { type: Number, min: 1 },
  },
  { timestamps: true, toJSON: cleanJSON },
);

programmeSchema.index({ user: 1, activatedAt: -1, createdAt: -1 });

export const Programme = mongoose.model("Programme", programmeSchema);
