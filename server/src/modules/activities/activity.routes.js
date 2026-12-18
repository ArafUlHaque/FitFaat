import { Router } from "express";
import { requireAuth } from "../../middleware/requireAuth.js";
import {
  createActivityHandler,
  deleteActivityHandler,
  deleteDailyStepsHandler,
  listActivitiesHandler,
  listDailyStepsHandler,
  updateActivityHandler,
  upsertDailyStepsHandler,
} from "./activity.controller.js";

const router = Router();

router.use(requireAuth);

// Daily steps routes must be registered before /:id so "steps" is never treated as an id.
router.get("/steps", listDailyStepsHandler);
router.put("/steps/:date", upsertDailyStepsHandler);
router.delete("/steps/:date", deleteDailyStepsHandler);

router.get("/", listActivitiesHandler);
router.post("/", createActivityHandler);
router.patch("/:id", updateActivityHandler);
router.delete("/:id", deleteActivityHandler);

export default router;
