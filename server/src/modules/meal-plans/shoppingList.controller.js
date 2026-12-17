import { ApiError } from "../../utils/ApiError.js";
import { failIfInvalid } from "../../utils/validation.js";
import { PlannedMeal, ShoppingList } from "./mealPlan.model.js";
import { loadRecipesFor } from "./mealPlan.controller.js";
import { buildShoppingItems, resolvePlannedMeal, shoppingListName } from "./mealPlan.rules.js";
import { validateShoppingListCreate, validateShoppingListUpdate } from "./mealPlan.validation.js";

async function findOwnList(req) {
  const list = await ShoppingList.findOne({ _id: req.params.id, user: req.userId });
  if (!list) throw new ApiError(404, "Shopping list not found");
  return list;
}

function listSummary(list) {
  const json = list.toJSON();
  const checkedCount = json.items.filter((item) => item.checked).length;
  return { ...json, itemCount: json.items.length, checkedCount };
}

// GET /api/v1/meal-plans/shopping-lists
export async function listShoppingLists(req, res) {
  const lists = await ShoppingList.find({ user: req.userId }).sort({ createdAt: -1 });
  res.json({ success: true, data: { lists: lists.map(listSummary) } });
}

// POST /api/v1/meal-plans/shopping-lists — build a list from the selected planned meals.
export async function createShoppingList(req, res) {
  const { errors, value } = validateShoppingListCreate(req.body);
  failIfInvalid(errors);

  // Only the user's own meals count; any id that isn't theirs fails the whole request.
  const meals = await PlannedMeal.find({ _id: { $in: value.plannedMealIds }, user: req.userId });
  if (meals.length !== value.plannedMealIds.length) {
    throw new ApiError(404, "Some selected planned meals were not found", {
      plannedMealIds: "Reload the plan and select the meals again",
    });
  }

  const recipes = await loadRecipesFor(req, meals);
  const resolved = meals.map((meal) => resolvePlannedMeal(meal, recipes.get(String(meal.recipeId))));
  const dates = resolved.map((m) => m.date).sort();
  const fromDate = dates[0];
  const toDate = dates.at(-1);

  const list = await ShoppingList.create({
    user: req.userId,
    name: value.name ?? shoppingListName(fromDate, toDate),
    fromDate,
    toDate,
    plannedMealIds: value.plannedMealIds,
    items: buildShoppingItems(resolved),
  });

  res.status(201).json({ success: true, data: { list: listSummary(list) } });
}

// GET /api/v1/meal-plans/shopping-lists/:id
export async function getShoppingList(req, res) {
  const list = await findOwnList(req);
  res.json({ success: true, data: { list: listSummary(list) } });
}

// PUT /api/v1/meal-plans/shopping-lists/:id — save the edited name and items.
export async function updateShoppingList(req, res) {
  const list = await findOwnList(req);
  const { errors, value } = validateShoppingListUpdate(req.body);
  failIfInvalid(errors);

  // Items that came from the plan keep their "for" meals; anything new is a manual item.
  const existing = new Map(list.items.map((item) => [String(item._id ?? item.id), item]));
  list.name = value.name;
  list.items = value.items.map(({ id, ...item }) => {
    const before = id ? existing.get(id) : null;
    return before
      ? { _id: before._id, ...item, source: before.source, forMeals: before.forMeals }
      : { ...item, source: "manual", forMeals: [] };
  });
  await list.save();

  res.json({ success: true, data: { list: listSummary(list) } });
}

// DELETE /api/v1/meal-plans/shopping-lists/:id
export async function deleteShoppingList(req, res) {
  const list = await findOwnList(req);
  await list.deleteOne();
  res.json({ success: true, data: { id: String(list._id ?? list.id), deleted: true } });
}
