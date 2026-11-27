import mongoose from "mongoose";
import { cleanJSON } from "../../utils/cleanJSON.js";

// Shared collection: "users". Change fields only after agreeing with the team.
const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 50 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    // Never sent to the client: select: false hides it from normal queries.
    passwordHash: { type: String, required: true, select: false },
  },
  {
    timestamps: true,
    toJSON: {
      // Same as every other model, plus: never send the password hash.
      transform(doc, ret) {
        cleanJSON.transform(doc, ret);
        delete ret.passwordHash;
        return ret;
      },
    },
  },
);

export const User = mongoose.model("User", userSchema);
