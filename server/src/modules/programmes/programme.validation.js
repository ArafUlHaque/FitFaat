import {
  EQUIPMENT,
  GOALS,
  LEVELS,
  MAX_SESSION_MINUTES,
  MIN_SESSION_MINUTES,
  WEEKDAYS,
} from "./programme.constants.js";
import { isText, isWholeNumber, trimText } from "../../utils/validation.js";

// Each function returns { errors, value }. An empty errors object means valid;
// value holds the cleaned data the controller should save or use.

const keysOf = (object) => Object.keys(object).join(", ");

// Quiz answers: POST /programmes/generate, and "answers" inside POST /programmes.
export function validateAnswers(body = {}) {
  const errors = {};
  const value = {};

  if (!Object.hasOwn(GOALS, body.goal)) errors.goal = `goal must be one of: ${keysOf(GOALS)}`;
  else value.goal = body.goal;

  if (!Object.hasOwn(LEVELS, body.experience)) {
    errors.experience = `experience must be one of: ${keysOf(LEVELS)}`;
  } else value.experience = body.experience;

  // Training days: either the weekdays the user can train (trainingDays,
  // e.g. ["sat", "sun"]) or just how many (daysPerWeek). With trainingDays,
  // daysPerWeek can be left out because it is the number of days chosen.
  if (body.trainingDays !== undefined) {
    const days = body.trainingDays;
    if (!Array.isArray(days) || days.length < 1 || days.some((d) => !WEEKDAYS.includes(d))) {
      errors.trainingDays = `trainingDays must be a list of 1 to 7 of: ${WEEKDAYS.join(", ")}`;
    } else if (new Set(days).size !== days.length) {
      errors.trainingDays = "trainingDays has the same day more than once";
    } else {
      value.trainingDays = WEEKDAYS.filter((d) => days.includes(d)); // Monday first
    }
  }

  if (value.trainingDays) {
    if (body.daysPerWeek !== undefined && body.daysPerWeek !== value.trainingDays.length) {
      errors.daysPerWeek = `daysPerWeek is ${body.daysPerWeek} but trainingDays lists ${value.trainingDays.length} days`;
    } else value.daysPerWeek = value.trainingDays.length;
  } else if (!errors.trainingDays) {
    if (!isWholeNumber(body.daysPerWeek, 1, 7)) errors.daysPerWeek = "daysPerWeek must be a whole number from 1 to 7";
    else value.daysPerWeek = body.daysPerWeek;
  }

  if (!isWholeNumber(body.sessionMinutes, MIN_SESSION_MINUTES, MAX_SESSION_MINUTES)) {
    errors.sessionMinutes = `sessionMinutes must be a whole number from ${MIN_SESSION_MINUTES} to ${MAX_SESSION_MINUTES}`;
  } else value.sessionMinutes = body.sessionMinutes;

  const equipment = body.equipment ?? [];
  if (!Array.isArray(equipment) || equipment.some((item) => !Object.hasOwn(EQUIPMENT, item))) {
    errors.equipment = `equipment must be a list using: ${keysOf(EQUIPMENT)} (leave it empty for bodyweight only)`;
  } else value.equipment = [...new Set(equipment)];

  return { errors, value };
}

function validateExercise(exercise, path, errors) {
  if (!exercise || typeof exercise !== "object") {
    errors[path] = "Each exercise must be an object";
    return null;
  }
  const { exerciseId, name, sets, reps, restSeconds, pattern } = exercise;
  if (!isWholeNumber(exerciseId, 1, Number.MAX_SAFE_INTEGER)) errors[`${path}.exerciseId`] = "exerciseId must be a wger exercise id";
  if (!isText(name, 1, 100)) errors[`${path}.name`] = "name is required (up to 100 characters)";
  if (!isWholeNumber(sets, 1, 10)) errors[`${path}.sets`] = "sets must be a whole number from 1 to 10";
  if (!isText(reps, 1, 20)) errors[`${path}.reps`] = 'reps is required, e.g. "8-10" or "30s"';
  if (!isWholeNumber(restSeconds, 0, 600)) errors[`${path}.restSeconds`] = "restSeconds must be from 0 to 600";
  if (pattern != null && !isText(pattern, 1, 30)) errors[`${path}.pattern`] = "pattern must be short text";

  return {
    pattern: trimText(pattern),
    exerciseId,
    name: trimText(name),
    sets,
    reps: trimText(reps),
    restSeconds,
  };
}

// The weekly schedule, used when saving a new programme and when editing one.
// `answers` are the programme's validated answers: the days must fit them.
// Adds any problems to `errors` and returns the cleaned days, Monday first.
function validateSchedule(input, answers, errors) {
  const schedule = [];
  if (!Array.isArray(input) || input.length < 1 || input.length > 7) {
    errors.schedule = "schedule must be a list of 1 to 7 training days";
    return schedule;
  }
  if (answers.daysPerWeek && input.length > answers.daysPerWeek) {
    errors.schedule = `schedule has ${input.length} days but answers.daysPerWeek is ${answers.daysPerWeek}`;
  }
  const allowedDays = answers.trainingDays?.length ? answers.trainingDays : WEEKDAYS;
  const seen = new Set();
  input.forEach((day, i) => {
    const path = `schedule[${i}]`;
    if (!day || typeof day !== "object") {
      errors[path] = "Each day must be an object";
      return;
    }
    if (!WEEKDAYS.includes(day.weekday)) errors[`${path}.weekday`] = `weekday must be one of: ${WEEKDAYS.join(", ")}`;
    else if (!allowedDays.includes(day.weekday)) {
      errors[`${path}.weekday`] = `${day.weekday} is not one of your training days (${allowedDays.join(", ")})`;
    } else if (seen.has(day.weekday)) errors[`${path}.weekday`] = `${day.weekday} is used more than once`;
    seen.add(day.weekday);

    if (!isText(day.title, 1, 40)) errors[`${path}.title`] = "title is required (up to 40 characters)";

    if (!Array.isArray(day.exercises) || day.exercises.length < 1 || day.exercises.length > 12) {
      errors[`${path}.exercises`] = "exercises must be a list of 1 to 12 exercises";
      return;
    }
    schedule.push({
      weekday: day.weekday,
      title: trimText(day.title),
      exercises: day.exercises.map((ex, j) => validateExercise(ex, `${path}.exercises[${j}]`, errors)),
    });
  });
  // Keep the days in calendar order, Monday first.
  return schedule.sort((a, b) => WEEKDAYS.indexOf(a.weekday) - WEEKDAYS.indexOf(b.weekday));
}

// Body of POST /api/v1/programmes (the user may have edited the proposal).
export function validateProgramme(body = {}) {
  const errors = {};

  if (!isText(body.templateKey, 1, 60)) errors.templateKey = "templateKey is required";
  if (body.name !== undefined && !isText(body.name, 1, 60)) errors.name = "name must be 1 to 60 characters";

  const answers = validateAnswers(body.answers || {});
  for (const [field, message] of Object.entries(answers.errors)) errors[`answers.${field}`] = message;

  const schedule = validateSchedule(body.schedule, answers.value, errors);

  return {
    errors,
    value: {
      templateKey: trimText(body.templateKey),
      name: trimText(body.name),
      answers: answers.value,
      schedule,
    },
  };
}

// Body of POST /api/v1/programmes/custom: { name, schedule }. A programme the user
// builds themselves has no quiz answers, so any 1 to 7 weekdays are allowed.
export function validateCustomProgramme(body = {}) {
  const errors = {};
  if (!isText(body.name, 1, 60)) errors.name = "name is required (1 to 60 characters)";
  const schedule = validateSchedule(body.schedule, {}, errors);
  return { errors, value: { name: trimText(body.name), schedule } };
}

// Body of PATCH /api/v1/programmes/:id: { name?, schedule? }, at least one.
// The answers can't change here (they decided which template fits), so the edited
// schedule is checked against the saved programme's answers. A custom programme has
// none, so its days can be any weekdays.
export function validateProgrammeUpdate(body = {}, answers = {}) {
  const errors = {};
  const value = {};

  if (body.name !== undefined) {
    if (!isText(body.name, 1, 60)) errors.name = "name must be 1 to 60 characters";
    else value.name = trimText(body.name);
  }
  if (body.schedule !== undefined) value.schedule = validateSchedule(body.schedule, answers, errors);

  if (body.name === undefined && body.schedule === undefined) {
    errors.body = "Send a new name, a new schedule, or both";
  }
  return { errors, value };
}

// ---------- Adjustments (4.8) ----------

export const ADJUSTMENT_KINDS = ["equipment", "time", "missed"];

// Body of POST /programmes/:id/adjustments/preview, one of:
//   { kind: "equipment", missingEquipment: ["bench", ...] }
//   { kind: "time", sessionMinutes: 45 }
//   { kind: "missed", weekday: "wed", toWeekday?: "thu" }
// Whether the weekday is one of the programme's days is checked by the controller.
export function validateAdjustment(body = {}) {
  const errors = {};
  const value = { kind: body.kind };

  if (body.kind === "equipment") {
    const missing = body.missingEquipment;
    if (!Array.isArray(missing) || missing.length < 1 || missing.some((item) => !Object.hasOwn(EQUIPMENT, item))) {
      errors.missingEquipment = `missingEquipment must list at least one of: ${keysOf(EQUIPMENT)}`;
    } else value.missingEquipment = Object.keys(EQUIPMENT).filter((k) => missing.includes(k));
  } else if (body.kind === "time") {
    if (!isWholeNumber(body.sessionMinutes, MIN_SESSION_MINUTES, MAX_SESSION_MINUTES)) {
      errors.sessionMinutes = `sessionMinutes must be a whole number from ${MIN_SESSION_MINUTES} to ${MAX_SESSION_MINUTES}`;
    } else value.sessionMinutes = body.sessionMinutes;
  } else if (body.kind === "missed") {
    if (!WEEKDAYS.includes(body.weekday)) errors.weekday = `weekday must be one of: ${WEEKDAYS.join(", ")}`;
    else value.weekday = body.weekday;
    if (body.toWeekday !== undefined) {
      if (!WEEKDAYS.includes(body.toWeekday)) errors.toWeekday = `toWeekday must be one of: ${WEEKDAYS.join(", ")}`;
      else value.toWeekday = body.toWeekday;
    }
  } else {
    errors.kind = `kind must be one of: ${ADJUSTMENT_KINDS.join(", ")}`;
  }
  return { errors, value };
}

// Body of POST /programmes/:id/versions: the same inputs as the preview, plus
//   accept       the ids of the proposed changes the user ticked (at least one)
//   baseVersion  the version the preview was made from, so a programme changed in
//                the meantime (another tab) isn't adjusted from stale data
export function validateVersionSave(body = {}) {
  const { errors, value } = validateAdjustment(body);
  const accept = body.accept;
  if (!Array.isArray(accept) || accept.length < 1 || accept.some((id) => typeof id !== "string")) {
    errors.accept = "accept must list the ids of at least one proposed change";
  } else value.accept = [...new Set(accept)];
  if (!isWholeNumber(body.baseVersion, 1, Number.MAX_SAFE_INTEGER)) {
    errors.baseVersion = "baseVersion must be the version number the preview returned";
  } else value.baseVersion = body.baseVersion;
  return { errors, value };
}
