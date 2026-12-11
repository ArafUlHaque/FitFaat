import { Router } from "express";
import { requireAuth } from "../../middleware/requireAuth.js";
import {
  addExercise,
  addSet,
  deleteSession,
  finishSession,
  getSession,
  getSummary,
  listSessions,
  removeExercise,
  removeSet,
  reopenSession,
  startSession,
  updateSession,
  updateSet,
} from "./workout.controller.js";

// Workout sessions are private records, so every route needs a signed-in user.
const router = Router();
router.use(requireAuth);

router.get("/summary", getSummary); // before "/:id" so "summary" isn't read as an id
router.get("/", listSessions);
router.post("/", startSession);
router.get("/:id", getSession);
router.patch("/:id", updateSession);
router.delete("/:id", deleteSession);
router.post("/:id/finish", finishSession);
router.post("/:id/reopen", reopenSession);

router.post("/:id/exercises", addExercise);
router.delete("/:id/exercises/:entryId", removeExercise);
router.post("/:id/exercises/:entryId/sets", addSet);
router.patch("/:id/exercises/:entryId/sets/:setId", updateSet);
router.delete("/:id/exercises/:entryId/sets/:setId", removeSet);

export default router;
