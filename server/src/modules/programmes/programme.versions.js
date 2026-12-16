import { ApiError } from "../../utils/ApiError.js";
import { ProgrammeVersion } from "./programmeVersion.model.js";

// Writing programme versions (4.8). Used by saving a new programme, editing one,
// adjusting one and restoring an old version.

// What a version keeps from the programme: its schedule and quiz answers.
function snapshot(programme) {
  const plain = programme.toObject();
  return { schedule: plain.schedule, answers: plain.answers };
}

// Programmes saved before versions existed have no version 1. Write it from the
// programme as it is now, dated when the programme was saved. The caller saves the
// programme afterwards (it now has version 1).
export async function ensureFirstVersion(programme) {
  if (programme.version >= 1) return;
  await ProgrammeVersion.create({
    programme: programme._id,
    user: programme.user,
    number: 1,
    reason: "created",
    summary: firstSummary(programme),
    ...snapshot(programme),
    createdAt: programme.createdAt,
  });
  programme.version = 1;
}

export function firstSummary(programme) {
  return programme.source === "custom" ? "Built by you" : "Saved from the programme generator";
}

// Version 1 of a programme that has just been created.
export async function writeFirstVersion(programme) {
  await ProgrammeVersion.create({
    programme: programme._id,
    user: programme.user,
    number: 1,
    reason: "created",
    summary: firstSummary(programme),
    ...snapshot(programme),
  });
}

// Make `schedule` (and `answers`) the programme's current state as a new version,
// then save the programme. The version is written first: if two saves race, the
// unique (programme, number) index rejects the second, and its programme is left
// unchanged.
export async function addVersion(programme, { reason, summary, schedule, answers, changes = [], restoredFrom = null }) {
  await ensureFirstVersion(programme);
  const number = programme.version + 1;
  programme.schedule = schedule;
  if (answers !== undefined) programme.answers = answers;

  try {
    await ProgrammeVersion.create({
      programme: programme._id,
      user: programme.user,
      number,
      reason,
      summary,
      changes,
      restoredFrom,
      ...snapshot(programme),
    });
  } catch (error) {
    if (error?.code === 11000) {
      throw new ApiError(409, "This programme was changed somewhere else at the same time. Reload it and try again.");
    }
    throw error;
  }
  programme.version = number;
  await programme.save();
  return number;
}
