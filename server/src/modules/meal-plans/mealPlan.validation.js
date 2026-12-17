import { MEAL_TYPES } from "../diary/diary.model.js";
import { isValidISODate, todayLocalISO } from "../habits/habit.rules.js";
import { isText } from "../../utils/validation.js";
import { DEFAULT_PLAN_DAYS, MAX_PLAN_DAYS, planDateError } from "./mealPlan.rules.js";

const OBJECT_ID = /^[a-f\d]{24}$/i;
const isObjectId = (s) => typeof s === "string" && OBJECT_ID.test(s.trim());
const isNumberInRange = (n, min, max) => typeof n === "number" && Number.isFinite(n) && n >= min && n <= max;
const isPlainObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

const round1 = (n) => Math.round((n + Number.EPSILON) * 10) / 10;
const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

const DATE_MESSAGE = "date must be a valid calendar date in YYYY-MM-DD format";
const MEAL_MESSAGE = `mealType must be one of: ${MEAL_TYPES.join(", ")}`;

// GET /meal-plans?from=YYYY-MM-DD&days=7
export function validatePlanQuery(query = {}) {
  const errors = {};
  const from = query.from === undefined || query.from === "" ? todayLocalISO() : query.from;
  if (!isValidISODate(from)) errors.from = "from must be a valid calendar date in YYYY-MM-DD format";

  const days = query.days === undefined || query.days === "" ? DEFAULT_PLAN_DAYS : Number(query.days);
  if (!Number.isInteger(days) || days < 1 || days > MAX_PLAN_DAYS) {
    errors.days = `days must be a whole number from 1 to ${MAX_PLAN_DAYS}`;
  }

  return { errors, value: { from: typeof from === "string" ? from.trim() : from, days } };
}

// Servings can be 0.25 of a serving; grams start at 1 g.
export function amountError(amount, portionUnit) {
  if (portionUnit === "g") {
    return isNumberInRange(amount, 1, 5000) ? null : "Portion must be from 1 to 5,000 g";
  }
  return isNumberInRange(amount, 0.25, 50) ? null : "Servings must be from 0.25 to 50";
}

export function roundAmount(amount, portionUnit) {
  return portionUnit === "g" ? round1(amount) : round2(amount);
}

/**
 * A custom food: "this many grams contains these nutrients".
 * Protein, carbs and fat are weights inside the food, so together they can't be heavier than it.
 */
export function validateFood(food, errors, path = "food") {
  if (!isPlainObject(food)) {
    errors[path] = "food must be an object with name, grams, calories, proteinGrams, carbsGrams and fatGrams";
    return null;
  }

  const before = Object.keys(errors).length;
  if (!isText(food.name, 1, 100)) errors[`${path}.name`] = "Food name is required (1 to 100 characters)";
  if (!isNumberInRange(food.grams, 1, 5000)) errors[`${path}.grams`] = "Amount must be from 1 to 5,000 g";
  if (!isNumberInRange(food.calories, 0, 20000)) errors[`${path}.calories`] = "Calories must be from 0 to 20,000 kcal";
  for (const [key, label] of [["proteinGrams", "Protein"], ["carbsGrams", "Carbohydrates"], ["fatGrams", "Fat"]]) {
    if (!isNumberInRange(food[key] ?? 0, 0, 2000)) errors[`${path}.${key}`] = `${label} must be from 0 to 2,000 g`;
  }
  if (Object.keys(errors).length > before) return null;

  const macros = (food.proteinGrams ?? 0) + (food.carbsGrams ?? 0) + (food.fatGrams ?? 0);
  if (macros > food.grams) {
    errors[`${path}.grams`] = "Protein, carbs and fat together can't weigh more than the food";
    return null;
  }

  return {
    name: food.name.trim(),
    grams: round1(food.grams),
    calories: Math.round(food.calories),
    proteinGrams: round1(food.proteinGrams ?? 0),
    carbsGrams: round1(food.carbsGrams ?? 0),
    fatGrams: round1(food.fatGrams ?? 0),
  };
}

// Exactly one of recipeId or food says what is planned. The recipe's amount is checked
// in the controller, once we know whether the recipe uses servings or grams.
function validateSource(body, errors, { required }) {
  const hasRecipe = body.recipeId !== undefined && body.recipeId !== null;
  const hasFood = body.food !== undefined && body.food !== null;

  if (hasRecipe && hasFood) {
    errors.source = "Send either recipeId or food, not both";
    return null;
  }
  if (!hasRecipe && !hasFood) {
    if (required) errors.source = "Choose a saved recipe (recipeId) or enter a food (food)";
    return null;
  }
  if (hasRecipe) {
    if (!isObjectId(body.recipeId)) {
      errors.recipeId = "Invalid recipeId";
      return null;
    }
    return { recipeId: body.recipeId.trim() };
  }
  const food = validateFood(body.food, errors);
  return food ? { food } : null;
}

// POST /meal-plans/items
export function validatePlannedMealCreate(body = {}) {
  const errors = {};
  if (!isPlainObject(body)) return { errors: { body: "Request body must be a JSON object" }, value: {} };

  if (!isValidISODate(body.date)) errors.date = DATE_MESSAGE;
  else {
    const message = planDateError(body.date.trim(), todayLocalISO());
    if (message) errors.date = message;
  }
  if (!MEAL_TYPES.includes(body.mealType)) errors.mealType = MEAL_MESSAGE;
  const source = validateSource(body, errors, { required: true });

  return {
    errors,
    value: {
      date: typeof body.date === "string" ? body.date.trim() : body.date,
      mealType: body.mealType,
      amount: body.amount,
      ...source,
    },
  };
}

// PATCH /meal-plans/items/:id — move it, change the portion, or replace it.
export function validatePlannedMealPatch(body = {}) {
  const errors = {};
  if (!isPlainObject(body)) return { errors: { body: "Request body must be a JSON object" }, value: {} };

  const allowed = ["date", "mealType", "amount", "recipeId", "food"];
  if (!allowed.some((key) => body[key] !== undefined)) {
    return { errors: { body: "Provide at least one of: date, mealType, amount, recipeId, food" }, value: {} };
  }

  const value = {};
  // Only a move is limited: a meal already on a past day can still be resized or replaced.
  if (body.date !== undefined) {
    if (!isValidISODate(body.date)) errors.date = DATE_MESSAGE;
    else {
      const message = planDateError(body.date.trim(), todayLocalISO());
      if (message) errors.date = message;
      else value.date = body.date.trim();
    }
  }
  if (body.mealType !== undefined) {
    if (!MEAL_TYPES.includes(body.mealType)) errors.mealType = MEAL_MESSAGE;
    else value.mealType = body.mealType;
  }
  if (body.amount !== undefined) value.amount = body.amount;

  const source = validateSource(body, errors, { required: false });
  if (source) Object.assign(value, source);

  return { errors, value };
}

// POST /meal-plans/items/:id/log — defaults to the planned date and meal.
export function validatePlannedMealLog(body = {}) {
  const errors = {};
  const value = {};
  if (!isPlainObject(body)) return { errors, value };

  if (body.date !== undefined) {
    if (!isValidISODate(body.date)) errors.date = DATE_MESSAGE;
    else value.date = body.date.trim();
  }
  if (body.mealType !== undefined) {
    if (!MEAL_TYPES.includes(body.mealType)) errors.mealType = MEAL_MESSAGE;
    else value.mealType = body.mealType;
  }
  return { errors, value };
}

// PUT /meal-plans/targets — daily kcal is required, each macro target is optional.
export function validateTargets(body = {}) {
  const errors = {};
  if (!isPlainObject(body)) return { errors: { body: "Request body must be a JSON object" }, value: {} };

  if (!isNumberInRange(body.calories, 500, 10000)) {
    errors.calories = "Daily calorie target must be from 500 to 10,000 kcal";
  }

  const value = { calories: Math.round(body.calories) };
  for (const [key, label] of [["proteinGrams", "Protein"], ["carbsGrams", "Carbohydrate"], ["fatGrams", "Fat"]]) {
    const raw = body[key];
    if (raw === undefined || raw === null || raw === "") {
      value[key] = null;
    } else if (!isNumberInRange(raw, 1, 1000)) {
      errors[key] = `${label} target must be from 1 to 1,000 g, or left empty`;
    } else {
      value[key] = Math.round(raw);
    }
  }
  return { errors, value };
}

// POST /meal-plans/shopping-lists
export function validateShoppingListCreate(body = {}) {
  const errors = {};
  if (!isPlainObject(body)) return { errors: { body: "Request body must be a JSON object" }, value: {} };

  const ids = body.plannedMealIds;
  if (!Array.isArray(ids) || ids.length < 1 || ids.length > 200) {
    errors.plannedMealIds = "Select between 1 and 200 planned meals";
  } else if (!ids.every(isObjectId)) {
    errors.plannedMealIds = "plannedMealIds must be planned meal ids";
  }

  let name = null;
  if (body.name !== undefined && body.name !== null && body.name !== "") {
    if (!isText(body.name, 1, 80)) errors.name = "List name must be 1 to 80 characters";
    else name = body.name.trim();
  }

  return {
    errors,
    value: { name, plannedMealIds: Array.isArray(ids) ? [...new Set(ids.map((id) => String(id).trim()))] : [] },
  };
}

// PUT /meal-plans/shopping-lists/:id — the edited list replaces the saved one.
export function validateShoppingListUpdate(body = {}) {
  const errors = {};
  if (!isPlainObject(body)) return { errors: { body: "Request body must be a JSON object" }, value: {} };

  if (!isText(body.name, 1, 80)) errors.name = "List name is required (1 to 80 characters)";

  const items = [];
  if (!Array.isArray(body.items) || body.items.length > 300) {
    errors.items = "items must be a list of up to 300 items";
  } else {
    body.items.forEach((item, index) => {
      const path = `items[${index}]`;
      if (!isPlainObject(item)) {
        errors[path] = "Each item must be an object";
        return;
      }
      if (!isText(item.name, 1, 100)) errors[`${path}.name`] = "Item name is required (1 to 100 characters)";
      const grams = item.grams === undefined || item.grams === "" ? null : item.grams;
      if (grams !== null && !isNumberInRange(grams, 0.1, 100000)) {
        errors[`${path}.grams`] = "Amount must be at least 0.1 g, or left empty";
      }
      if (item.checked !== undefined && typeof item.checked !== "boolean") {
        errors[`${path}.checked`] = "checked must be true or false";
      }
      if (item.id !== undefined && item.id !== null && !isObjectId(item.id)) {
        errors[`${path}.id`] = "Invalid item id";
      }
      items.push({
        id: item.id ?? null,
        name: typeof item.name === "string" ? item.name.trim() : item.name,
        grams: grams === null ? null : round1(grams),
        checked: item.checked === true,
      });
    });
  }

  return { errors, value: { name: typeof body.name === "string" ? body.name.trim() : body.name, items } };
}
