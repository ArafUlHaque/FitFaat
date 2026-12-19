import { ApiError } from "../../utils/ApiError.js";
import { failIfInvalid } from "../../utils/validation.js";
import { DiaryEntry, MEAL_TYPES } from "../diary/diary.model.js";
import { formatDiaryEntry } from "../diary/diary.rules.js";
import { Recipe } from "../recipes/recipe.model.js";
import { NutritionTarget, PlannedMeal } from "./mealPlan.model.js";
import {
  addDays,
  buildPlanDays,
  compareWithTargets,
  dateRange,
  foodPerUnit,
  recipePerUnit,
  resolvePlannedMeal,
  sumNutrition,
} from "./mealPlan.rules.js";
import {
  amountError,
  roundAmount,
  validatePlanQuery,
  validatePlannedMealCreate,
  validatePlannedMealLog,
  validatePlannedMealPatch,
  validateTargets,
} from "./mealPlan.validation.js";

async function findOwnMeal(req) {
  const meal = await PlannedMeal.findOne({ _id: req.params.id, user: req.userId });
  if (!meal) throw new ApiError(404, "Planned meal not found");
  return meal;
}

async function findOwnRecipe(req, recipeId) {
  const recipe = await Recipe.findOne({ _id: recipeId, user: req.userId });
  if (!recipe) throw new ApiError(404, "Recipe not found", { recipeId: "Choose one of your saved recipes" });
  return recipe;
}

// The user's own recipes used by these meals, by id.
export async function loadRecipesFor(req, meals) {
  const ids = [...new Set(meals.filter((m) => m.recipeId).map((m) => String(m.recipeId)))];
  if (!ids.length) return new Map();
  const recipes = await Recipe.find({ _id: { $in: ids }, user: req.userId });
  return new Map(recipes.map((r) => [String(r._id ?? r.id), r]));
}

// A logged meal whose diary entry was deleted counts as not logged again.
async function dropMissingDiaryLinks(req, resolved) {
  const ids = resolved.filter((m) => m.diaryEntryId).map((m) => m.diaryEntryId);
  if (!ids.length) return resolved;
  const found = await DiaryEntry.find({ _id: { $in: ids }, user: req.userId }).select("_id");
  const present = new Set(found.map((e) => String(e._id ?? e.id)));
  return resolved.map((m) =>
    m.diaryEntryId && !present.has(m.diaryEntryId) ? { ...m, diaryEntryId: null, loggedAt: null } : m,
  );
}

async function resolveOne(req, meal) {
  const recipe = meal.recipeId ? await Recipe.findOne({ _id: meal.recipeId, user: req.userId }) : null;
  const [resolved] = await dropMissingDiaryLinks(req, [resolvePlannedMeal(meal, recipe)]);
  return resolved;
}

// What the meal is: name, unit, per-unit snapshot and amount, from a recipe or a custom food.
async function buildSource(req, { recipeId, food, amount }, errors) {
  if (food) {
    return { sourceType: "food", recipeId: null, name: food.name, amount: amount ?? food.grams, ...foodPerUnit(food) };
  }

  const recipe = await findOwnRecipe(req, recipeId);
  const source = { sourceType: "recipe", recipeId: recipe._id ?? recipe.id, name: recipe.name, ...recipePerUnit(recipe) };
  // One serving by default; a cooked-weight recipe needs the grams.
  source.amount = amount ?? (source.portionUnit === "serving" ? 1 : undefined);
  if (source.amount === undefined) errors.amount = "Enter the portion in grams for this cooked-weight recipe";
  return source;
}

function checkAmount(source, errors) {
  if (errors.amount) return;
  const message = amountError(source.amount, source.portionUnit);
  if (message) errors.amount = message;
  else source.amount = roundAmount(source.amount, source.portionUnit);
}

// GET /api/v1/meal-plans?from=YYYY-MM-DD&days=7
export async function getPlan(req, res) {
  const { errors, value } = validatePlanQuery(req.query);
  failIfInvalid(errors);

  const dates = dateRange(value.from, value.days);
  const to = dates.at(-1);

  const [meals, targetDoc] = await Promise.all([
    PlannedMeal.find({ user: req.userId, date: { $gte: value.from, $lte: to } }).sort({ date: 1, createdAt: 1 }),
    NutritionTarget.findOne({ user: req.userId }),
  ]);
  const recipes = await loadRecipesFor(req, meals);
  const resolved = await dropMissingDiaryLinks(
    req,
    meals.map((meal) => resolvePlannedMeal(meal, recipes.get(String(meal.recipeId)))),
  );

  const targets = targetDoc ? targetDoc.toJSON() : null;
  const days = buildPlanDays(dates, resolved, targets, MEAL_TYPES);
  const plannedDays = days.filter((d) => d.mealCount > 0);
  const totals = sumNutrition(plannedDays.map((d) => d.totals));
  const dailyAverage = plannedDays.length
    ? sumNutrition(plannedDays.map((d) => ({
        calories: d.totals.calories / plannedDays.length,
        proteinGrams: d.totals.proteinGrams / plannedDays.length,
        carbsGrams: d.totals.carbsGrams / plannedDays.length,
        fatGrams: d.totals.fatGrams / plannedDays.length,
      })))
    : null;

  res.json({
    success: true,
    data: {
      from: value.from,
      to,
      previousFrom: addDays(value.from, -value.days),
      nextFrom: addDays(value.from, value.days),
      targets,
      days,
      summary: {
        mealCount: resolved.length,
        plannedDayCount: plannedDays.length,
        totals,
        dailyAverage,
        averageVsTargets: dailyAverage ? compareWithTargets(dailyAverage, targets) : null,
      },
    },
  });
}

// POST /api/v1/meal-plans/items
export async function createPlannedMeal(req, res) {
  const { errors, value } = validatePlannedMealCreate(req.body);
  failIfInvalid(errors);

  const source = await buildSource(req, value, errors);
  checkAmount(source, errors);
  failIfInvalid(errors);

  const meal = await PlannedMeal.create({ user: req.userId, date: value.date, mealType: value.mealType, ...source });
  res.status(201).json({ success: true, data: { meal: await resolveOne(req, meal) } });
}

// PATCH /api/v1/meal-plans/items/:id
export async function updatePlannedMeal(req, res) {
  const meal = await findOwnMeal(req);
  const { errors, value } = validatePlannedMealPatch(req.body);
  failIfInvalid(errors);

  if (value.date) meal.date = value.date;
  if (value.mealType) meal.mealType = value.mealType;

  if (value.recipeId || value.food) {
    // Replace the item. A new recipe starts at 1 serving unless an amount is sent.
    const source = await buildSource(req, value, errors);
    checkAmount(source, errors);
    failIfInvalid(errors);
    Object.assign(meal, source);
  } else if (value.amount !== undefined) {
    // Change the portion. A recipe whose unit has changed must be replaced, not resized.
    let portionUnit = meal.portionUnit;
    if (meal.sourceType === "recipe" && meal.recipeId) {
      const recipe = await Recipe.findOne({ _id: meal.recipeId, user: req.userId });
      if (recipe) {
        const live = recipePerUnit(recipe);
        if (live.portionUnit !== meal.portionUnit) {
          throw new ApiError(409, "This recipe now uses a different portion unit. Replace the meal with the recipe again.");
        }
        Object.assign(meal, { name: recipe.name, perUnit: live.perUnit, ingredientsPerUnit: live.ingredientsPerUnit });
        portionUnit = live.portionUnit;
      }
    }
    const message = amountError(value.amount, portionUnit);
    if (message) failIfInvalid({ amount: message });
    meal.amount = roundAmount(value.amount, portionUnit);
  }

  await meal.save();
  res.json({ success: true, data: { meal: await resolveOne(req, meal) } });
}

// DELETE /api/v1/meal-plans/items/:id — the diary entry, if it was logged, is kept.
export async function deletePlannedMeal(req, res) {
  const meal = await findOwnMeal(req);
  await meal.deleteOne();
  res.json({ success: true, data: { id: String(meal._id ?? meal.id), deleted: true } });
}

// POST /api/v1/meal-plans/items/:id/log — copy the planned portion into the food diary.
export async function logPlannedMeal(req, res) {
  const meal = await findOwnMeal(req);
  const { errors, value } = validatePlannedMealLog(req.body);
  failIfInvalid(errors);

  const resolved = await resolveOne(req, meal);
  if (resolved.diaryEntryId) {
    throw new ApiError(409, "This planned meal is already in your food diary");
  }

  // The diary keeps its own copy of the numbers, so later plan or recipe edits never change it.
  const entry = await DiaryEntry.create({
    user: req.userId,
    date: value.date ?? meal.date,
    mealType: value.mealType ?? meal.mealType,
    sourceType: "planned",
    recipeId: resolved.recipeId && resolved.recipeStatus !== "deleted" ? resolved.recipeId : null,
    name: resolved.name,
    portions: meal.amount,
    portionUnit: meal.portionUnit,
    ...resolved.nutrition,
  });

  meal.diaryEntryId = entry._id ?? entry.id;
  meal.loggedAt = new Date();
  await meal.save();

  res.status(201).json({
    success: true,
    data: { entry: formatDiaryEntry(entry), meal: await resolveOne(req, meal) },
  });
}

// GET /api/v1/meal-plans/targets
export async function getTargets(req, res) {
  const target = await NutritionTarget.findOne({ user: req.userId });
  res.json({ success: true, data: { targets: target ? target.toJSON() : null } });
}

// PUT /api/v1/meal-plans/targets
export async function saveTargets(req, res) {
  const { errors, value } = validateTargets(req.body);
  failIfInvalid(errors);

  const target = await NutritionTarget.findOneAndUpdate(
    { user: req.userId },
    { $set: value },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
  );
  res.json({ success: true, data: { targets: target.toJSON() } });
}

// DELETE /api/v1/meal-plans/targets
export async function deleteTargets(req, res) {
  await NutritionTarget.deleteOne({ user: req.userId });
  res.json({ success: true, data: { targets: null, deleted: true } });
}
