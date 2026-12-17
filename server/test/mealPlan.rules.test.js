import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addDays,
  buildPlanDays,
  buildShoppingItems,
  compareWithTargets,
  dateRange,
  foodPerUnit,
  planDateError,
  recipePerUnit,
  resolvePlannedMeal,
  roundShoppingGrams,
  sumNutrition,
} from "../src/modules/meal-plans/mealPlan.rules.js";

const curry = {
  id: "r1",
  name: "Chicken curry",
  splitMode: "servings",
  servings: 4,
  cookedWeightGrams: null,
  ingredients: [
    { name: "Chicken breast", grams: 600, calories: 660, proteinGrams: 138, carbsGrams: 0, fatGrams: 7.2 },
    { name: "Rice", grams: 300, calories: 1080, proteinGrams: 21, carbsGrams: 237, fatGrams: 1.8 },
  ],
};

const stew = {
  id: "r2",
  name: "Lentil stew",
  splitMode: "cooked_weight",
  servings: null,
  cookedWeightGrams: 1000,
  ingredients: [{ name: "Lentils", grams: 400, calories: 1400, proteinGrams: 100, carbsGrams: 240, fatGrams: 4 }],
};

function plannedFromRecipe(recipe, amount, extra = {}) {
  return { id: "m1", date: "2026-12-18", mealType: "dinner", sourceType: "recipe", recipeId: recipe.id, name: recipe.name, amount, ...recipePerUnit(recipe), ...extra };
}

test("addDays and dateRange cross month and year ends", () => {
  assert.equal(addDays("2026-12-30", 3), "2027-01-02");
  assert.equal(addDays("2026-03-01", -1), "2026-02-28");
  assert.deepEqual(dateRange("2026-12-30", 3), ["2026-12-30", "2026-12-31", "2027-01-01"]);
});

test("a servings recipe is planned per serving; changing the portion scales the nutrition", () => {
  const meal = plannedFromRecipe(curry, 1);
  assert.equal(meal.portionUnit, "serving");
  assert.deepEqual(resolvePlannedMeal(meal, curry).nutrition, { calories: 435, proteinGrams: 39.8, carbsGrams: 59.3, fatGrams: 2.3 });

  const resized = resolvePlannedMeal({ ...meal, amount: 2 }, curry);
  assert.equal(resized.nutrition.calories, 870);
  assert.deepEqual(resized.ingredients, [
    { name: "Chicken breast", grams: 300 },
    { name: "Rice", grams: 150 },
  ]);
});

test("a cooked-weight recipe is planned per gram of the cooked dish", () => {
  const meal = plannedFromRecipe(stew, 250);
  assert.equal(meal.portionUnit, "g");
  const resolved = resolvePlannedMeal(meal, stew);
  assert.equal(resolved.nutrition.calories, 350);
  assert.equal(resolved.nutrition.proteinGrams, 25);
  assert.deepEqual(resolved.ingredients, [{ name: "Lentils", grams: 100 }]);
});

test("a custom food scales from the amount it was entered for", () => {
  const banana = { name: "Banana", grams: 120, calories: 107, proteinGrams: 1.3, carbsGrams: 27.4, fatGrams: 0.4 };
  const meal = { id: "m2", date: "2026-12-18", mealType: "snack", sourceType: "food", name: "Banana", amount: 240, ...foodPerUnit(banana) };
  const resolved = resolvePlannedMeal(meal, null);
  assert.deepEqual(resolved.nutrition, { calories: 214, proteinGrams: 2.6, carbsGrams: 54.8, fatGrams: 0.8 });
  assert.deepEqual(resolved.ingredients, [{ name: "Banana", grams: 240 }]);
  assert.equal(resolved.recipeStatus, null);
});

test("recipe meals follow the live recipe, and fall back to the snapshot when it is deleted or changes unit", () => {
  const meal = plannedFromRecipe(curry, 1);
  const edited = { ...curry, servings: 2, name: "Big curry" };
  const live = resolvePlannedMeal(meal, edited);
  assert.equal(live.nutrition.calories, 870);
  assert.equal(live.name, "Big curry");

  const deleted = resolvePlannedMeal(meal, null);
  assert.equal(deleted.recipeStatus, "deleted");
  assert.equal(deleted.nutrition.calories, 435);
  assert.equal(deleted.name, "Chicken curry");

  const nowGrams = { ...curry, splitMode: "cooked_weight", cookedWeightGrams: 900 };
  const changed = resolvePlannedMeal(meal, nowGrams);
  assert.equal(changed.recipeStatus, "unit_changed");
  assert.equal(changed.nutrition.calories, 435);
});

test("compareWithTargets marks under, on (within 10%) and over, and skips unset macros", () => {
  const totals = { calories: 2100, proteinGrams: 80, carbsGrams: 300, fatGrams: 70 };
  const result = compareWithTargets(totals, { calories: 2000, proteinGrams: 120, carbsGrams: 250, fatGrams: null });

  assert.deepEqual(result.calories, { planned: 2100, target: 2000, difference: 100, percent: 105, status: "on" });
  assert.equal(result.proteinGrams.status, "under");
  assert.equal(result.proteinGrams.difference, -40);
  assert.equal(result.carbsGrams.status, "over");
  assert.equal(result.fatGrams, undefined);
  assert.equal(compareWithTargets(totals, null), null);
});

test("buildPlanDays groups by day and meal, totals each day and compares only planned days", () => {
  const a = resolvePlannedMeal(plannedFromRecipe(curry, 1, { id: "a", mealType: "lunch" }), curry);
  const b = resolvePlannedMeal(plannedFromRecipe(curry, 2, { id: "b", mealType: "dinner" }), curry);
  const days = buildPlanDays(["2026-12-18", "2026-12-19"], [a, b], { calories: 2000 }, ["breakfast", "lunch", "dinner", "snack"]);

  assert.equal(days[0].mealCount, 2);
  assert.equal(days[0].meals.lunch[0].id, "a");
  assert.equal(days[0].totals.calories, 1305);
  assert.equal(days[0].vsTargets.calories.status, "under");
  assert.equal(days[1].mealCount, 0);
  assert.equal(days[1].vsTargets, null);
});

test("sumNutrition rounds once at the end", () => {
  assert.deepEqual(
    sumNutrition([
      { calories: 100.4, proteinGrams: 0.05, carbsGrams: 1, fatGrams: 1 },
      { calories: 100.4, proteinGrams: 0.05, carbsGrams: 1, fatGrams: 1 },
    ]),
    { calories: 201, proteinGrams: 0.1, carbsGrams: 2, fatGrams: 2 },
  );
});

test("buildShoppingItems adds the same ingredient across meals by name, ignoring case and spaces", () => {
  const curryMeal = resolvePlannedMeal(plannedFromRecipe(curry, 3), curry);
  const riceFood = {
    id: "m3", date: "2026-12-19", mealType: "lunch", sourceType: "food", name: "rice ", amount: 75,
    ...foodPerUnit({ name: "rice ", grams: 100, calories: 360, proteinGrams: 7, carbsGrams: 79, fatGrams: 0.6 }),
  };
  const items = buildShoppingItems([curryMeal, resolvePlannedMeal(riceFood, null)]);

  assert.deepEqual(items.map((i) => [i.name, i.grams]), [
    ["Chicken breast", 450],
    ["Rice", 300],
  ]);
  assert.deepEqual(items[1].forMeals, ["Chicken curry", "rice "]);
  assert.ok(items.every((i) => i.checked === false && i.source === "plan"));
});

test("roundShoppingGrams keeps small amounts and rounds bigger ones up", () => {
  assert.equal(roundShoppingGrams(0.04), 0.1);
  assert.equal(roundShoppingGrams(2.25), 2.3);
  assert.equal(roundShoppingGrams(112.2), 113);
  assert.equal(roundShoppingGrams(150), 150);
});

test("planDateError allows today to 28 days ahead", () => {
  assert.equal(planDateError("2026-12-17", "2026-12-17"), null);
  assert.equal(planDateError("2027-01-14", "2026-12-17"), null);
  assert.match(planDateError("2026-12-16", "2026-12-17"), /from today/);
  assert.match(planDateError("2027-01-15", "2026-12-17"), /4 weeks ahead \(until 2027-01-14\)/);
});
