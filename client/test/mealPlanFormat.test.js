import assert from "node:assert/strict";
import { test } from "node:test";
import {
  canGoForward,
  canPlanOn,
  planDateError,
  addDays,
  amountLabel,
  checkedSummary,
  dayLabel,
  defaultShoppingSelection,
  formatGrams,
  forMealsText,
  isISODate,
  perUnitOf,
  portionError,
  rangeLabel,
  recipeUnit,
  scaleNutrition,
  stepPortion,
  targetStatusText,
  validateFoodDraft,
  validateShoppingDraft,
  validateTargetsDraft,
  whenLabel,
} from "../src/features/meal-plans/mealPlanFormat.js";

test("dates: adding days, labels and week ranges", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(dayLabel("2026-12-17", "2026-12-17"), "Today");
  assert.equal(dayLabel("2026-12-18", "2026-12-17"), "Tomorrow");
  assert.equal(dayLabel("2026-12-16", "2026-12-17"), "Yesterday");
  assert.equal(dayLabel("2026-12-19", "2026-12-17"), "Sat 19 Dec");
  assert.equal(whenLabel("2026-12-17", "2026-12-17"), "today");
  assert.equal(whenLabel("2026-12-19", "2026-12-17"), "on Sat 19 Dec");
  assert.equal(rangeLabel("2026-12-18", "2026-12-24"), "18 – 24 Dec 2026");
  assert.equal(rangeLabel("2026-11-28", "2026-12-04"), "28 Nov – 4 Dec 2026");
  assert.equal(rangeLabel("2026-12-28", "2027-01-03"), "28 Dec 2026 – 3 Jan 2027");
  assert.equal(rangeLabel("2026-12-18", "2026-12-18"), "18 Dec 2026");
  assert.ok(isISODate("2028-02-29"));
  assert.ok(!isISODate("2026-02-29"));
  assert.ok(!isISODate("18/12/2026"));
});

test("portions: labels, limits and the − / + steps", () => {
  assert.equal(amountLabel(1, "serving"), "1 serving");
  assert.equal(amountLabel(1.5, "serving"), "1.5 servings");
  assert.equal(amountLabel(250, "g"), "250 g");

  assert.equal(stepPortion(1, "serving", 1), 1.5);
  assert.equal(stepPortion(1.25, "serving", 1), 1.5, "snaps to the half-serving grid");
  assert.equal(stepPortion(1.25, "serving", -1), 1);
  assert.equal(stepPortion(0.5, "serving", -1), 0.25, "stops at the smallest portion");
  assert.equal(stepPortion(0.25, "serving", -1), null);
  assert.equal(stepPortion(50, "serving", 1), null);
  assert.equal(stepPortion(110, "g", 1), 125);
  assert.equal(stepPortion(10, "g", -1), 1);

  assert.equal(portionError("0", "serving"), "Enter from 0.25 to 50 servings");
  assert.equal(portionError("", "g"), "Enter a portion from 1 to 5,000 g");
  assert.equal(portionError("2", "serving"), null);
});

test("recipe units and scaling match the server's numbers", () => {
  const curry = { splitMode: "servings", servings: 4, totals: { calories: 1740, proteinGrams: 159, carbsGrams: 237, fatGrams: 9 } };
  const unit = recipeUnit(curry);
  assert.equal(unit.portionUnit, "serving");
  assert.deepEqual(scaleNutrition(unit.perUnit, 1.5), { calories: 653, proteinGrams: 59.6, carbsGrams: 88.9, fatGrams: 3.4 });

  const stew = { splitMode: "cooked_weight", cookedWeightGrams: 1000, totals: { calories: 1400, proteinGrams: 100, carbsGrams: 240, fatGrams: 4 } };
  assert.equal(recipeUnit(stew).portionUnit, "g");
  assert.equal(scaleNutrition(recipeUnit(stew).perUnit, 250).calories, 350);

  const meal = { amount: 2, nutrition: { calories: 870, proteinGrams: 79.5, carbsGrams: 118.5, fatGrams: 4.5 } };
  assert.equal(scaleNutrition(perUnitOf(meal), 3).calories, 1305);
});

test("targetStatusText says on target, under or over in words", () => {
  assert.equal(targetStatusText({ status: "on", difference: 40 }, "calories"), "On target");
  assert.equal(targetStatusText({ status: "under", difference: -1320 }, "calories"), "1,320 kcal under");
  assert.equal(targetStatusText({ status: "over", difference: 12.5 }, "proteinGrams"), "12.5 g over");
  assert.equal(targetStatusText(null, "calories"), "");
});

test("validateTargetsDraft needs calories; macros are optional", () => {
  assert.deepEqual(validateTargetsDraft({ calories: "2100", proteinGrams: "", carbsGrams: "250", fatGrams: " " }), {
    errors: {},
    payload: { calories: 2100, proteinGrams: null, carbsGrams: 250, fatGrams: null },
  });
  const bad = validateTargetsDraft({ calories: "", proteinGrams: "0" });
  assert.ok(bad.errors.calories);
  assert.ok(bad.errors.proteinGrams);
});

test("validateFoodDraft checks each field and that macros fit inside the food", () => {
  const ok = validateFoodDraft({ name: " Banana ", grams: "120", calories: "107", proteinGrams: "1.3", carbsGrams: "27.4", fatGrams: "" });
  assert.deepEqual(ok, { errors: {}, food: { name: "Banana", grams: 120, calories: 107, proteinGrams: 1.3, carbsGrams: 27.4, fatGrams: 0 } });

  const heavy = validateFoodDraft({ name: "Oil", grams: "10", calories: "90", fatGrams: "15" });
  assert.equal(heavy.errors.grams, "Protein, carbs and fat together can't weigh more than the food");

  const empty = validateFoodDraft({ name: "", grams: "", calories: "" });
  assert.deepEqual(Object.keys(empty.errors).sort(), ["calories", "grams", "name"]);
});

test("shopping: default selection skips logged meals; drafts are checked before saving", () => {
  const days = [
    { meals: { lunch: [{ id: "a", diaryEntryId: null }], dinner: [{ id: "b", diaryEntryId: "e1" }] } },
    { meals: { breakfast: [{ id: "c", diaryEntryId: null }] } },
  ];
  assert.deepEqual(defaultShoppingSelection(days), ["a", "c"]);

  const draft = {
    name: " Weekend shop ",
    items: [
      { id: "i1", name: "Rice", grams: "500", checked: true },
      { name: "Kitchen roll", grams: "", checked: false },
    ],
  };
  assert.deepEqual(validateShoppingDraft(draft), {
    errors: {},
    payload: {
      name: "Weekend shop",
      items: [
        { id: "i1", name: "Rice", grams: 500, checked: true },
        { name: "Kitchen roll", grams: null, checked: false },
      ],
    },
  });
  const bad = validateShoppingDraft({ name: "", items: [{ name: " ", grams: "-2", checked: false }] });
  assert.deepEqual(Object.keys(bad.errors).sort(), ["items[0].grams", "items[0].name", "name"]);

  assert.equal(checkedSummary(draft.items), "1 of 2 bought");
  assert.equal(forMealsText({ name: "Rice", forMeals: ["Chicken curry", "rice"] }), "For Chicken curry, rice");
  assert.equal(forMealsText({ name: "Banana", forMeals: ["banana"] }), "");
  assert.equal(forMealsText({ name: "Milk", forMeals: [] }), "");
  assert.equal(formatGrams(1250), "1.25 kg");
  assert.equal(formatGrams(300), "300 g");
  assert.equal(formatGrams(null), "");
});

test("planning window: today to 4 weeks ahead, Next stops at the last week", () => {
  const today = "2026-12-17";
  assert.equal(planDateError("2026-12-17", today), null);
  assert.equal(planDateError("2027-01-14", today), null);
  assert.equal(planDateError("2026-12-16", today), "Choose today or a later day");
  assert.equal(planDateError("2027-01-15", today), "You can plan up to 4 weeks ahead, until Thu 14 Jan");
  assert.equal(canPlanOn("2026-12-10", today), false);
  assert.equal(canGoForward("2026-12-17", today), true);
  assert.equal(canGoForward("2027-01-07", today), true); // next week starts on the last day
  assert.equal(canGoForward("2027-01-14", today), false);
});
