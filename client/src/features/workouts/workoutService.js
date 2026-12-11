import { apiRequest } from "@/services/api.js";

// Member 1's workout session endpoints (server/src/modules/workouts, README → Workouts).
// Every call that changes a session answers with the whole session again:
//   { session, comparison }
// so the page can simply replace what it shows with the server's copy.

const base = (id) => `/workouts/${encodeURIComponent(id)}`;
const setPath = (id, entryId, setId) => `${base(id)}/exercises/${entryId}/sets${setId ? `/${setId}` : ""}`;

// { week, workouts, minutes, volumeKg, inProgress }
export function getWeekSummary(date, signal) {
  return apiRequest(`/workouts/summary?date=${date}`, { signal });
}

// { sessions, page, totalPages, total }: finished sessions, newest first.
export function listSessions(page, signal) {
  return apiRequest(`/workouts?status=completed&page=${page}&limit=10`, { signal });
}

// The user's saved programmes, newest first (for "Today · from your programme").
export async function listProgrammes(signal) {
  const { programmes } = await apiRequest("/programmes", { signal });
  return programmes;
}

// { programmeId, weekday, date } starts a programme day; { date } starts an empty workout.
export function startSession(body) {
  return apiRequest("/workouts", { method: "POST", body });
}

export function getSession(id, signal) {
  return apiRequest(base(id), { signal });
}

// Any of { name, date, durationMinutes } (durationMinutes only after finishing).
export function updateSession(id, changes) {
  return apiRequest(base(id), { method: "PATCH", body: changes });
}

export function deleteSession(id) {
  return apiRequest(base(id), { method: "DELETE" });
}

export function finishSession(id) {
  return apiRequest(`${base(id)}/finish`, { method: "POST" });
}

export function reopenSession(id) {
  return apiRequest(`${base(id)}/reopen`, { method: "POST" });
}

// `name` is only used by the server if wger is down and it can't look the exercise up.
export function addExercise(id, { exerciseId, name }) {
  return apiRequest(`${base(id)}/exercises`, { method: "POST", body: { exerciseId, name } });
}

export function removeExercise(id, entryId) {
  return apiRequest(`${base(id)}/exercises/${entryId}`, { method: "DELETE" });
}

// "Add set", prefilled with the previous set's values.
export function addSet(id, entryId, values = {}) {
  return apiRequest(setPath(id, entryId), { method: "POST", body: values });
}

// Any of { weightKg, reps, effort, done }.
export function updateSet(id, entryId, setId, changes) {
  return apiRequest(setPath(id, entryId, setId), { method: "PATCH", body: changes });
}

// The × at the end of a set row (live session only).
export function removeSet(id, entryId, setId) {
  return apiRequest(setPath(id, entryId, setId), { method: "DELETE" });
}

// Search the exercise library for the Add exercise dialog: { exercises, ... }.
export function searchExercises(search, signal) {
  return apiRequest(`/exercises?search=${encodeURIComponent(search)}&limit=10`, { signal });
}
