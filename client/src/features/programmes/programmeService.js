import { apiRequest } from "@/services/api.js";

// Member 1's programme endpoints (server/src/modules/programmes).

// { answers, matches: [...up to 3], noFit: null | { message, reasons, suggestions } }.
// Nothing is saved: the user reviews and edits a match first.
export function generateProgrammes(answers) {
  return apiRequest("/programmes/generate", { method: "POST", body: answers });
}

// Save the reviewed programme: { programme }.
export function saveProgramme(body) {
  return apiRequest("/programmes", { method: "POST", body });
}

// Save a programme the user built themselves: body = { name, schedule }. Returns { programme }.
export function saveCustomProgramme(body) {
  return apiRequest("/programmes/custom", { method: "POST", body });
}

// The user's saved programmes, the current one first.
export async function listProgrammes(signal) {
  const { programmes } = await apiRequest("/programmes", { signal });
  return programmes;
}

export async function getProgramme(id, signal) {
  const { programme } = await apiRequest(`/programmes/${encodeURIComponent(id)}`, { signal });
  return programme;
}

// Edit a saved programme: changes = { name?, schedule? }.
export async function updateProgramme(id, changes) {
  const { programme } = await apiRequest(`/programmes/${encodeURIComponent(id)}`, { method: "PATCH", body: changes });
  return programme;
}

// Make it the current programme: Workouts and the home page use it.
export async function activateProgramme(id) {
  const { programme } = await apiRequest(`/programmes/${encodeURIComponent(id)}/activate`, { method: "POST" });
  return programme;
}

export function deleteProgramme(id) {
  return apiRequest(`/programmes/${encodeURIComponent(id)}`, { method: "DELETE" });
}

// ---------- Adjustment and versions (4.8) ----------

// A proposal for inputs = { kind: "equipment", missingEquipment } | { kind: "time", sessionMinutes }
// | { kind: "missed", weekday, toWeekday? }. Returns { inputs, baseVersion, summary, changes,
// notes, days?, options? }. Nothing is saved.
export function previewAdjustment(id, inputs) {
  return apiRequest(`/programmes/${encodeURIComponent(id)}/adjustments/preview`, { method: "POST", body: inputs });
}

// Save the ticked changes as a new version: body = { ...inputs, accept: [ids], baseVersion }.
// Returns { version, programme }.
export function saveAdjustment(id, body) {
  return apiRequest(`/programmes/${encodeURIComponent(id)}/versions`, { method: "POST", body });
}

// { current, versions } — newest first, without their schedules.
export function listVersions(id, signal) {
  return apiRequest(`/programmes/${encodeURIComponent(id)}/versions`, { signal });
}

// One version with its schedule: { current, version }.
export function getVersion(id, number, signal) {
  return apiRequest(`/programmes/${encodeURIComponent(id)}/versions/${number}`, { signal });
}

// Bring an old version back as a new one: { version, programme }.
export function restoreVersion(id, number) {
  return apiRequest(`/programmes/${encodeURIComponent(id)}/versions/${number}/restore`, { method: "POST" });
}

// { missed: [{ weekday, title, date }], history: [{ weekday, title, missed, planned }] }.
// today is the user's local date, so "missed" matches their calendar.
export function listMissed(id, today, signal) {
  return apiRequest(`/programmes/${encodeURIComponent(id)}/missed?today=${today}`, { signal });
}
