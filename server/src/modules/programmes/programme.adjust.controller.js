import { ApiError } from "../../utils/ApiError.js";
import { failIfInvalid } from "../../utils/validation.js";
import { isValidISODate, todayISO } from "../workouts/workout.rules.js";
import { WorkoutSession } from "../workouts/workout.model.js";
import { Programme } from "./programme.model.js";
import { applyChanges, emptiedDay, findMissed, missedPatternNote, propose, summarise } from "./programme.adjust.js";
import { dayLabel } from "./programme.rules.js";
import { validateAdjustment, validateProgrammeUpdate, validateVersionSave } from "./programme.validation.js";
import { addVersion, ensureFirstVersion } from "./programme.versions.js";
import { ProgrammeVersion } from "./programmeVersion.model.js";

// Programme adjustment and versions (requirement 4.8).
// Every query includes user: req.userId, so nobody can see or change another
// user's programme or its versions (they get a 404, as if it didn't exist).

async function findOwnProgramme(req) {
  const programme = await Programme.findOne({ _id: req.params.id, user: req.userId });
  if (!programme) throw new ApiError(404, "Programme not found");
  return programme;
}

// The user's local date: ?today=YYYY-MM-DD from the browser, or the server's date.
function userToday(req) {
  const today = req.query?.today;
  if (today === undefined) return todayISO();
  if (!isValidISODate(today)) {
    throw new ApiError(400, "Validation failed", { today: "today must be a date in YYYY-MM-DD format" });
  }
  return today;
}

// Missed days and the 4-week history for one programme. Looks back 5 weeks, so
// a session done later in the oldest week still counts.
async function missedFor(req, programme) {
  const today = userToday(req);
  const sessions = await WorkoutSession.find({ user: req.userId, programme: programme._id })
    .select("weekday date")
    .lean();
  const since = programme.createdAt.toISOString().slice(0, 10);
  return findMissed(programme.schedule, sessions, today, since);
}

// The proposal for validated inputs, with the extra checks that need the programme.
async function buildProposal(req, programme, inputs) {
  const plain = programme.toObject();
  if (inputs.kind === "missed" && !plain.schedule.some((d) => d.weekday === inputs.weekday)) {
    throw new ApiError(400, "Validation failed", { weekday: `${programme.name} has no session on ${inputs.weekday}` });
  }

  const proposal = propose(plain, inputs);
  if (inputs.kind === "missed" && inputs.toWeekday && !proposal.options.includes(inputs.toWeekday)) {
    throw new ApiError(400, "Validation failed", { toWeekday: `${dayLabel(inputs.toWeekday)} already has a session` });
  }
  if (inputs.kind === "missed") {
    const note = missedPatternNote((await missedFor(req, programme)).history, inputs.weekday);
    if (note) proposal.notes.unshift(note);
  }
  // Accepting everything must not leave a day with no exercises.
  const empty = emptiedDay(applyChanges(plain.schedule, proposal.changes));
  if (empty) {
    proposal.notes.push(`Accepting every change would leave ${dayLabel(empty.weekday)} with no exercises, so keep at least one of them.`);
  }
  return proposal;
}

// POST /api/v1/programmes/:id/adjustments/preview
//   { kind: "equipment", missingEquipment } | { kind: "time", sessionMinutes }
//   | { kind: "missed", weekday, toWeekday? }
// Returns the proposed changes, each with its "why". Nothing is saved.
export async function previewAdjustment(req, res) {
  const { errors, value: inputs } = validateAdjustment(req.body);
  failIfInvalid(errors);
  const programme = await findOwnProgramme(req);
  const { answers, ...proposal } = await buildProposal(req, programme, inputs);
  res.json({
    success: true,
    data: { inputs, baseVersion: programme.version ?? 1, summary: proposal.changes.length ? summarise(inputs.kind, inputs, proposal.changes) : null, ...proposal },
  });
}

// POST /api/v1/programmes/:id/versions   body: the preview inputs + accept + baseVersion
// Works the proposal out again from the saved programme (the browser's copy of the
// schedule is never trusted), makes only the accepted changes, and saves the result
// as a new version. Earlier versions are left exactly as they were.
export async function saveAdjustment(req, res) {
  const { errors, value } = validateVersionSave(req.body);
  failIfInvalid(errors);
  const { accept, baseVersion, ...inputs } = value;

  const programme = await findOwnProgramme(req);
  if ((programme.version ?? 1) !== baseVersion) {
    throw new ApiError(409, "This programme has changed since the proposal was made. Look at the new proposal before saving.");
  }

  const proposal = await buildProposal(req, programme, inputs);
  const byId = new Map(proposal.changes.map((c) => [c.id, c]));
  const unknown = accept.filter((id) => !byId.has(id));
  if (unknown.length) {
    throw new ApiError(400, "Validation failed", { accept: `Not in the proposal: ${unknown.join(", ")}` });
  }
  const accepted = proposal.changes.filter((c) => accept.includes(c.id));

  const schedule = applyChanges(programme.toObject().schedule, accepted);
  const empty = emptiedDay(schedule);
  if (empty) {
    throw new ApiError(400, "Validation failed", { accept: `${dayLabel(empty.weekday)} would have no exercises left. Keep at least one.` });
  }
  // The same checks as an edit by hand, against the answers this version will have.
  const checked = validateProgrammeUpdate({ schedule }, proposal.answers ?? {});
  failIfInvalid(checked.errors);

  const number = await addVersion(programme, {
    reason: inputs.kind,
    summary: summarise(inputs.kind, inputs, accepted),
    schedule: checked.value.schedule,
    answers: proposal.answers,
    changes: accepted.map(({ id, type, weekday, before, after, why }) => ({ id, type, weekday, before, after, why })),
  });
  res.status(201).json({ success: true, data: { version: number, programme } });
}

// GET /api/v1/programmes/:id/versions   (newest first, without the schedules)
export async function listVersions(req, res) {
  const programme = await findOwnProgramme(req);
  if (!(programme.version >= 1)) {
    await ensureFirstVersion(programme);
    await programme.save();
  }
  const versions = await ProgrammeVersion.find({ programme: programme._id, user: req.userId })
    .sort({ number: -1 })
    .select("-schedule -answers");
  res.json({ success: true, data: { current: programme.version, versions } });
}

async function findVersion(req, programme) {
  const number = Number(req.params.number);
  if (!Number.isInteger(number) || number < 1) throw new ApiError(404, "Version not found");
  const version = await ProgrammeVersion.findOne({ programme: programme._id, user: req.userId, number });
  if (!version) throw new ApiError(404, "Version not found");
  return version;
}

// GET /api/v1/programmes/:id/versions/:number   (one version with its schedule)
export async function getVersion(req, res) {
  const programme = await findOwnProgramme(req);
  const version = await findVersion(req, programme);
  res.json({ success: true, data: { current: programme.version ?? 1, version } });
}

// POST /api/v1/programmes/:id/versions/:number/restore
// Brings an older version back by copying it into a NEW version, so the history
// still shows everything that happened.
export async function restoreVersion(req, res) {
  const programme = await findOwnProgramme(req);
  const version = await findVersion(req, programme);
  if (version.number === (programme.version ?? 1)) {
    throw new ApiError(400, "Validation failed", { number: "This is already the current version" });
  }
  const old = version.toObject();
  const number = await addVersion(programme, {
    reason: "restored",
    summary: `Restored version ${old.number}`,
    schedule: old.schedule,
    answers: old.answers,
    restoredFrom: old.number,
  });
  res.status(201).json({ success: true, data: { version: number, programme } });
}

// GET /api/v1/programmes/:id/missed?today=YYYY-MM-DD
// Planned days in the last 7 days with no workout, and how often each day was
// missed in the last 4 weeks.
export async function listMissed(req, res) {
  const programme = await findOwnProgramme(req);
  res.json({ success: true, data: await missedFor(req, programme) });
}
