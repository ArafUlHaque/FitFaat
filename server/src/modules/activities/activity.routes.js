import { Router } from "express";
import { requireAuth } from "../../middleware/requireAuth.js";
import {
  createActivityHandler,
  deleteActivityHandler,
  deleteDailyStepsHandler,
  listActivitiesHandler,
  listDailyStepsHandler,
  updateActivityHandler,
  updateDailyStepGoalHandler,
  upsertDailyStepsHandler,
} from "./activity.controller.js";

const router = Router();

router.use(requireAuth);

// Daily steps routes must be registered before /:id so "steps" is never treated as an id,
// and /steps/goal must be registered before /steps/:date so "goal" is never treated as a date.
router.get("/steps", listDailyStepsHandler);
router.put("/steps/goal", updateDailyStepGoalHandler);
router.put("/steps/:date", upsertDailyStepsHandler);
router.delete("/steps/:date", deleteDailyStepsHandler);

router.get("/", listActivitiesHandler);
router.post("/", createActivityHandler);
router.patch("/:id", updateActivityHandler);
router.delete("/:id", deleteActivityHandler);

export default router;
