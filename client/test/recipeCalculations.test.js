import assert from "node:assert/strict";
import { test } from "node:test";
import {
  computeDiaryPortionPreview,
  computeIngredientNutrition,
  computePerPortion,
  computeRecipeTotals,
  validateLogPortionDraft,
  validateRecipeDraft,
} from "../src/features/recipes/recipeCalculations.js";

test("computeIngredientNutrition scales per-100g ingredients and preserves total-mode ingredients", () => {
  assert.deepEqual(
    computeIngredientNutrition({
      name: "Chicken breast",
      grams: "250",
      entryMode: "per_100g",
      calories: "120",
      proteinGrams: "22.5",
      carbsGrams: "0",
      fatGrams: "2.6",
    }),
    {
      name: "Chicken breast",
      grams: 250,
      calories: 300,
      proteinGrams: 56.3,
      carbsGrams: 0,
      fatGrams: 6.5,
    },
  );

  assert.deepEqual(
    computeIngredientNutrition({
      name: "Ghee",
      grams: "14",
      entryMode: "total",
      calories: "122",
      proteinGrams: "0",
      carbsGrams: "0",
      fatGrams: "13.8",
    }),
    {
      name: "Ghee",
      grams: 14,
      calories: 122,
      proteinGrams: 0,
      carbsGrams: 0,
      fatGrams: 13.8,
    },
  );
});

test("computeRecipeTotals and computePerPortion handle valid and zero servings", () => {
  const totals = computeRecipeTotals([
    { name: "Basmati rice, raw", grams: "300", entryMode: "total", calories: "1065", proteinGrams: "21", carbsGrams: "234", fatGrams: "2" },
    { name: "Chicken thigh, skinless", grams: "600", entryMode: "total", calories: "924", proteinGrams: "102", carbsGrams: "0", fatGrams: "44" },
    { name: "Plain yoghurt", grams: "100", entryMode: "total", calories: "62", proteinGrams: "3.5", carbsGrams: "4.7", fatGrams: "3.3" },
    { name: "Onion", grams: "150", entryMode: "total", calories: "60", proteinGrams: "1.6", carbsGrams: "14", fatGrams: "0.2" },
    { name: "Ghee", grams: "14", entryMode: "total", calories: "122", proteinGrams: "0", carbsGrams: "0", fatGrams: "13.8" },
  ]);

  assert.equal(totals.calories, 2233);
  const perServing = computePerPortion(totals, { splitMode: "servings", servings: "4" });
  assert.equal(perServing.valid, true);
  assert.equal(perServing.calories, 558);

  const invalidServings = computePerPortion(totals, { splitMode: "servings", servings: "0" });
  assert.equal(invalidServings.valid, false);
});

test("computeDiaryPortionPreview scales recipe nutrition for logged servings or grams", () => {
  const recipe = {
    splitMode: "cooked_weight",
    cookedWeightGrams: 500,
    totals: { calories: 1000, proteinGrams: 80, carbsGrams: 100, fatGrams: 20 },
  };

  assert.deepEqual(computeDiaryPortionPreview(recipe, "150"), {
    valid: true,
    portions: 150,
    portionUnit: "g",
    calories: 300,
    proteinGrams: 24,
    carbsGrams: 30,
    fatGrams: 6,
  });
});

test("validateRecipeDraft and validateLogPortionDraft reject zero or missing values", () => {
  const invalidServings = validateRecipeDraft({
    name: "Chicken biryani",
    splitMode: "servings",
    servings: "0",
    ingredients: [{ name: "Basmati rice", grams: "300", entryMode: "total", calories: "1065" }],
  });
  assert.equal(invalidServings.errors.servings, "Enter at least 1 serving");

  const invalidLog = validateLogPortionDraft(
    { date: "2026-12-11", mealType: "lunch", amount: "0" },
    "cooked_weight",
  );
  assert.ok(invalidLog.errors.amount);
});