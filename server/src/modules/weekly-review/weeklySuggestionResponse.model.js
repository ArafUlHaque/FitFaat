import mongoose from "mongoose";
import { cleanJSON } from "../../utils/cleanJSON.js";

const weeklySuggestionResponseSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    weekStart: {
      type: Date,
      required: true,
    },
    ruleKey: {
      type: String,
      required: true,
      trim: true,
    },
    status: {
      type: String,
      enum: ["accepted", "dismissed"],
      required: true,
    },
    respondedAt: {
      type: Date,
      default: Date.now,
    },
    completed: {
      type: Boolean,
      default: false,
    },
    completedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: cleanJSON,
  },
);

weeklySuggestionResponseSchema.index({ user: 1, weekStart: 1, ruleKey: 1 }, { unique: true });

export const WeeklySuggestionResponse = mongoose.model(
  "WeeklySuggestionResponse",
  weeklySuggestionResponseSchema,
);
