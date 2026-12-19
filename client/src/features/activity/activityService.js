import { apiRequest } from "@/services/api.js";

function buildQuery(params = {}) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") {
      search.set(key, String(value));
    }
  }
  const str = search.toString();
  return str ? `?${str}` : "";
}

/**
 * Fetch logged activities, current-week summary, weight context, and calorie note.
 */
export function getActivities(params = {}, { signal } = {}) {
  return apiRequest(`/activities${buildQuery(params)}`, { signal });
}

/**
 * Create a new activity log entry.
 */
export function createActivity(payload) {
  return apiRequest("/activities", {
    method: "POST",
    body: payload,
  });
}

/**
 * Update an existing activity log entry (server recalculates calories, pace, speed).
 */
export function updateActivity(id, payload) {
  return apiRequest(`/activities/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: payload,
  });
}

/**
 * Delete an activity log entry.
 */
export function deleteActivity(id) {
  return apiRequest(`/activities/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

/**
 * Fetch daily steps history (defaults to last 14 days on the server).
 */
export function getDailySteps(params = {}, { signal } = {}) {
  return apiRequest(`/activities/steps${buildQuery(params)}`, { signal });
}

/**
 * Create, replace, or increment daily steps for a given YYYY-MM-DD date.
 */
export function saveDailySteps(date, payload) {
  return apiRequest(`/activities/steps/${encodeURIComponent(date)}`, {
    method: "PUT",
    body: payload,
  });
}

/**
 * Delete a daily steps entry for a given YYYY-MM-DD date.
 */
export function deleteDailySteps(date) {
  return apiRequest(`/activities/steps/${encodeURIComponent(date)}`, {
    method: "DELETE",
  });
}

/**
 * Update the user's daily step benchmark goal.
 */
export function updateDailyStepGoal(dailyStepGoal) {
  return apiRequest("/activities/steps/goal", {
    method: "PUT",
    body: { dailyStepGoal },
  });
}
