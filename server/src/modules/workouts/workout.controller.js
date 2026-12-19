import mongoose from "mongoose";
import { ApiError } from "../../utils/ApiError.js";
import { failIfInvalid } from "../../utils/validation.js";
import { toExerciseSummary } from "../exercises/exercise.mapper.js";
import { wgerGet } from "../exercises/wger.client.js";
import { Programme } from "../programmes/programme.model.js";
import { WorkoutSession } from "./workout.model.js";
import {
  checkDoneSet,
  compareExercise,
  DEFAULT_NAME,
  doneSets,
  emptySets,
  MAX_DURATION_MINUTES,
  MAX_EXERCISES,
  MAX_SETS,
  minutesBetween,
  sessionTotals,
  toLastTime,
  volumeChangePercent,
  weekRange,
} from "./workout.rules.js";
import {
  isObjectId,
  validateAddExercise,
  validateListQuery,
  validateSessionPatch,
  validateSetValues,
  validateStart,
  validateSummaryQuery,
} from "./workout.validation.js";

// All routes here use requireAuth, so req.userId is the signed-in user.
// Every query includes user: req.userId, so nobody can see or change another
// user's sessions; someone else's id gets the same 404 as a missing one.

const OPEN_SESSION_EXISTS = "You already have an unfinished workout. Finish or discard it first.";

// ---------- Helpers ----------

// A malformed :id (e.g. "abc") is a 400 "Invalid id" from the error handler,
// the same as /programmes/abc.
async function findOwnSession(req) {
  const session = await WorkoutSession.findOne({ _id: req.params.id, user: req.userId });
  if (!session) throw new ApiError(404, "Workout session not found");
  return session;
}

function findExercise(session, entryId) {
  const exercise = isObjectId(entryId) ? session.exercises.id(entryId) : null;
  if (!exercise) throw new ApiError(404, "This exercise is not in the session");
  return exercise;
}

function findSet(exercise, setId) {
  const set = isObjectId(setId) ? exercise.sets.id(setId) : null;
  if (!set) throw new ApiError(404, "Set not found");
  return set;
}

// Adding or removing exercises and sets is for a live session. A finished
// session can still have its set values edited, but must be reopened first.
function mustBeInProgress(session, action) {
  if (session.status !== "in_progress") throw new ApiError(409, `Reopen the session to ${action}`);
}

async function rejectIfAnotherIsOpen(userId, exceptId = null) {
  const filter = { user: userId, status: "in_progress" };
  if (exceptId) filter._id = { $ne: exceptId };
  const open = await WorkoutSession.findOne(filter).select("_id name");
  if (open) throw new ApiError(409, OPEN_SESSION_EXISTS, { sessionId: open.id, name: open.name });
}

// Save, turning database race errors into clear 409s instead of a 500.
async function save(session) {
  try {
    await session.save();
  } catch (err) {
    if (err.code === 11000) throw new ApiError(409, OPEN_SESSION_EXISTS);
    if (err instanceof mongoose.Error.VersionError) {
      throw new ApiError(409, "This session was changed somewhere else. Reload it and try again.");
    }
    throw err;
  }
}

// Ask wger for an exercise's name and muscles. Returns null if wger is down.
// A 404 (no such exercise) is passed on, because that's the client's mistake.
async function lookUpExercise(exerciseId) {
  try {
    return toExerciseSummary(await wgerGet(`/exerciseinfo/${exerciseId}/`));
  } catch (err) {
    if (err.status === 404) throw new ApiError(404, `Exercise ${exerciseId} was not found in the exercise library`);
    return null;
  }
}

// The session as the API returns it: the saved fields plus totals.
const present = (session) => ({ ...session.toJSON(), totals: sessionTotals(session) });

// The most recent finished session before this one that has a done set of
// this exercise. Null if the user has never done it before.
function findPreviousWithExercise(session, exerciseId) {
  return WorkoutSession.findOne({
    user: session.user,
    status: "completed",
    _id: { $ne: session._id },
    exercises: { $elemMatch: { exerciseId, "sets.done": true } },
    $or: [{ date: { $lt: session.date } }, { date: session.date, startedAt: { $lt: session.startedAt } }],
  })
    .sort({ date: -1, startedAt: -1 })
    .select("date exercises")
    .lean();
}

// The last finished session with the same name (e.g. the last "Push day").
function findPreviousSameName(session) {
  return WorkoutSession.findOne({
    user: session.user,
    status: "completed",
    _id: { $ne: session._id },
    name: session.name,
    $or: [{ date: { $lt: session.date } }, { date: session.date, startedAt: { $lt: session.startedAt } }],
  })
    .collation({ locale: "en", strength: 2 }) // "push day" matches "Push day"
    .sort({ date: -1, startedAt: -1 })
    .lean();
}

// "Last time" for every exercise, plus the change since then. Used by the
// live set table and the finish summary.
async function buildComparison(session) {
  const [previousSameName, ...previousPerExercise] = await Promise.all([
    findPreviousSameName(session),
    ...session.exercises.map((e) => findPreviousWithExercise(session, e.exerciseId)),
  ]);

  const exercises = session.exercises.map((exercise, i) => {
    const previous = previousPerExercise[i];
    const lastExercise = previous?.exercises.find((e) => e.exerciseId === exercise.exerciseId) || null;
    return {
      id: exercise.id,
      exerciseId: exercise.exerciseId,
      name: exercise.name,
      lastTime: toLastTime(previous, exercise.exerciseId),
      today: doneSets(exercise).map(({ weightKg, reps, effort }) => ({ weightKg, reps, effort })),
      change: compareExercise(exercise, lastExercise),
    };
  });

  let previousSession = null;
  let volumePercent = null;
  if (previousSameName) {
    const lastVolume = sessionTotals(previousSameName).volumeKg;
    previousSession = { id: String(previousSameName._id), date: previousSameName.date, volumeKg: lastVolume };
    volumePercent = volumeChangePercent(sessionTotals(session).volumeKg, lastVolume);
  }

  return { previousSession, volumeChangePercent: volumePercent, exercises };
}

async function sendSession(res, session, status = 200) {
  res.status(status).json({
    success: true,
    data: { session: present(session), comparison: await buildComparison(session) },
  });
}

// ---------- Sessions ----------

// GET /api/v1/workouts/summary?date=YYYY-MM-DD
// The "This week" boxes (Monday to Sunday) and any unfinished session to resume.
export async function getSummary(req, res) {
  const { errors, value } = validateSummaryQuery(req.query);
  failIfInvalid(errors);

  const week = weekRange(value.date);
  const [sessions, open] = await Promise.all([
    WorkoutSession.find({
      user: req.userId,
      status: "completed",
      date: { $gte: week.start, $lte: week.end },
    }).lean(),
    WorkoutSession.findOne({ user: req.userId, status: "in_progress" }).select("name date startedAt"),
  ]);

  res.json({
    success: true,
    data: {
      week: { start: week.start, end: week.end },
      workouts: sessions.length,
      minutes: sessions.reduce((sum, s) => sum + (s.durationMinutes || 0), 0),
      volumeKg: Math.round(sessions.reduce((sum, s) => sum + sessionTotals(s).volumeKg, 0) * 100) / 100,
      inProgress: open ? { id: open.id, name: open.name, date: open.date, startedAt: open.startedAt } : null,
    },
  });
}

// GET /api/v1/workouts?status=completed&page=1&limit=20
// Past sessions, newest first. One row per session with its totals.
export async function listSessions(req, res) {
  const { errors, value } = validateListQuery(req.query);
  failIfInvalid(errors);

  const filter = { user: req.userId, status: value.status };
  const [sessions, total] = await Promise.all([
    WorkoutSession.find(filter)
      .sort({ date: -1, startedAt: -1 })
      .skip((value.page - 1) * value.limit)
      .limit(value.limit),
    WorkoutSession.countDocuments(filter),
  ]);

  res.json({
    success: true,
    data: {
      sessions: sessions.map((s) => ({
        id: s.id,
        name: s.name,
        date: s.date,
        status: s.status,
        durationMinutes: s.durationMinutes,
        edited: s.edited,
        ...sessionTotals(s),
      })),
      page: value.page,
      totalPages: Math.ceil(total / value.limit),
      total,
    },
  });
}

// POST /api/v1/workouts
//   { programmeId, weekday, date? }  start that day of a saved programme
//   { name?, date? }                 start an empty workout
export async function startSession(req, res) {
  const { errors, value } = validateStart(req.body);
  failIfInvalid(errors);
  await rejectIfAnotherIsOpen(req.userId);

  const session = new WorkoutSession({
    user: req.userId,
    name: value.name || DEFAULT_NAME,
    date: value.date,
    startedAt: new Date(),
  });

  if (value.programmeId) {
    const programme = await Programme.findOne({ _id: value.programmeId, user: req.userId });
    if (!programme) throw new ApiError(404, "Programme not found");
    const day = programme.schedule.find((d) => d.weekday === value.weekday);
    if (!day) {
      throw new ApiError(400, "Validation failed", {
        weekday: `${programme.name} has no session on ${value.weekday}`,
      });
    }

    // Copy the day's exercises in, so later programme edits don't change this
    // session. Muscles come from wger; if it's down, the chips are just empty.
    const found = await Promise.all(day.exercises.map((e) => lookUpExercise(e.exerciseId).catch(() => null)));
    session.name = value.name || day.title;
    session.programme = programme._id;
    session.weekday = day.weekday;
    session.programmeVersion = programme.version ?? 1;
    session.exercises = day.exercises.map((e, i) => ({
      exerciseId: e.exerciseId,
      name: e.name,
      muscles: found[i]?.muscles || [],
      plan: { sets: e.sets, reps: e.reps, restSeconds: e.restSeconds },
      sets: emptySets(e.sets), // as many empty sets as the programme plans (hand-added exercises start with 1)
    }));
  }

  await save(session);
  await sendSession(res, session, 201);
}

// GET /api/v1/workouts/:id
export async function getSession(req, res) {
  await sendSession(res, await findOwnSession(req));
}

// PATCH /api/v1/workouts/:id   body: any of { name, date, durationMinutes }
export async function updateSession(req, res) {
  const { errors, value } = validateSessionPatch(req.body);
  failIfInvalid(errors);

  const session = await findOwnSession(req);
  if (value.durationMinutes !== undefined && session.status !== "completed") {
    throw new ApiError(400, "Validation failed", {
      durationMinutes: "The time is set when you finish; it can be corrected afterwards",
    });
  }

  Object.assign(session, value);
  if (session.status === "completed") session.edited = true;
  await save(session);
  await sendSession(res, session);
}

// DELETE /api/v1/workouts/:id   ("Discard" for an unfinished session)
export async function deleteSession(req, res) {
  const session = await findOwnSession(req);
  await session.deleteOne();
  res.json({ success: true, data: { id: session.id, deleted: true } });
}

// POST /api/v1/workouts/:id/finish
export async function finishSession(req, res) {
  const session = await findOwnSession(req);
  if (session.status === "completed") throw new ApiError(409, "This session is already finished");
  if (sessionTotals(session).setsDone === 0) {
    throw new ApiError(400, "Tick at least one set before finishing, or discard the workout");
  }

  const now = new Date();
  // Time since Start, or since Reopen added to the time already recorded.
  const extra = minutesBetween(session.reopenedAt || session.startedAt, now);
  session.durationMinutes = Math.min((session.durationMinutes || 0) + extra, MAX_DURATION_MINUTES);
  session.status = "completed";
  session.finishedAt = now;
  session.reopenedAt = null;

  await save(session);
  await sendSession(res, session);
}

// POST /api/v1/workouts/:id/reopen
// Back to a live session to add sets or exercises. Finishing again adds the
// extra time to the recorded time.
export async function reopenSession(req, res) {
  const session = await findOwnSession(req);
  if (session.status === "in_progress") throw new ApiError(409, "This session is not finished yet");
  await rejectIfAnotherIsOpen(req.userId, session._id);

  session.status = "in_progress";
  session.reopenedAt = new Date();
  session.finishedAt = null;
  session.edited = true;

  await save(session);
  await sendSession(res, session);
}

// ---------- Exercises in a session ----------

// POST /api/v1/workouts/:id/exercises   body: { exerciseId, sets?, name? }
export async function addExercise(req, res) {
  const { errors, value } = validateAddExercise(req.body);
  failIfInvalid(errors);

  const session = await findOwnSession(req);
  mustBeInProgress(session, "add exercises");
  if (session.exercises.length >= MAX_EXERCISES) {
    throw new ApiError(400, `A session can have at most ${MAX_EXERCISES} exercises`);
  }
  if (session.exercises.some((e) => e.exerciseId === value.exerciseId)) {
    throw new ApiError(409, "This exercise is already in the session; add a set to it instead");
  }

  // Use wger's name and muscles (we don't trust names typed by the client).
  // Only if wger is down do we fall back to the name the client sent.
  const exercise = await lookUpExercise(value.exerciseId);
  if (!exercise && !value.name) {
    throw new ApiError(503, "The exercise library (wger) is unavailable right now. Please try again in a few minutes.");
  }

  session.exercises.push({
    exerciseId: value.exerciseId,
    name: exercise?.name || value.name,
    muscles: exercise?.muscles || [],
    sets: emptySets(value.sets),
  });
  await save(session);
  await sendSession(res, session, 201);
}

// DELETE /api/v1/workouts/:id/exercises/:entryId
export async function removeExercise(req, res) {
  const session = await findOwnSession(req);
  mustBeInProgress(session, "remove exercises");
  findExercise(session, req.params.entryId).deleteOne();
  await save(session);
  await sendSession(res, session);
}

// ---------- Sets ----------

// POST /api/v1/workouts/:id/exercises/:entryId/sets   body: { weightKg?, reps?, effort? }
// ("Add set". The client can prefill it with the previous set's values.)
export async function addSet(req, res) {
  const { errors, value } = validateSetValues(req.body, { allowDone: false });
  failIfInvalid(errors);

  const session = await findOwnSession(req);
  mustBeInProgress(session, "add sets");
  const exercise = findExercise(session, req.params.entryId);
  if (exercise.sets.length >= MAX_SETS) throw new ApiError(400, `An exercise can have at most ${MAX_SETS} sets`);

  exercise.sets.push({ weightKg: null, reps: null, effort: null, ...value, done: false });
  await save(session);
  await sendSession(res, session, 201);
}

// PATCH /api/v1/workouts/:id/exercises/:entryId/sets/:setId
//   body: any of { weightKg, reps, effort, done }
// Typing a value saves it; { done: true } ticks the set. In a finished session
// ("Edit sets") values can change, but ticking needs the session reopened.
export async function updateSet(req, res) {
  const { errors, value } = validateSetValues(req.body);
  failIfInvalid(errors);
  if (!Object.keys(value).length) {
    throw new ApiError(400, "Validation failed", { body: "Send at least one of: weightKg, reps, effort, done" });
  }

  const session = await findOwnSession(req);
  const set = findSet(findExercise(session, req.params.entryId), req.params.setId);
  const completed = session.status === "completed";
  if (completed && value.done !== undefined && value.done !== set.done) {
    throw new ApiError(409, "Reopen the session to tick or untick sets");
  }

  // A done set must stay complete, so check the values it would end up with.
  const after = { weightKg: set.weightKg, reps: set.reps, effort: set.effort, done: set.done, ...value };
  if (after.done) failIfInvalid(checkDoneSet(after));

  if (value.done === true && !set.done) set.completedAt = new Date();
  if (value.done === false) set.completedAt = null;
  Object.assign(set, value);
  if (completed) session.edited = true;

  await save(session);
  await sendSession(res, session);
}

// DELETE /api/v1/workouts/:id/exercises/:entryId/sets/:setId
export async function removeSet(req, res) {
  const session = await findOwnSession(req);
  mustBeInProgress(session, "remove sets");
  findSet(findExercise(session, req.params.entryId), req.params.setId).deleteOne();
  await save(session);
  await sendSession(res, session);
}
