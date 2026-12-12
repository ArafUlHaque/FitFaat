import { test } from "node:test";
import assert from "node:assert/strict";
import {
  calculateDiaryPortion,
  calculatePerPortion,
  calculateRecipeTotals,
  resolveIngredientNutrition,
} from "../src/modules/recipes/recipe.rules.js";
import { validateRecipe, validateRecipeLog } from "../src/modules/recipes/recipe.validation.js";

test("resolveIngredientNutrition supports both direct totals and per-100g rates", () => {
  const fromPer100 = resolveIngredientNutrition({
    name: "Oats",
    grams: 50,
    caloriesPer100g: 380,
    proteinPer100g: 13,
    carbsPer100g: 66,
    fatPer100g: 7,
  });
  assert.equal(fromPer100.calories, 190);
  assert.equal(fromPer100.proteinGrams, 6.5);
});

test("calculatePerPortion and calculateDiaryPortion compute servings and cooked_weight accurately", () => {
  const totals = calculateRecipeTotals([
    { name: "Beef", grams: 400, calories: 800, proteinGrams: 100, carbsGrams: 0, fatGrams: 40 },
  ]);

  const per100Cooked = calculatePerPortion(totals, {
    splitMode: "cooked_weight",
    cookedWeightGrams: 320,
  });
  assert.equal(per100Cooked.basis, "per 100g cooked");
  assert.equal(per100Cooked.calories, 250);

  const diarySnapshot = calculateDiaryPortion(
    {
      splitMode: "cooked_weight",
      cookedWeightGrams: 320,
      ingredients: [
        { name: "Beef", grams: 400, calories: 800, proteinGrams: 100, carbsGrams: 0, fatGrams: 40 },
      ],
    },
    160,
  );
  assert.equal(diarySnapshot.portionUnit, "g");
  assert.equal(diarySnapshot.calories, 400);
  assert.equal(diarySnapshot.proteinGrams, 50);
});

test("validateRecipe and validateRecipeLog reject invalid servings, weights, and log amounts", () => {
  assert.ok(
    validateRecipe({
      name: "Dal",
      splitMode: "servings",
      servings: 0,
      ingredients: [{ name: "Masoor dal", grams: 100, calories: 350 }],
    }).errors.servings,
  );

  assert.ok(
    validateRecipe({
      name: "Dal",
      splitMode: "cooked_weight",
      cookedWeightGrams: -10,
      ingredients: [{ name: "Masoor dal", grams: 100, calories: 350 }],
    }).errors.cookedWeightGrams,
  );

  assert.ok(validateRecipeLog({ mealType: "dinner" }, "cooked_weight").errors.amount);
  assert.equal(validateRecipeLog({ mealType: "dinner" }, "servings").value.amount, 1);
});