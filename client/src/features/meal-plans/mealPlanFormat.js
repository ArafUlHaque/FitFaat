/*
 * Meal plans (4.9): pure helpers for dates, labels, portions and form checks.
 * No React and no network here, so client/test/mealPlanFormat.test.js can test them.
 * The server checks everything again; these only give quick, friendly messages.
 */
export { MEAL_OPTIONS, todayLocalISO } from "../recipes/recipeCalculations.js";

export const PLAN_DAYS = 7;

// Meals can be planned from today up to 4 weeks ahead (the server checks this too).
// Past weeks can still be viewed, and their meals logged.
export const PLAN_AHEAD_DAYS = 28;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const round1 = (n) => Math.round((n + Number.EPSILON) * 10) / 10;
const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

// ---------- Dates (YYYY-MM-DD, the user's local date) ----------

function parts(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return { y, m, d, weekday: new Date(Date.UTC(y, m - 1, d)).getUTCDay() };
}

export function isISODate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const { y, m, d } = parts(value);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

export function addDays(iso, n) {
  const { y, m, d } = parts(iso);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

// "Today", "Tomorrow", "Yesterday", otherwise "Sat 19 Dec".
export function dayLabel(iso, today) {
  if (iso === today) return "Today";
  if (iso === addDays(today, 1)) return "Tomorrow";
  if (iso === addDays(today, -1)) return "Yesterday";
  const { m, d, weekday } = parts(iso);
  return `${WEEKDAYS[weekday]} ${d} ${MONTHS[m - 1]}`;
}

// For sentences: "today", "tomorrow", "yesterday", otherwise "on Sat 19 Dec".
export function whenLabel(iso, today) {
  const label = dayLabel(iso, today);
  return ["Today", "Tomorrow", "Yesterday"].includes(label) ? label.toLowerCase() : `on ${label}`;
}

// "Fri 18 Dec" for the line under a day's name.
export function shortDate(iso) {
  const { m, d, weekday } = parts(iso);
  return `${WEEKDAYS[weekday]} ${d} ${MONTHS[m - 1]}`;
}

export function lastPlanDate(today) {
  return addDays(today, PLAN_AHEAD_DAYS);
}

// A friendly message for a date outside the planning window, or null.
export function planDateError(date, today) {
  if (date < today) return "Choose today or a later day";
  if (date > lastPlanDate(today)) return `You can plan up to 4 weeks ahead, until ${shortDate(lastPlanDate(today))}`;
  return null;
}

export function canPlanOn(date, today) {
  return planDateError(date, today) === null;
}

// Next stops at the week that holds the last day you can plan.
export function canGoForward(from, today) {
  return addDays(from, PLAN_DAYS) <= lastPlanDate(today);
}

// "18 – 24 Dec 2026", "28 Dec 2026 – 3 Jan 2027", or one day: "18 Dec 2026".
export function rangeLabel(from, to) {
  const a = parts(from);
  const b = parts(to);
  if (from === to) return `${a.d} ${MONTHS[a.m - 1]} ${a.y}`;
  if (a.y !== b.y) return `${a.d} ${MONTHS[a.m - 1]} ${a.y} – ${b.d} ${MONTHS[b.m - 1]} ${b.y}`;
  if (a.m !== b.m) return `${a.d} ${MONTHS[a.m - 1]} – ${b.d} ${MONTHS[b.m - 1]} ${b.y}`;
  return `${a.d} – ${b.d} ${MONTHS[b.m - 1]} ${b.y}`;
}

// ---------- Portions ----------

export function amountLabel(amount, portionUnit) {
  if (portionUnit === "g") return `${amount} g`;
  return `${amount} ${amount === 1 ? "serving" : "servings"}`;
}

export function portionLimits(portionUnit) {
  return portionUnit === "g" ? { min: 1, max: 5000, step: 25 } : { min: 0.25, max: 50, step: 0.5 };
}

export function portionError(value, portionUnit) {
  const n = typeof value === "number" ? value : Number(String(value).trim());
  const { min, max } = portionLimits(portionUnit);
  if (String(value).trim() === "" || !Number.isFinite(n) || n < min || n > max) {
    return portionUnit === "g" ? "Enter a portion from 1 to 5,000 g" : "Enter from 0.25 to 50 servings";
  }
  return null;
}

// The − and + buttons: one step, kept inside the limits. Returns null when it can't move.
export function stepPortion(amount, portionUnit, direction) {
  const { min, max, step } = portionLimits(portionUnit);
  const raw = amount + direction * step;
  // Snap to the step grid, so 1.25 + 0.5 → 1.5 rather than 1.75 … unless that doesn't move it.
  let next = direction > 0 ? Math.floor(raw / step) * step : Math.ceil(raw / step) * step;
  if (next === amount) next = raw;
  next = portionUnit === "g" ? Math.round(next) : round2(next);
  if (next < min) next = amount > min ? min : null;
  if (next !== null && next > max) next = amount < max ? max : null;
  return next;
}

// Nutrition of one unit of a recipe (a serving, or a gram of the cooked dish), from GET /recipes.
export function recipeUnit(recipe) {
  const isCooked = recipe.splitMode === "cooked_weight";
  const divisor = isCooked ? recipe.cookedWeightGrams : recipe.servings;
  const t = recipe.totals;
  return {
    portionUnit: isCooked ? "g" : "serving",
    perUnit: {
      calories: t.calories / divisor,
      proteinGrams: t.proteinGrams / divisor,
      carbsGrams: t.carbsGrams / divisor,
      fatGrams: t.fatGrams / divisor,
    },
  };
}

export function scaleNutrition(perUnit, amount) {
  return {
    calories: Math.round(perUnit.calories * amount),
    proteinGrams: round1(perUnit.proteinGrams * amount),
    carbsGrams: round1(perUnit.carbsGrams * amount),
    fatGrams: round1(perUnit.fatGrams * amount),
  };
}

// A planned meal's nutrition per unit, worked back from its total, for live previews.
export function perUnitOf(meal) {
  const a = meal.amount || 1;
  const n = meal.nutrition;
  return { calories: n.calories / a, proteinGrams: n.proteinGrams / a, carbsGrams: n.carbsGrams / a, fatGrams: n.fatGrams / a };
}

// ---------- Targets ----------

export const NUTRIENT_LABELS = {
  calories: { label: "Energy", short: "kcal", unit: "kcal" },
  proteinGrams: { label: "Protein", short: "P", unit: "g" },
  carbsGrams: { label: "Carbs", short: "C", unit: "g" },
  fatGrams: { label: "Fat", short: "F", unit: "g" },
};

// "On target", "320 kcal under", "12 g over". Colour is never the only signal (DESIGN.md).
export function targetStatusText(comparison, key) {
  if (!comparison) return "";
  const unit = NUTRIENT_LABELS[key].unit;
  if (comparison.status === "on") return "On target";
  const amount = Math.abs(comparison.difference).toLocaleString("en-GB");
  return `${amount} ${unit} ${comparison.status}`;
}

export function formatNumber(n) {
  return Number(n).toLocaleString("en-GB");
}

function numberField(raw) {
  const text = String(raw ?? "").trim();
  return text === "" ? null : Number(text);
}

export function validateTargetsDraft(draft) {
  const errors = {};
  const calories = numberField(draft.calories);
  if (calories === null || !Number.isFinite(calories) || calories < 500 || calories > 10000) {
    errors.calories = "Enter a daily target from 500 to 10,000 kcal";
  }
  const payload = { calories };
  for (const key of ["proteinGrams", "carbsGrams", "fatGrams"]) {
    const n = numberField(draft[key]);
    if (n !== null && (!Number.isFinite(n) || n < 1 || n > 1000)) errors[key] = "Enter 1 to 1,000 g, or leave it empty";
    payload[key] = n;
  }
  return { errors, payload };
}

// ---------- Planned meal form ----------

export function validateFoodDraft(draft) {
  const errors = {};
  const name = String(draft.name ?? "").trim();
  if (!name || name.length > 100) errors.name = "Enter the food's name (up to 100 characters)";

  const grams = numberField(draft.grams);
  if (grams === null || !Number.isFinite(grams) || grams < 1 || grams > 5000) errors.grams = "Enter 1 to 5,000 g";

  const calories = numberField(draft.calories);
  if (calories === null || !Number.isFinite(calories) || calories < 0 || calories > 20000) {
    errors.calories = "Enter 0 to 20,000 kcal";
  }

  const macros = {};
  for (const key of ["proteinGrams", "carbsGrams", "fatGrams"]) {
    const n = numberField(draft[key]) ?? 0;
    if (!Number.isFinite(n) || n < 0 || n > 2000) errors[key] = "Enter 0 to 2,000 g";
    macros[key] = n;
  }
  if (!errors.grams && macros.proteinGrams + macros.carbsGrams + macros.fatGrams > grams) {
    errors.grams = "Protein, carbs and fat together can't weigh more than the food";
  }

  return { errors, food: { name, grams, calories, ...macros } };
}

// ---------- Shopping lists ----------

// Meals that are planned but not logged yet are ticked by default.
export function defaultShoppingSelection(days) {
  return days.flatMap((day) => Object.values(day.meals).flat()).filter((m) => !m.diaryEntryId).map((m) => m.id);
}

export function formatGrams(grams) {
  if (grams === null || grams === undefined) return "";
  return grams >= 1000 ? `${round2(grams / 1000)} kg` : `${grams} g`;
}

export function validateShoppingDraft(draft) {
  const errors = {};
  if (!draft.name.trim() || draft.name.trim().length > 80) errors.name = "Give the list a name (up to 80 characters)";

  const items = draft.items.map((item, index) => {
    const name = item.name.trim();
    if (!name || name.length > 100) errors[`items[${index}].name`] = "Enter the item's name";
    const grams = numberField(item.grams);
    if (grams !== null && (!Number.isFinite(grams) || grams < 0.1)) {
      errors[`items[${index}].grams`] = "Enter at least 0.1 g, or leave it empty";
    }
    return { ...(item.id ? { id: item.id } : {}), name, grams, checked: item.checked };
  });

  return { errors, payload: { name: draft.name.trim(), items } };
}

// "For Chicken curry, Overnight oats". Nothing when the only meal is the item itself (a banana for "Banana").
export function forMealsText(item) {
  const meals = item.forMeals ?? [];
  if (meals.length === 0) return "";
  if (meals.length === 1 && meals[0].trim().toLowerCase() === item.name.trim().toLowerCase()) return "";
  return `For ${meals.join(", ")}`;
}

export function checkedSummary(items) {
  const done = items.filter((i) => i.checked).length;
  return `${done} of ${items.length} bought`;
}
