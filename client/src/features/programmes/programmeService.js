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
