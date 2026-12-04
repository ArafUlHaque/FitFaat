import { MEAL_TYPES } from "../diary/diary.model.js";
import { isValidISODate, todayLocalISO } from "../habits/habit.rules.js";
import { resolveIngredientNutrition, SPLIT_MODES } from "./recipe.rules.js";

const isText = (s, min, max) =>
  typeof s === "string" && s.trim().length >= min && s.trim().length <= max;
const isNumberInRange = (n, min, max, inclusiveMin = true) =>
  typeof n === "number" &&
  Number.isFinite(n) &&
  (inclusiveMin ? n >= min : n > min) &&
  n <= max;

function validateIngredient(item, path, errors) {
  if (!item || typeof item !== "object") {
    errors[path] = "Each ingredient must be an object";
    return null;
  }

  if (!isText(item.name, 1, 80)) {
    errors[`${path}.name`] = "Ingredient name is required (up to 80 characters)";
  }
  if (!isNumberInRange(item.grams, 0.01, 50000)) {
    errors[`${path}.grams`] = "grams must be a number of at least 0.01";
  }

  const hasCalories = item.calories !== undefined || item.caloriesPer100g !== undefined;
  if (!hasCalories) {
    errors[`${path}.calories`] = "Provide calories (or caloriesPer100g)";
  } else if (item.calories !== undefined && !isNumberInRange(item.calories, 0, 50000)) {
    errors[`${path}.calories`] = "calories must be between 0 and 50000";
  } else if (item.caloriesPer100g !== undefined && !isNumberInRange(item.caloriesPer100g, 0, 1000)) {
    errors[`${path}.caloriesPer100g`] = "caloriesPer100g must be between 0 and 1000";
  }

  for (const field of ["proteinGrams", "carbsGrams", "fatGrams"]) {
    if (item[field] !== undefined && !isNumberInRange(item[field], 0, 5000)) {
      errors[`${path}.${field}`] = `${field} must be between 0 and 5000`;
    }
  }

  for (const field of ["proteinPer100g", "carbsPer100g", "fatPer100g"]) {
    if (item[field] !== undefined && !isNumberInRange(item[field], 0, 100)) {
      errors[`${path}.${field}`] = `${field} must be between 0 and 100`;
    }
  }

  if (Object.keys(errors).some((k) => k.startsWith(path))) return null;

  return resolveIngredientNutrition({
    ...item,
    name: item.name.trim(),
  });
}

export function validateRecipe(body = {}) {
  const errors = {};

  if (!isText(body.name, 1, 80)) {
    errors.name = "Recipe name is required (1 to 80 characters)";
  }

  let notes = "";
  if (body.notes !== undefined && body.notes !== null) {
    if (typeof body.notes !== "string" || body.notes.trim().length > 500) {
      errors.notes = "notes must be 500 characters or fewer";
    } else {
      notes = body.notes.trim();
    }
  }

  const splitMode = body.splitMode ?? "servings";
  if (!SPLIT_MODES.includes(splitMode)) {
    errors.splitMode = `splitMode must be one of: ${SPLIT_MODES.join(", ")}`;
  }

  let servings = null;
  let cookedWeightGrams = null;

  if (splitMode === "servings") {
    if (!isNumberInRange(body.servings, 0, 1000, false)) {
      errors.servings = "Servings must be greater than zero";
    } else {
      servings = body.servings;
    }
  } else if (splitMode === "cooked_weight") {
    if (!isNumberInRange(body.cookedWeightGrams, 0, 100000, false)) {
      errors.cookedWeightGrams = "Cooked weight (g) must be greater than zero";
    } else {
      cookedWeightGrams = body.cookedWeightGrams;
    }
  }

  const ingredients = [];
  if (
    !Array.isArray(body.ingredients) ||
    body.ingredients.length < 1 ||
    body.ingredients.length > 50
  ) {
    errors.ingredients = "ingredients must be a list of 1 to 50 items";
  } else {
    body.ingredients.forEach((item, index) => {
      const cleaned = validateIngredient(item, `ingredients[${index}]`, errors);
      if (cleaned) ingredients.push(cleaned);
    });
  }

  return {
    errors,
    value: {
      name: body.name?.trim?.(),
      notes,
      splitMode,
      servings,
      cookedWeightGrams,
      ingredients,
    },
  };
}

// Defaults `amount` to 1 only for "servings" mode; requires explicit grams for "cooked_weight".
export function validateRecipeLog(body = {}, splitMode = "servings") {
  const errors = {};

  const date = body.date === undefined ? todayLocalISO() : body.date;
  if (!isValidISODate(date)) {
    errors.date = "date must be a valid calendar date in YYYY-MM-DD format";
  }

  const mealType = body.mealType ?? "lunch";
  if (!MEAL_TYPES.includes(mealType)) {
    errors.mealType = `mealType must be one of: ${MEAL_TYPES.join(", ")}`;
  }

  let amount = body.amount;
  if (amount === undefined) {
    if (splitMode === "cooked_weight") {
      errors.amount = "amount (in grams) is required for cooked_weight recipes";
    } else {
      amount = 1;
    }
  } else if (!isNumberInRange(amount, 0.01, 10000)) {
    errors.amount = "amount must be at least 0.01";
  }

  return {
    errors,
    value: {
      date: typeof date === "string" ? date.trim() : todayLocalISO(),
      mealType,
      amount,
    },
  };
}