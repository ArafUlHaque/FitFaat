import { isText, isWholeNumber, trimText } from "../../utils/validation.js";
import {
  DEFAULT_SETS,
  EFFORTS,
  isFutureDate,
  isValidISODate,
  MAX_DURATION_MINUTES,
  MAX_REPS,
  MAX_SETS,
  MAX_WEIGHT_KG,
  STATUSES,
  todayISO,
  WEEKDAYS,
  WEIGHT_STEP_KG,
} from "./workout.rules.js";

// Each function returns { errors, value }. An empty errors object means valid;
// value holds the cleaned data the controller should use.

// A MongoDB id: 24 hexadecimal characters.
export const isObjectId = (s) => typeof s === "string" && /^[a-f\d]{24}$/i.test(s);

const MAX_PAGE_SIZE = 50;

function checkDate(raw, errors) {
  if (!isValidISODate(raw)) errors.date = "date must be a real calendar date in YYYY-MM-DD format";
  else if (isFutureDate(raw)) errors.date = "date can't be in the future";
}

// POST /api/v1/workouts
//   From a programme: { programmeId, weekday, date? }
//   Empty workout:    { name?, date? }
export function validateStart(body = {}) {
  const errors = {};
  const value = { date: body.date ?? todayISO() };
  checkDate(value.date, errors);

  if (body.name !== undefined) {
    if (!isText(body.name, 1, 60)) errors.name = "name must be 1 to 60 characters";
    else value.name = trimText(body.name);
  }

  if (body.programmeId !== undefined) {
    if (!isObjectId(body.programmeId)) errors.programmeId = "programmeId must be the id of one of your programmes";
    else value.programmeId = body.programmeId;

    if (!WEEKDAYS.includes(body.weekday)) errors.weekday = `weekday must be one of: ${WEEKDAYS.join(", ")}`;
    else value.weekday = body.weekday;
  } else if (body.weekday !== undefined) {
    errors.weekday = "weekday is only used together with programmeId";
  }

  return { errors, value };
}

// PATCH /api/v1/workouts/:id   body: any of { name, date, durationMinutes }
export function validateSessionPatch(body = {}) {
  const errors = {};
  const value = {};

  if (body.name !== undefined) {
    if (!isText(body.name, 1, 60)) errors.name = "name must be 1 to 60 characters";
    else value.name = trimText(body.name);
  }
  if (body.date !== undefined) {
    checkDate(body.date, errors);
    if (!errors.date) value.date = body.date;
  }
  if (body.durationMinutes !== undefined) {
    if (!isWholeNumber(body.durationMinutes, 1, MAX_DURATION_MINUTES)) {
      errors.durationMinutes = `durationMinutes must be a whole number from 1 to ${MAX_DURATION_MINUTES}`;
    } else value.durationMinutes = body.durationMinutes;
  }

  if (!Object.keys(errors).length && !Object.keys(value).length) {
    errors.body = "Send at least one of: name, date, durationMinutes";
  }
  return { errors, value };
}

// POST /api/v1/workouts/:id/exercises   body: { exerciseId, sets?, name? }
// name is only used if wger is down and the exercise can't be looked up.
export function validateAddExercise(body = {}) {
  const errors = {};
  const value = { sets: DEFAULT_SETS };

  if (!isWholeNumber(body.exerciseId, 1, Number.MAX_SAFE_INTEGER)) {
    errors.exerciseId = "exerciseId must be a wger exercise id, e.g. 73";
  } else value.exerciseId = body.exerciseId;

  if (body.sets !== undefined) {
    if (!isWholeNumber(body.sets, 1, MAX_SETS)) errors.sets = `sets must be a whole number from 1 to ${MAX_SETS}`;
    else value.sets = body.sets;
  }

  if (body.name !== undefined) {
    if (!isText(body.name, 1, 100)) errors.name = "name must be 1 to 100 characters";
    else value.name = trimText(body.name);
  }

  return { errors, value };
}

// The values of one set: POST .../sets and PATCH .../sets/:setId.
// Every field is optional, and null clears a value. Whether a set has
// everything it needs to be ticked done is checked later (checkDoneSet),
// because that depends on the values already saved.
export function validateSetValues(body = {}, { allowDone = true } = {}) {
  const errors = {};
  const value = {};

  if (body.weightKg !== undefined) {
    const w = body.weightKg;
    const valid =
      w === null ||
      (typeof w === "number" && w >= 0 && w <= MAX_WEIGHT_KG && Number.isInteger(w / WEIGHT_STEP_KG));
    if (!valid) errors.weightKg = `Weight must be 0 to ${MAX_WEIGHT_KG} kg, in steps of ${WEIGHT_STEP_KG} kg`;
    else value.weightKg = w;
  }

  if (body.reps !== undefined) {
    if (body.reps !== null && !isWholeNumber(body.reps, 1, MAX_REPS)) {
      errors.reps = `Reps must be a whole number from 1 to ${MAX_REPS}`;
    } else value.reps = body.reps;
  }

  if (body.effort !== undefined) {
    if (body.effort !== null && !EFFORTS.includes(body.effort)) {
      errors.effort = `effort must be one of: ${EFFORTS.join(", ")}`;
    } else value.effort = body.effort;
  }

  if (body.done !== undefined) {
    if (!allowDone) errors.done = "A new set starts not done; tick it with PATCH once it's filled in";
    else if (typeof body.done !== "boolean") errors.done = "done must be true or false";
    else value.done = body.done;
  }

  return { errors, value };
}

// GET /api/v1/workouts?status=&page=&limit=
export function validateListQuery(query = {}) {
  const errors = {};
  const value = { status: "completed", page: 1, limit: 20 };

  if (query.status !== undefined) {
    if (!STATUSES.includes(query.status)) errors.status = `status must be one of: ${STATUSES.join(", ")}`;
    else value.status = query.status;
  }
  for (const [field, max] of [["page", Number.MAX_SAFE_INTEGER], ["limit", MAX_PAGE_SIZE]]) {
    if (query[field] === undefined) continue;
    const n = Number(query[field]);
    if (!/^\d+$/.test(query[field]) || !isWholeNumber(n, 1, max)) {
      errors[field] = `${field} must be a whole number from 1${field === "limit" ? ` to ${max}` : ""}`;
    } else value[field] = n;
  }

  return { errors, value };
}

// GET /api/v1/workouts/summary?date=YYYY-MM-DD
export function validateSummaryQuery(query = {}) {
  const errors = {};
  const date = query.date ?? todayISO();
  if (!isValidISODate(date)) errors.date = "date must be a real calendar date in YYYY-MM-DD format";
  return { errors, value: { date } };
}
