import mongoose from "mongoose";
import { cleanJSON } from "../../utils/cleanJSON.js";
import { daySchema } from "./programme.model.js";

// Collection: "programmeversions" (requirement 4.8). One document per saved version
// of a programme: a full copy of its schedule (and quiz answers) at that point.
// Versions are only ever added, never changed: there is no route that updates one,
// so earlier versions stay exactly as they were saved.

export const VERSION_REASONS = ["created", "edited", "equipment", "time", "missed", "restored"];

const versionSchema = new mongoose.Schema(
  {
    programme: { type: mongoose.Schema.Types.ObjectId, ref: "Programme", required: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    number: { type: Number, required: true, min: 1 }, // 1, 2, 3 ... per programme
    // Why this version exists: first save, an edit by hand, one of the three
    // adjustments, or an older version brought back.
    reason: { type: String, enum: VERSION_REASONS, required: true },
    summary: { type: String, required: true, trim: true }, // e.g. "Fitted into 45 minutes"
    // The changes the user accepted, each with its explanation ("why"). Empty for
    // the first version, edits by hand and restores.
    changes: { type: [mongoose.Schema.Types.Mixed], default: [] },
    restoredFrom: { type: Number, default: null }, // the version number a restore copied
    schedule: { type: [daySchema], required: true },
    // The programme's quiz answers at this version (a custom programme has none).
    // Adjustments can change equipment, sessionMinutes and trainingDays.
    answers: { type: mongoose.Schema.Types.Mixed, default: undefined },
  },
  { timestamps: { createdAt: true, updatedAt: false }, toJSON: cleanJSON },
);

// One number per programme. If two saves race, the second fails here instead of
// writing a second "version 3".
versionSchema.index({ programme: 1, number: -1 }, { unique: true });

export const ProgrammeVersion = mongoose.model("ProgrammeVersion", versionSchema);
