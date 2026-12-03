import { Router } from "express";
import { requireAuth } from "../../middleware/requireAuth.js";
import { ApiError } from "../../utils/ApiError.js";
import {
  createDiaryEntry,
  createPhotoEstimate,
  deleteDiaryEntry,
  discardPhotoEstimate,
  getDiaryEntryPhoto,
  getPendingEstimatePhoto,
  getPhotoEstimateQuota,
  listDiaryEntries,
  updateDiaryEntry,
} from "./diary.controller.js";

const OBJECT_ID_PATTERN = /^[a-f\d]{24}$/i;

function checkObjectId(req, res, next) {
  if (!OBJECT_ID_PATTERN.test(req.params.id || "")) {
    return next(new ApiError(400, "Invalid ID format"));
  }
  next();
}

const router = Router();

router.use(requireAuth);

router.get("/", listDiaryEntries);
router.post("/", createDiaryEntry);

router.get("/photo-estimates/quota", getPhotoEstimateQuota);
router.post("/photo-estimates", createPhotoEstimate);
router.get("/photo-estimates/:id/photo", checkObjectId, getPendingEstimatePhoto);
router.delete("/photo-estimates/:id", checkObjectId, discardPhotoEstimate);

router.get("/:id/photo", checkObjectId, getDiaryEntryPhoto);
router.patch("/:id", checkObjectId, updateDiaryEntry);
router.delete("/:id", checkObjectId, deleteDiaryEntry);

export default router;