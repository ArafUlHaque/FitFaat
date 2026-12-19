import {
  createActivity,
  deleteActivity,
  deleteDailySteps,
  listActivities,
  listDailySteps,
  updateActivity,
  updateDailyStepGoal,
  upsertDailySteps,
} from "./activity.service.js";

// GET /api/v1/activities
export async function listActivitiesHandler(req, res) {
  const data = await listActivities(req.userId, req.query);
  res.json({ success: true, data });
}

// POST /api/v1/activities
export async function createActivityHandler(req, res) {
  const activity = await createActivity(req.userId, req.body);
  res.status(201).json({ success: true, data: { activity } });
}

// PATCH /api/v1/activities/:id
export async function updateActivityHandler(req, res) {
  const activity = await updateActivity(req.userId, req.params.id, req.body);
  res.json({ success: true, data: { activity } });
}

// DELETE /api/v1/activities/:id
export async function deleteActivityHandler(req, res) {
  const result = await deleteActivity(req.userId, req.params.id);
  res.json({ success: true, data: result });
}

// GET /api/v1/activities/steps
export async function listDailyStepsHandler(req, res) {
  const data = await listDailySteps(req.userId, req.query);
  res.json({ success: true, data });
}

// PUT /api/v1/activities/steps/goal
export async function updateDailyStepGoalHandler(req, res) {
  const data = await updateDailyStepGoal(req.userId, req.body);
  res.json({ success: true, data });
}

// PUT /api/v1/activities/steps/:date
export async function upsertDailyStepsHandler(req, res) {
  const { record, mode } = await upsertDailySteps(req.userId, req.params.date, req.body);
  res.json({ success: true, data: { dailySteps: record, mode } });
}

// DELETE /api/v1/activities/steps/:date
export async function deleteDailyStepsHandler(req, res) {
  const result = await deleteDailySteps(req.userId, req.params.date);
  res.json({ success: true, data: result });
}
