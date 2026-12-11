import { Router } from "express";
import { requireAuth } from "../../middleware/requireAuth.js";
import {
  getWeeklyReviewHandler,
  respondToSuggestionHandler,
} from "./weeklyReview.controller.js";

const router = Router();

router.use(requireAuth);

router.get("/", getWeeklyReviewHandler);
router.patch("/suggestions/:ruleKey", respondToSuggestionHandler);

export default router;
