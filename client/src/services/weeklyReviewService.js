import { apiRequest } from "./api.js";

/**
 * Fetches the weekly review summary, 4-pillar comparison, and suggestions.
 * Attaches ?weekStart=YYYY-MM-DD when provided.
 */
export function getWeeklyReview(weekStart, { signal } = {}) {
  const query = weekStart ? `?weekStart=${encodeURIComponent(weekStart)}` : "";
  return apiRequest(`/weekly-review${query}`, { signal });
}

/**
 * Records the user's response ("accepted" or "dismissed") to a weekly suggestion.
 */
export function respondToSuggestion(ruleKey, { weekStart, status }) {
  return apiRequest(`/weekly-review/suggestions/${encodeURIComponent(ruleKey)}`, {
    method: "PATCH",
    body: { weekStart, status },
  });
}
