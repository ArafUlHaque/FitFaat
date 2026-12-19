import { apiRequest } from "@/services/api.js";

// Today's habits, with how far along each one is. `date` and `time` are the user's own
// calendar day and clock (habitFormat.js), so "today" and reminders match what they see.
// Answers { date, completedCount, totalCount, habits, reminders }.
export function getHabits({ date, time, signal }) {
  const query = new URLSearchParams({ date, time });
  return apiRequest(`/habits?${query}`, { signal });
}

// One habit and its history grid. Answers { habit, history }.
export function getHabit(id, { date, days = 28, signal }) {
  const query = new URLSearchParams({ date, days: String(days) });
  return apiRequest(`/habits/${id}?${query}`, { signal });
}

export function createHabit(payload) {
  return apiRequest("/habits", { method: "POST", body: payload });
}

export function updateHabit(id, payload) {
  return apiRequest(`/habits/${id}`, { method: "PATCH", body: payload });
}

export function deleteHabit(id) {
  return apiRequest(`/habits/${id}`, { method: "DELETE" });
}

// Pass { value } to set the day's total, or { delta } to add to it. A value of 0 clears the day.
export function recordProgress(id, { date, value, delta }) {
  return apiRequest(`/habits/${id}/progress`, { method: "POST", body: { date, value, delta } });
}

export function dismissReminder(id, date) {
  return apiRequest(`/habits/${id}/dismiss-reminder`, { method: "POST", body: { date } });
}
