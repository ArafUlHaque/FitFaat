/*
 * Meal scheduling and shopping list rules (requirement 4.9)
 * ---------------------------------------------------------
 * Pure functions (no database, no network) so they are easy to test.
 *
 * Every planned meal stores its nutrition "per unit": per serving for a recipe split
 * into servings, or per gram for a cooked-weight recipe or a custom food. The planned
 * nutrition is then simply perUnit × amount, so changing the portion updates the totals.
 */
import { calculateRecipeTotals } from "../recipes/recipe.rules.js";

export const PLAN_SOURCES = ["recipe", "food"];
export const PORTION_UNITS = ["serving", "g"];
export const DEFAULT_PLAN_DAYS = 7;
export const MAX_PLAN_DAYS = 14;

// Meals can be planned from today up to 4 weeks ahead. Past days stay viewable
// (and their meals can still be logged), but nothing new is planned on them.
export const PLAN_AHEAD_DAYS = 28;

// A day's planned total within ±10% of the target counts as "on target".
export const TARGET_TOLERANCE = 0.1;

const NUTRIENTS = ["calories", "proteinGrams", "carbsGrams", "fatGrams"];

function round1(num) {
  return Math.round((num + Number.EPSILON) * 10) / 10;
}

// ---------- Dates (YYYY-MM-DD local dates, as the diary uses) ----------

export function addDays(isoDate, n) {
  const [y, m, d] = isoDate.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + n));
  return date.toISOString().slice(0, 10);
}

// The message for a date outside the planning window, or null if it's inside.
// ISO dates compare correctly as strings.
export function planDateError(date, today) {
  if (date < today) return "Meals can only be planned from today onwards";
  const last = addDays(today, PLAN_AHEAD_DAYS);
  if (date > last) return `Meals can be planned up to ${PLAN_AHEAD_DAYS / 7} weeks ahead (until ${last})`;
  return null;
}

export function dateRange(from, days) {
  return Array.from({ length: days }, (_, i) => addDays(from, i));
}

// ---------- Per-unit nutrition ----------

// A recipe's nutrition for one serving, or for one gram of the cooked dish.
export function recipePerUnit(recipe) {
  const isCooked = recipe.splitMode === "cooked_weight";
  const divisor = isCooked ? recipe.cookedWeightGrams : recipe.servings;
  const totals = calculateRecipeTotals(recipe.ingredients);

  return {
    portionUnit: isCooked ? "g" : "serving",
    perUnit: Object.fromEntries(NUTRIENTS.map((key) => [key, totals[key] / divisor])),
    // Raw ingredient grams needed for one unit, for the shopping list.
    ingredientsPerUnit: (recipe.ingredients || []).map((item) => ({
      name: item.name,
      grams: item.grams / divisor,
    })),
  };
}

// A custom food entered as "this many grams has these nutrients" → per gram.
export function foodPerUnit(food) {
  return {
    portionUnit: "g",
    perUnit: Object.fromEntries(NUTRIENTS.map((key) => [key, food[key] / food.grams])),
    ingredientsPerUnit: [{ name: food.name, grams: 1 }],
  };
}

export function nutritionFor(perUnit, amount) {
  return {
    calories: Math.round(perUnit.calories * amount),
    proteinGrams: round1(perUnit.proteinGrams * amount),
    carbsGrams: round1(perUnit.carbsGrams * amount),
    fatGrams: round1(perUnit.fatGrams * amount),
  };
}

/**
 * The numbers to show for one planned meal.
 * A recipe meal follows the recipe as it is now, because a plan is about the future.
 * If the recipe was deleted, or now uses a different portion unit (servings ↔ grams),
 * the snapshot saved with the meal is used instead and flagged so the page can say so.
 */
export function resolvePlannedMeal(meal, recipe) {
  let { perUnit, ingredientsPerUnit } = meal;
  let recipeStatus = null;

  if (meal.sourceType === "recipe") {
    if (!recipe) {
      recipeStatus = "deleted";
    } else {
      const live = recipePerUnit(recipe);
      if (live.portionUnit === meal.portionUnit) {
        ({ perUnit, ingredientsPerUnit } = live);
      } else {
        recipeStatus = "unit_changed";
      }
    }
  }

  return {
    id: meal.id ?? String(meal._id),
    date: meal.date,
    mealType: meal.mealType,
    sourceType: meal.sourceType,
    recipeId: meal.recipeId ? String(meal.recipeId) : null,
    name: recipe && recipeStatus === null ? recipe.name : meal.name,
    amount: meal.amount,
    portionUnit: meal.portionUnit,
    recipeStatus,
    nutrition: nutritionFor(perUnit, meal.amount),
    ingredients: ingredientsPerUnit.map((item) => ({
      name: item.name,
      grams: item.grams * meal.amount,
    })),
    diaryEntryId: meal.diaryEntryId ? String(meal.diaryEntryId) : null,
    loggedAt: meal.loggedAt ?? null,
  };
}

// ---------- Totals and targets ----------

export function sumNutrition(list = []) {
  const raw = list.reduce(
    (acc, item) => Object.fromEntries(NUTRIENTS.map((key) => [key, acc[key] + (item[key] || 0)])),
    { calories: 0, proteinGrams: 0, carbsGrams: 0, fatGrams: 0 },
  );
  return {
    calories: Math.round(raw.calories),
    proteinGrams: round1(raw.proteinGrams),
    carbsGrams: round1(raw.carbsGrams),
    fatGrams: round1(raw.fatGrams),
  };
}

/**
 * Compares planned totals with the user's targets, one nutrient at a time.
 * A nutrient without a target (null) is left out. Status is "under", "on" or "over".
 */
export function compareWithTargets(totals, targets) {
  if (!targets) return null;

  const result = {};
  for (const key of NUTRIENTS) {
    const target = targets[key];
    if (target === null || target === undefined) continue;

    const planned = totals[key];
    const difference = key === "calories" ? Math.round(planned - target) : round1(planned - target);
    const band = target * TARGET_TOLERANCE;
    const status = planned < target - band ? "under" : planned > target + band ? "over" : "on";
    const percent = target > 0 ? Math.round((planned / target) * 100) : null;

    result[key] = { planned, target, difference, percent, status };
  }
  return result;
}

// Groups resolved meals into days → meal slots, with each day's totals and target comparison.
export function buildPlanDays(dates, meals, targets, mealTypes) {
  return dates.map((date) => {
    const dayMeals = meals.filter((meal) => meal.date === date);
    const totals = sumNutrition(dayMeals.map((meal) => meal.nutrition));
    return {
      date,
      meals: Object.fromEntries(mealTypes.map((type) => [type, dayMeals.filter((m) => m.mealType === type)])),
      mealCount: dayMeals.length,
      totals,
      vsTargets: dayMeals.length ? compareWithTargets(totals, targets) : null,
    };
  });
}

// ---------- Shopping list ----------

// "  Chicken   Breast " and "chicken breast" are the same thing on a shopping list.
export function shoppingKey(name) {
  return String(name).trim().replace(/\s+/g, " ").toLowerCase();
}

// Small amounts keep one decimal (0.5 g of salt); bigger ones round up to whole grams,
// because buying slightly too much is better than too little.
export function roundShoppingGrams(grams) {
  return grams < 10 ? Math.max(0.1, round1(grams)) : Math.ceil(grams - 1e-9);
}

/**
 * Adds up the ingredients of the selected (resolved) meals by name.
 * Each line remembers which meals need it, so the list can say "for Chicken curry, Oats".
 */
export function buildShoppingItems(meals) {
  const lines = new Map();

  for (const meal of meals) {
    for (const ingredient of meal.ingredients) {
      const key = shoppingKey(ingredient.name);
      if (!key) continue;
      const line = lines.get(key) ?? { name: ingredient.name.trim().replace(/\s+/g, " "), grams: 0, forMeals: [] };
      line.grams += ingredient.grams;
      if (!line.forMeals.includes(meal.name)) line.forMeals.push(meal.name);
      lines.set(key, line);
    }
  }

  return [...lines.values()]
    .map((line) => ({
      name: line.name,
      grams: roundShoppingGrams(line.grams),
      forMeals: line.forMeals.slice(0, 10),
      checked: false,
      source: "plan",
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const shortDay = (iso) => {
  const [, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]}`;
};

// The default list name: "Shopping for 18 Dec" or "Shopping for 18 Dec – 24 Dec".
export function shoppingListName(fromDate, toDate) {
  return fromDate === toDate
    ? `Shopping for ${shortDay(fromDate)}`
    : `Shopping for ${shortDay(fromDate)} – ${shortDay(toDate)}`;
}
