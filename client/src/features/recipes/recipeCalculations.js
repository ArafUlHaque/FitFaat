export const SPLIT_MODES = ["servings", "cooked_weight"];

export const MEAL_OPTIONS = [
  { value: "breakfast", label: "Breakfast" },
  { value: "lunch", label: "Lunch" },
  { value: "dinner", label: "Dinner" },
  { value: "snack", label: "Snack" },
];

function round1(num) {
  return Math.round((num + Number.EPSILON) * 10) / 10;
}

function round2(num) {
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

export function todayLocalISO(now = new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function computeIngredientNutrition(item = {}) {
  const grams = Math.max(0, Number(item.grams) || 0);
  const mode = item.entryMode === "per_100g" ? "per_100g" : "total";
  const scale = mode === "per_100g" ? grams / 100 : 1;

  const calories = Math.max(0, (Number(item.calories) || 0) * scale);
  const proteinGrams = Math.max(0, (Number(item.proteinGrams) || 0) * scale);
  const carbsGrams = Math.max(0, (Number(item.carbsGrams) || 0) * scale);
  const fatGrams = Math.max(0, (Number(item.fatGrams) || 0) * scale);

  return {
    name: typeof item.name === "string" ? item.name.trim() : "",
    grams: round2(grams),
    calories: Math.round(calories),
    proteinGrams: round1(proteinGrams),
    carbsGrams: round1(carbsGrams),
    fatGrams: round1(fatGrams),
  };
}

export function computeRecipeTotals(ingredients = []) {
  const resolved = ingredients.map(computeIngredientNutrition);
  const raw = resolved.reduce(
    (acc, item) => ({
      rawWeightGrams: acc.rawWeightGrams + item.grams,
      calories: acc.calories + item.calories,
      proteinGrams: acc.proteinGrams + item.proteinGrams,
      carbsGrams: acc.carbsGrams + item.carbsGrams,
      fatGrams: acc.fatGrams + item.fatGrams,
    }),
    { rawWeightGrams: 0, calories: 0, proteinGrams: 0, carbsGrams: 0, fatGrams: 0 },
  );

  return {
    ingredientCount: resolved.length,
    rawWeightGrams: round1(raw.rawWeightGrams),
    calories: Math.round(raw.calories),
    proteinGrams: round1(raw.proteinGrams),
    carbsGrams: round1(raw.carbsGrams),
    fatGrams: round1(raw.fatGrams),
  };
}

export function computePerPortion(totals, { splitMode = "servings", servings, cookedWeightGrams }) {
  const divisor =
    splitMode === "cooked_weight" ? Number(cookedWeightGrams) / 100 : Number(servings);

  if (!Number.isFinite(divisor) || divisor <= 0) {
    return {
      valid: false,
      basis: splitMode === "cooked_weight" ? "per 100g cooked" : "per serving",
      calories: 0,
      proteinGrams: 0,
      carbsGrams: 0,
      fatGrams: 0,
      macroBar: { proteinPercent: 0, carbsPercent: 0, fatPercent: 0 },
    };
  }

  const calories = Math.round(totals.calories / divisor);
  const proteinGrams = round1(totals.proteinGrams / divisor);
  const carbsGrams = round1(totals.carbsGrams / divisor);
  const fatGrams = round1(totals.fatGrams / divisor);

  const macroSum = proteinGrams + carbsGrams + fatGrams;
  const macroBar =
    macroSum > 0
      ? {
          proteinPercent: Math.round((proteinGrams / macroSum) * 100),
          carbsPercent: Math.round((carbsGrams / macroSum) * 100),
          fatPercent: Math.max(
            0,
            100 -
              Math.round((proteinGrams / macroSum) * 100) -
              Math.round((carbsGrams / macroSum) * 100),
          ),
        }
      : { proteinPercent: 0, carbsPercent: 0, fatPercent: 0 };

  return {
    valid: true,
    basis: splitMode === "cooked_weight" ? "per 100g cooked" : "per serving",
    calories,
    proteinGrams,
    carbsGrams,
    fatGrams,
    macroBar,
  };
}

export function computeDiaryPortionPreview(recipe, amount) {
  const qty = Number(amount);
  const denominator =
    recipe.splitMode === "cooked_weight"
      ? Number(recipe.cookedWeightGrams)
      : Number(recipe.servings);

  if (!Number.isFinite(qty) || qty <= 0 || !Number.isFinite(denominator) || denominator <= 0) {
    return {
      valid: false,
      portions: 0,
      portionUnit: recipe.splitMode === "cooked_weight" ? "g" : "serving",
      calories: 0,
      proteinGrams: 0,
      carbsGrams: 0,
      fatGrams: 0,
    };
  }

  const factor = qty / denominator;
  return {
    valid: true,
    portions: round2(qty),
    portionUnit: recipe.splitMode === "cooked_weight" ? "g" : "serving",
    calories: Math.round(recipe.totals.calories * factor),
    proteinGrams: round1(recipe.totals.proteinGrams * factor),
    carbsGrams: round1(recipe.totals.carbsGrams * factor),
    fatGrams: round1(recipe.totals.fatGrams * factor),
  };
}

export function validateRecipeDraft(draft) {
  const errors = {};
  const ingredientErrors = [];

  if (!draft.name || !draft.name.trim()) {
    errors.name = "Enter a recipe name";
  } else if (draft.name.trim().length > 80) {
    errors.name = "Use 80 characters or fewer";
  }

  if (draft.notes && draft.notes.trim().length > 500) {
    errors.notes = "Use 500 characters or fewer";
  }

  const splitMode = draft.splitMode === "cooked_weight" ? "cooked_weight" : "servings";
  if (splitMode === "servings") {
    const servings = Number(draft.servings);
    if (!Number.isFinite(servings) || servings <= 0 || servings > 1000) {
      errors.servings = "Enter at least 1 serving";
    }
  } else {
    const cookedWeight = Number(draft.cookedWeightGrams);
    if (!Number.isFinite(cookedWeight) || cookedWeight <= 0 || cookedWeight > 100000) {
      errors.cookedWeightGrams = "Enter cooked weight greater than 0 g";
    }
  }

  if (!Array.isArray(draft.ingredients) || draft.ingredients.length === 0) {
    errors.ingredients = "Add at least one ingredient";
  } else if (draft.ingredients.length > 50) {
    errors.ingredients = "Use 50 ingredients or fewer";
  } else {
    draft.ingredients.forEach((item, index) => {
      const rowErr = {};
      if (!item.name || !item.name.trim()) {
        rowErr.name = "Enter an ingredient name";
      } else if (item.name.trim().length > 80) {
        rowErr.name = "Use 80 characters or fewer";
      }

      const grams = Number(item.grams);
      if (!Number.isFinite(grams) || grams < 0.01 || grams > 50000) {
        rowErr.grams = "Enter grams (at least 0.01)";
      }

      const cal = Number(item.calories);
      if (item.calories === "" || item.calories === null || !Number.isFinite(cal) || cal < 0) {
        rowErr.calories = "Enter calories (0 or more)";
      }

      for (const field of ["proteinGrams", "carbsGrams", "fatGrams"]) {
        if (item[field] !== "" && item[field] !== undefined && item[field] !== null) {
          const val = Number(item[field]);
          if (!Number.isFinite(val) || val < 0) {
            rowErr[field] = "Must be 0 or more";
          }
        }
      }

      ingredientErrors[index] = rowErr;
      if (Object.keys(rowErr).length > 0) {
        errors.ingredients = "Check the highlighted ingredient fields";
      }
    });
  }

  return {
    errors,
    ingredientErrors,
    payload: {
      name: draft.name?.trim() ?? "",
      notes: draft.notes?.trim() ?? "",
      splitMode,
      servings: splitMode === "servings" ? Number(draft.servings) : null,
      cookedWeightGrams: splitMode === "cooked_weight" ? Number(draft.cookedWeightGrams) : null,
      ingredients: (draft.ingredients || []).map(computeIngredientNutrition),
    },
  };
}

export function validateLogPortionDraft(draft, splitMode = "servings") {
  const errors = {};
  if (!draft.date || !/^\d{4}-\d{2}-\d{2}$/.test(draft.date)) {
    errors.date = "Choose a valid diary date";
  }

  const amount = Number(draft.amount);
  if (!Number.isFinite(amount) || amount < 0.01 || amount > 10000) {
    errors.amount =
      splitMode === "cooked_weight"
        ? "Enter a cooked weight of at least 0.01 g"
        : "Enter at least 0.01 servings";
  }

  return {
    errors,
    payload: {
      date: draft.date,
      mealType: draft.mealType || "lunch",
      amount,
    },
  };
}