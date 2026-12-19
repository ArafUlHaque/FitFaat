import { useId, useState } from "react";
import { pathOf } from "@/app/navigation.js";
import AlertBanner from "@/components/AlertBanner.jsx";
import Button from "@/components/Button.jsx";
import ChoiceChip from "@/components/ChoiceChip.jsx";
import Input from "@/components/Input.jsx";
import Select from "@/components/Select.jsx";
import Skeleton from "@/components/Skeleton.jsx";
import { MealDialog, NutritionLine } from "./MealPlanParts.jsx";
import {
  amountLabel,
  isISODate,
  lastPlanDate,
  planDateError,
  MEAL_OPTIONS,
  perUnitOf,
  portionError,
  recipeUnit,
  scaleNutrition,
  todayLocalISO,
  validateFoodDraft,
} from "./mealPlanFormat.js";

const EMPTY_FOOD = { name: "", grams: "", calories: "", proteinGrams: "", carbsGrams: "", fatGrams: "" };
const FOOD_NUTRIENTS = [
  ["calories", "Calories (kcal)"],
  ["proteinGrams", "Protein (g)"],
  ["carbsGrams", "Carbs (g)"],
  ["fatGrams", "Fat (g)"],
];

const defaultAmount = (unit) => (unit === "g" ? "200" : "1");

function initialState(meal, slot) {
  if (!meal) {
    return { source: "recipe", recipeId: "", amount: "1", food: EMPTY_FOOD, date: slot.date, mealType: slot.mealType ?? "lunch" };
  }
  const base = { date: meal.date, mealType: meal.mealType, amount: String(meal.amount), food: EMPTY_FOOD, recipeId: "" };
  if (meal.sourceType === "recipe") {
    return { ...base, source: "recipe", recipeId: meal.recipeStatus === "deleted" ? "" : meal.recipeId };
  }
  const n = meal.nutrition;
  return {
    ...base,
    source: "food",
    food: {
      name: meal.name,
      grams: String(meal.amount),
      calories: String(n.calories),
      proteinGrams: String(n.proteinGrams),
      carbsGrams: String(n.carbsGrams),
      fatGrams: String(n.fatGrams),
    },
  };
}

/**
 * Add a meal to the plan, or edit one: move it, change the portion or replace it
 * with another recipe or food. Not in Figma (DESIGN.md → Where the code differs → Meal plans).
 *
 * `meal` is the planned meal being edited (null to add); `slot` is { date, mealType } for a new one.
 * `onSubmit(payload)` saves: the full meal when adding, only what changed when editing.
 */
export default function PlannedMealDialog({ open, onClose, meal, slot, recipes, onSubmit }) {
  // The parent gives this dialog a new key each time it opens, so state starts fresh.
  const [state, setState] = useState(() => initialState(meal, slot ?? {}));
  const [foodTouched, setFoodTouched] = useState(false);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState(null);
  const [saving, setSaving] = useState(false);
  const dateId = useId();
  const today = todayLocalISO();

  const recipeList = recipes.data ?? [];
  const recipe = recipeList.find((r) => r.id === state.recipeId) ?? null;
  const unit = recipe ? recipeUnit(recipe) : null;
  const isEdit = Boolean(meal);

  function update(changes, clear = []) {
    setState((s) => ({ ...s, ...changes }));
    if (clear.length) setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !clear.includes(k))));
  }

  function chooseRecipe(id) {
    const next = recipeList.find((r) => r.id === id);
    const nextUnit = next ? recipeUnit(next).portionUnit : null;
    // Keep the amount when the unit stays the same (e.g. swapping one servings recipe for another).
    const keep = unit && nextUnit === unit.portionUnit;
    update({ recipeId: id, amount: keep ? state.amount : defaultAmount(nextUnit) }, ["recipeId", "amount"]);
  }

  // Editing a food's grams scales its nutrients too, unless the user has typed their own.
  function changeFood(key, value) {
    const food = { ...state.food, [key]: value };
    if (key === "grams" && isEdit && meal.sourceType === "food" && !foodTouched) {
      const grams = Number(value);
      if (Number.isFinite(grams) && grams > 0) {
        const scaled = scaleNutrition(perUnitOf(meal), grams);
        for (const [k] of FOOD_NUTRIENTS) food[k] = String(scaled[k]);
      }
    } else if (key !== "grams") {
      setFoodTouched(true);
    }
    update({ food }, [`food.${key}`]);
  }

  function buildPayload() {
    const found = {};
    if (!isISODate(state.date)) found.date = "Choose a date";
    // A meal already on a past day can stay there; only a new date has to be in the window.
    else if (!isEdit || state.date !== meal.date) {
      const message = planDateError(state.date, today);
      if (message) found.date = message;
    }

    let source = null;
    if (state.source === "recipe") {
      if (!recipe) found.recipeId = "Choose one of your saved recipes";
      else {
        const message = portionError(state.amount, unit.portionUnit);
        if (message) found.amount = message;
        source = { recipeId: recipe.id, amount: Number(state.amount) };
      }
    } else {
      const { errors: foodErrors, food } = validateFoodDraft(state.food);
      Object.entries(foodErrors).forEach(([k, v]) => {
        found[`food.${k}`] = v;
      });
      source = { food };
    }
    if (Object.keys(found).length) return { found };

    if (!isEdit) return { payload: { date: state.date, mealType: state.mealType, ...source } };

    // Editing: send only what changed.
    const changes = {};
    if (state.date !== meal.date) changes.date = state.date;
    if (state.mealType !== meal.mealType) changes.mealType = state.mealType;

    if (state.source === "recipe") {
      const sameRecipe = meal.sourceType === "recipe" && meal.recipeId === recipe.id && !meal.recipeStatus;
      if (!sameRecipe) Object.assign(changes, source);
      else if (source.amount !== meal.amount) changes.amount = source.amount;
    } else if (meal.sourceType !== "food" || foodTouched) {
      changes.food = source.food;
    } else if (source.food.grams !== meal.amount) {
      changes.amount = source.food.grams; // same food, new portion: the server rescales it
    }
    return { payload: changes };
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (saving) return;
    const { found, payload } = buildPayload();
    setErrors(found ?? {});
    setSubmitError(null);
    if (found) return;
    if (isEdit && Object.keys(payload).length === 0) {
      onClose();
      return;
    }

    setSaving(true);
    try {
      await onSubmit(payload);
    } catch (err) {
      if (err.details && typeof err.details === "object") setErrors(err.details);
      setSubmitError(err.message);
      setSaving(false);
    }
  }

  const preview =
    state.source === "recipe"
      ? recipe && !portionError(state.amount, unit.portionUnit)
        ? scaleNutrition(unit.perUnit, Number(state.amount))
        : null
      : (() => {
          const { errors: e, food } = validateFoodDraft(state.food);
          return Object.keys(e).length ? null : food;
        })();

  return (
    <MealDialog
      open={open}
      onClose={onClose}
      title={isEdit ? `Edit ${meal.name}` : "Plan a meal"}
      subtitle={isEdit ? "Change the portion, move it, or replace it with something else." : "Planned meals aren't counted as eaten until you log them."}
    >
      <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-5">
        {submitError && <AlertBanner>{submitError}</AlertBanner>}

        {isEdit && meal.recipeStatus === "deleted" && (
          <p className="rounded-[14px] bg-yellow-pale px-4 py-3 text-body-s text-primary">
            The recipe “{meal.name}” was deleted. Choose another recipe or enter a food instead.
          </p>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label htmlFor={dateId} className="text-label text-primary">
              Date
            </label>
            <input
              id={dateId}
              type="date"
              value={state.date}
              min={today}
              max={lastPlanDate(today)}
              onChange={(e) => update({ date: e.target.value }, ["date"])}
              aria-invalid={errors.date ? true : undefined}
              className="min-h-[54px] rounded-[14px] border-2 border-field-border bg-canvas px-4 py-3 text-body-m text-primary focus-visible:border-purple-ink"
            />
            {errors.date && <p className="text-caption text-error">{errors.date}</p>}
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-label text-primary">Meal</span>
            <div role="group" aria-label="Meal" className="flex flex-wrap gap-2">
              {MEAL_OPTIONS.map((option) => (
                <ChoiceChip key={option.value} selected={state.mealType === option.value} onClick={() => update({ mealType: option.value })}>
                  {option.label}
                </ChoiceChip>
              ))}
            </div>
            {errors.mealType && <p className="text-caption text-error">{errors.mealType}</p>}
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-label text-primary">{isEdit ? "What's planned" : "What to plan"}</span>
          <div role="group" aria-label="What to plan" className="flex flex-wrap gap-2">
            <ChoiceChip selected={state.source === "recipe"} onClick={() => update({ source: "recipe" }, ["source"])}>
              Saved recipe
            </ChoiceChip>
            <ChoiceChip selected={state.source === "food"} onClick={() => update({ source: "food" }, ["source"])}>
              Other food
            </ChoiceChip>
          </div>
          {errors.source && <p className="text-caption text-error">{errors.source}</p>}
        </div>

        {state.source === "recipe" ? (
          recipes.isLoading ? (
            <Skeleton className="h-[86px] rounded-[14px]" />
          ) : recipes.error ? (
            <AlertBanner
              action={
                <Button size="s" variant="secondary" onClick={recipes.reload}>
                  Try again
                </Button>
              }
            >
              {recipes.error.message}
            </AlertBanner>
          ) : recipeList.length === 0 ? (
            <div className="flex flex-col items-start gap-3 rounded-[14px] bg-yellow-pale px-4 py-3">
              <p className="text-body-s text-primary">You haven't saved any recipes yet. Add one in Recipes, or plan another food.</p>
              <Button to={pathOf("recipes")} size="s" variant="secondary">
                Go to Recipes
              </Button>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <Select
                  label="Recipe"
                  value={state.recipeId}
                  onChange={(e) => chooseRecipe(e.target.value)}
                  aria-invalid={errors.recipeId ? true : undefined}
                  options={[
                    { value: "", label: "Choose a recipe" },
                    ...recipeList.map((r) => ({
                      value: r.id,
                      label: `${r.name} · ${r.perPortion.calories} kcal ${r.splitMode === "cooked_weight" ? "per 100 g" : "per serving"}`,
                    })),
                  ]}
                />
                {errors.recipeId && <p className="text-caption text-error">{errors.recipeId}</p>}
              </div>
              {recipe && (
                <Input
                  label={unit.portionUnit === "g" ? "Portion of the cooked dish (g)" : "Servings"}
                  helper={
                    unit.portionUnit === "g"
                      ? `The whole dish weighs ${recipe.cookedWeightGrams} g.`
                      : `The recipe makes ${amountLabel(recipe.servings, "serving")}.`
                  }
                  type="number"
                  inputMode="decimal"
                  step={unit.portionUnit === "g" ? "1" : "0.25"}
                  min={unit.portionUnit === "g" ? "1" : "0.25"}
                  value={state.amount}
                  error={errors.amount}
                  onChange={(e) => update({ amount: e.target.value }, ["amount"])}
                  className="max-w-xs"
                />
              )}
            </div>
          )
        ) : (
          <div className="flex flex-col gap-4">
            <div className="grid gap-4 sm:grid-cols-[1fr_160px]">
              <Input
                label="Food"
                placeholder="e.g. Banana"
                maxLength={100}
                value={state.food.name}
                error={errors["food.name"]}
                onChange={(e) => changeFood("name", e.target.value)}
              />
              <Input
                label="Amount (g)"
                type="number"
                inputMode="decimal"
                min="1"
                value={state.food.grams}
                error={errors["food.grams"]}
                onChange={(e) => changeFood("grams", e.target.value)}
              />
            </div>
            <fieldset className="flex flex-col gap-2">
              <legend className="pb-2 text-label text-primary">Nutrition for this amount</legend>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {FOOD_NUTRIENTS.map(([key, label]) => (
                  <Input
                    key={key}
                    label={label}
                    type="number"
                    inputMode="decimal"
                    min="0"
                    value={state.food[key]}
                    error={errors[`food.${key}`]}
                    onChange={(e) => changeFood(key, e.target.value)}
                  />
                ))}
              </div>
            </fieldset>
          </div>
        )}

        <div className="rounded-[14px] border-2 border-ink bg-canvas px-4 py-3" aria-live="polite">
          <p className="text-caption text-body">You'll plan</p>
          {preview ? <NutritionLine nutrition={preview} /> : <p className="text-body-s text-body">Fill in the meal to see its nutrition.</p>}
        </div>

        <div className="flex flex-wrap justify-end gap-3">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Saving…" : isEdit ? "Save changes" : "Add to plan"}
          </Button>
        </div>
      </form>
    </MealDialog>
  );
}
