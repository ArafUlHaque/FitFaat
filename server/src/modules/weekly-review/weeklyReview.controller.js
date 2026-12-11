import { getWeeklyReview, respondToSuggestion } from "./weeklyReview.service.js";

// GET /api/v1/weekly-review?weekStart=YYYY-MM-DD
export async function getWeeklyReviewHandler(req, res) {
  const data = await getWeeklyReview(req.user._id, req.query.weekStart);
  res.json({
    success: true,
    data,
  });
}

// PATCH /api/v1/weekly-review/suggestions/:ruleKey
export async function respondToSuggestionHandler(req, res) {
  const { ruleKey } = req.params;
  const { weekStart, status, completed } = req.body || {};

  const response = await respondToSuggestion(req.user._id, ruleKey, weekStart, {
    status,
    completed,
  });
  res.json({
    success: true,
    data: { response },
  });
}
