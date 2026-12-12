import { apiRequest } from "@/services/api.js";

/**
 * Fetches the weekly review summary, 4-pillar comparison, and suggestions.
 * Attaches ?weekStart=YYYY-MM-DD when provided.
 */
export function getWeeklyReview(weekStart, { signal } = {}) {
  const query = weekStart ? `?weekStart=${encodeURIComponent(weekStart)}` : "";
  return apiRequest(`/weekly-review${query}`, { signal });
}

/**
 * Records the user's response ("accepted" or "dismissed") or checklist completion
 * state on a weekly suggestion.
 */
export function respondToSuggestion(ruleKey, { weekStart, status, completed }) {
  const body = { weekStart };
  if (status !== undefined) body.status = status;
  if (completed !== undefined) body.completed = completed;

  return apiRequest(`/weekly-review/suggestions/${encodeURIComponent(ruleKey)}`, {
    method: "PATCH",
    body,
  });
}
