import { Router } from "express";
import { requireAuth } from "../../middleware/requireAuth.js";
import { ApiError } from "../../utils/ApiError.js";
import {
  createPlannedMeal,
  deletePlannedMeal,
  deleteTargets,
  getPlan,
  getTargets,
  logPlannedMeal,
  saveTargets,
  updatePlannedMeal,
} from "./mealPlan.controller.js";
import {
  createShoppingList,
  deleteShoppingList,
  getShoppingList,
  listShoppingLists,
  updateShoppingList,
} from "./shoppingList.controller.js";

function checkObjectId(req, res, next) {
  if (!/^[a-f\d]{24}$/i.test(req.params.id || "")) return next(new ApiError(400, "Invalid id"));
  next();
}

const router = Router();
router.use(requireAuth);

router.get("/", getPlan);

router.post("/items", createPlannedMeal);
router.patch("/items/:id", checkObjectId, updatePlannedMeal);
router.delete("/items/:id", checkObjectId, deletePlannedMeal);
router.post("/items/:id/log", checkObjectId, logPlannedMeal);

router.get("/targets", getTargets);
router.put("/targets", saveTargets);
router.delete("/targets", deleteTargets);

router.get("/shopping-lists", listShoppingLists);
router.post("/shopping-lists", createShoppingList);
router.get("/shopping-lists/:id", checkObjectId, getShoppingList);
router.put("/shopping-lists/:id", checkObjectId, updateShoppingList);
router.delete("/shopping-lists/:id", checkObjectId, deleteShoppingList);

export default router;
