import { Router } from "express";
import { requireAuth } from "../../middleware/requireAuth.js";
import {
  activateProgramme,
  createCustomProgramme,
  createProgramme,
  deleteProgramme,
  generate,
  getProgramme,
  listProgrammes,
  listTemplates,
  updateProgramme,
} from "./programme.controller.js";
import {
  getVersion,
  listMissed,
  listVersions,
  previewAdjustment,
  restoreVersion,
  saveAdjustment,
} from "./programme.adjust.controller.js";

const router = Router();

// Public: templates and generating a proposal don't touch private records.
// These must come before "/:id", or "templates" would be read as an id.
router.get("/templates", listTemplates);
router.post("/generate", generate);

// Private: saved programmes belong to the signed-in user.
router.post("/", requireAuth, createProgramme);
router.post("/custom", requireAuth, createCustomProgramme);
router.get("/", requireAuth, listProgrammes);
router.get("/:id", requireAuth, getProgramme);
router.patch("/:id", requireAuth, updateProgramme);
router.post("/:id/activate", requireAuth, activateProgramme);
router.delete("/:id", requireAuth, deleteProgramme);

// Adjustment and versions (4.8). A preview saves nothing; a new version is only
// written when the user accepts changes (POST /:id/versions) or restores one.
router.post("/:id/adjustments/preview", requireAuth, previewAdjustment);
router.get("/:id/missed", requireAuth, listMissed);
router.get("/:id/versions", requireAuth, listVersions);
router.post("/:id/versions", requireAuth, saveAdjustment);
router.get("/:id/versions/:number", requireAuth, getVersion);
router.post("/:id/versions/:number/restore", requireAuth, restoreVersion);

export default router;
