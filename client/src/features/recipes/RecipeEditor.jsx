import { useId, useState } from "react";
import {
  IconArrowLeft,
  IconInfoCircle,
  IconMinus,
  IconPlus,
  IconX,
} from "@tabler/icons-react";
import AlertBanner from "@/components/AlertBanner.jsx";
import Button from "@/components/Button.jsx";
import Input from "@/components/Input.jsx";
import { cn } from "@/utils/cn.js";
import { MacroBar, MacroLines } from "./MacroSummary.jsx";
import {
  computeIngredientNutrition,
  computePerPortion,
  computeRecipeTotals,
  validateRecipeDraft,
} from "./recipeCalculations.js";

function blankRow() {
  return {
    id: crypto.randomUUID(),
    name: "",
    grams: "100",
    entryMode: "total",
    calories: "",
    proteinGrams: "0",
    carbsGrams: "0",
    fatGrams: "0",
  };
}

function toDraft(recipe) {
  if (!recipe) {
    return {
      name: "",
      notes: "",
      splitMode: "servings",
      servings: "4",
      cookedWeightGrams: "400",
      ingredients: [blankRow()],
    };
  }
  return {
    name: recipe.name ?? "",
    notes: recipe.notes ?? "",
    splitMode: recipe.splitMode ?? "servings",
    servings: recipe.servings != null ? String(recipe.servings) : "4",
    cookedWeightGrams: recipe.cookedWeightGrams != null ? String(recipe.cookedWeightGrams) : "400",
    ingredients: (recipe.ingredients ?? []).map((item) => ({
      id: crypto.randomUUID(),
      name: item.name,
      grams: String(item.grams),
      entryMode: "total",
      calories: String(item.calories),
      proteinGrams: String(item.proteinGrams),
      carbsGrams: String(item.carbsGrams),
      fatGrams: String(item.fatGrams),
    })),
  };
}

export default function RecipeEditor({
  initialRecipe,
  onSave,
  onDelete,
  onCancel,
  onLogPortion,
}) {
  const [draft, setDraft] = useState(() => toDraft(initialRecipe));
  const [errors, setErrors] = useState({});
  const [ingredientErrors, setIngredientErrors] = useState([]);
  const [submitError, setSubmitError] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [expandedRowId, setExpandedRowId] = useState(null);
  const splitGroupId = useId();

  const totals = computeRecipeTotals(draft.ingredients);
  const perPortion = computePerPortion(totals, {
    splitMode: draft.splitMode,
    servings: draft.servings,
    cookedWeightGrams: draft.cookedWeightGrams,
  });

  const hasSplitError = Boolean(errors.servings || errors.cookedWeightGrams);
  const splitErrorMessage = errors.servings || errors.cookedWeightGrams;
  const isCookedWeight = draft.splitMode === "cooked_weight";
  const servingsNum = Number(draft.servings) || 0;

  function setField(name, value) {
    setDraft((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: undefined }));
    }
  }

  function stepServings(delta) {
    const current = Math.max(0, Math.round(Number(draft.servings) || 0));
    const next = Math.max(0, current + delta);
    setField("servings", String(next));
    if (next <= 0) {
      setErrors((prev) => ({ ...prev, servings: "Enter at least 1 serving" }));
    } else {
      setErrors((prev) => ({ ...prev, servings: undefined }));
    }
  }

  function updateIngredient(index, field, value) {
    setDraft((prev) => ({
      ...prev,
      ingredients: prev.ingredients.map((item, idx) =>
        idx === index ? { ...item, [field]: value } : item,
      ),
    }));
    setIngredientErrors((prev) => {
      const copy = [...prev];
      if (copy[index]?.[field]) {
        copy[index] = { ...copy[index], [field]: undefined };
      }
      return copy;
    });
    if (errors.ingredients) {
      setErrors((prev) => ({ ...prev, ingredients: undefined }));
    }
  }

  function addIngredient() {
    const row = blankRow();
    setDraft((prev) => ({
      ...prev,
      ingredients: [...prev.ingredients, row],
    }));
    setExpandedRowId(row.id);
  }

  function removeIngredient(index) {
    setDraft((prev) => ({
      ...prev,
      ingredients: prev.ingredients.filter((_, idx) => idx !== index),
    }));
    setIngredientErrors((prev) => prev.filter((_, idx) => idx !== index));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (isSaving) return;

    const validation = validateRecipeDraft(draft);
    setErrors(validation.errors);
    setIngredientErrors(validation.ingredientErrors);
    setSubmitError(null);

    if (Object.keys(validation.errors).length > 0) return;

    setIsSaving(true);
    try {
      await onSave(validation.payload);
    } catch (err) {
      if (err.details && typeof err.details === "object") {
        setErrors(err.details);
      }
      setSubmitError(err.message);
      setIsSaving(false);
    }
  }

  async function handleDelete() {
    if (!initialRecipe || !onDelete || isDeleting) return;
    setIsDeleting(true);
    try {
      await onDelete(initialRecipe);
    } catch (err) {
      setSubmitError(err.message);
      setIsDeleting(false);
    }
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-6">
      {/* Top bar matching Figma: ← All recipes, Title + summary, Delete & Save recipe */}
      <div className="flex flex-col gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex min-h-11 items-center gap-1.5 self-start rounded-lg text-label text-purple-ink hover:underline"
        >
          <IconArrowLeft size={18} stroke={2.5} aria-hidden="true" />
          All recipes
        </button>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="text-h1 text-primary">
              {draft.name.trim() || (initialRecipe ? "Edit recipe" : "New recipe")}
            </h1>
            <p className="text-body-s text-body">
              {totals.ingredientCount}{" "}
              {totals.ingredientCount === 1 ? "ingredient" : "ingredients"} · Total:{" "}
              {totals.calories.toLocaleString()} kcal
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {initialRecipe && onDelete && (
              <Button
                type="button"
                variant="secondary"
                size="s"
                disabled={isDeleting}
                onClick={handleDelete}
              >
                {isDeleting ? "Deleting…" : "Delete"}
              </Button>
            )}
            <Button type="submit" size="s" disabled={isSaving}>
              {isSaving ? "Saving…" : "Save recipe"}
            </Button>
          </div>
        </div>
      </div>

      {submitError && <AlertBanner>{submitError}</AlertBanner>}

      {/* Two-Column Editor Layout */}
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_340px]">
        {/* Left Column: Recipe Name + Ingredients Table Card */}
        <div className="flex flex-col gap-5">
          <Input
            label="Recipe name"
            placeholder="e.g. Chicken biryani"
            value={draft.name}
            error={errors.name}
            onChange={(e) => setField("name", e.target.value)}
          />

          {errors.ingredients && <AlertBanner>{errors.ingredients}</AlertBanner>}

          <div className="chunky overflow-hidden rounded-[20px] border-ink bg-canvas">
            <div className="grid grid-cols-[1fr_110px_110px_44px] items-center gap-2 border-b-2 border-ink bg-yellow-pale px-5 py-3 text-label text-yellow-ink max-sm:grid-cols-[1fr_88px_88px_40px] max-sm:px-3">
              <span>Ingredient</span>
              <span className="text-right">Amount</span>
              <span className="text-right">Energy</span>
              <span className="sr-only">Remove</span>
            </div>

            <ul className="divide-y-2 divide-track">
              {draft.ingredients.map((item, index) => {
                const rowNutrition = computeIngredientNutrition(item);
                const rowErr = ingredientErrors[index] || {};
                const isExpanded =
                  expandedRowId === item.id ||
                  Boolean(rowErr.name || rowErr.grams || rowErr.calories);

                return (
                  <li key={item.id} className="flex flex-col">
                    <div className="grid grid-cols-[1fr_110px_110px_44px] items-center gap-2 px-5 py-3 max-sm:grid-cols-[1fr_88px_88px_40px] max-sm:px-3">
                      <div className="flex min-w-0 flex-col">
                        <input
                          type="text"
                          aria-label={`Ingredient ${index + 1} name`}
                          placeholder="e.g. Basmati rice, raw"
                          value={item.name}
                          onChange={(e) => updateIngredient(index, "name", e.target.value)}
                          className={cn(
                            "min-h-11 w-full rounded-xl border-2 bg-transparent px-2.5 text-label text-primary placeholder:text-muted focus-visible:border-purple-ink",
                            rowErr.name
                              ? "border-error"
                              : "border-transparent hover:border-field-border",
                          )}
                        />
                        <button
                          type="button"
                          onClick={() => setExpandedRowId(isExpanded ? null : item.id)}
                          className="self-start px-2.5 text-left text-caption text-purple-ink hover:underline"
                        >
                          {isExpanded
                            ? "Hide macros"
                            : `P ${rowNutrition.proteinGrams}g · C ${rowNutrition.carbsGrams}g · F ${rowNutrition.fatGrams}g`}
                        </button>
                      </div>

                      <div className="flex items-center justify-end gap-1">
                        <input
                          type="number"
                          step="0.1"
                          min="0.01"
                          aria-label={`Ingredient ${index + 1} weight in grams`}
                          value={item.grams}
                          onChange={(e) => updateIngredient(index, "grams", e.target.value)}
                          className={cn(
                            "min-h-11 w-20 rounded-xl border-2 bg-canvas px-2 text-right text-body-s text-primary focus-visible:border-purple-ink max-sm:w-16",
                            rowErr.grams ? "border-error" : "border-field-border",
                          )}
                        />
                        <span className="text-caption text-body">g</span>
                      </div>

                      <div className="flex items-center justify-end gap-1">
                        <input
                          type="number"
                          min="0"
                          aria-label={`Ingredient ${index + 1} calories`}
                          placeholder="0"
                          value={item.calories}
                          onChange={(e) => updateIngredient(index, "calories", e.target.value)}
                          className={cn(
                            "min-h-11 w-20 rounded-xl border-2 bg-canvas px-2 text-right text-body-s text-primary focus-visible:border-purple-ink max-sm:w-16",
                            rowErr.calories ? "border-error" : "border-field-border",
                          )}
                        />
                        <span className="text-caption text-body">kcal</span>
                      </div>

                      <button
                        type="button"
                        disabled={draft.ingredients.length <= 1}
                        onClick={() => removeIngredient(index)}
                        aria-label={`Remove ${item.name || `ingredient ${index + 1}`}`}
                        className="flex size-11 items-center justify-center rounded-xl text-body hover:bg-track hover:text-error disabled:opacity-30"
                      >
                        <IconX size={18} stroke={2} aria-hidden="true" />
                      </button>
                    </div>

                    {isExpanded && (
                      <div className="grid gap-3 border-t border-track bg-cream px-5 py-3.5 sm:grid-cols-4">
                        <div className="flex flex-col gap-1">
                          <label className="text-caption text-body">Entry basis</label>
                          <select
                            value={item.entryMode}
                            onChange={(e) => updateIngredient(index, "entryMode", e.target.value)}
                            className="min-h-11 rounded-xl border-2 border-field-border bg-canvas px-2.5 text-caption text-primary focus-visible:border-purple-ink"
                          >
                            <option value="total">For entered weight</option>
                            <option value="per_100g">Per 100 g</option>
                          </select>
                        </div>

                        <Input
                          label={
                            item.entryMode === "per_100g" ? "Protein / 100g (g)" : "Protein (g)"
                          }
                          type="number"
                          step="0.1"
                          min="0"
                          value={item.proteinGrams}
                          error={rowErr.proteinGrams}
                          onChange={(e) => updateIngredient(index, "proteinGrams", e.target.value)}
                        />
                        <Input
                          label={item.entryMode === "per_100g" ? "Carbs / 100g (g)" : "Carbs (g)"}
                          type="number"
                          step="0.1"
                          min="0"
                          value={item.carbsGrams}
                          error={rowErr.carbsGrams}
                          onChange={(e) => updateIngredient(index, "carbsGrams", e.target.value)}
                        />
                        <Input
                          label={item.entryMode === "per_100g" ? "Fat / 100g (g)" : "Fat (g)"}
                          type="number"
                          step="0.1"
                          min="0"
                          value={item.fatGrams}
                          error={rowErr.fatGrams}
                          onChange={(e) => updateIngredient(index, "fatGrams", e.target.value)}
                        />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-ink bg-canvas px-5 py-3.5">
              <button
                type="button"
                onClick={addIngredient}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-label text-purple-ink hover:bg-purple-pale"
              >
                <IconPlus size={18} stroke={2.5} aria-hidden="true" />
                Add ingredient
              </button>

              <p className="text-label text-primary">
                Whole recipe: {totals.calories.toLocaleString()} kcal
              </p>
            </div>
          </div>
        </div>

        {/* Right Column: Split Into Card + Per Serving Estimate Card */}
        <aside className="flex flex-col gap-4">
          <div
            className={cn(
              "chunky flex flex-col gap-3.5 rounded-[20px] bg-canvas p-5",
              hasSplitError ? "border-error" : "border-ink",
            )}
          >
            <span id={splitGroupId} className="text-label text-primary">
              Split into
            </span>

            <div
              role="group"
              aria-labelledby={splitGroupId}
              className="grid grid-cols-2 rounded-full border-2 border-ink bg-canvas p-1"
            >
              <button
                type="button"
                aria-pressed={!isCookedWeight}
                onClick={() => setField("splitMode", "servings")}
                className={cn(
                  "min-h-11 rounded-full px-3 text-caption transition-colors",
                  !isCookedWeight
                    ? "border-2 border-ink bg-purple-pale text-purple-ink"
                    : "text-body hover:text-primary",
                )}
              >
                Servings
              </button>
              <button
                type="button"
                aria-pressed={isCookedWeight}
                onClick={() => setField("splitMode", "cooked_weight")}
                className={cn(
                  "min-h-11 rounded-full px-3 text-caption transition-colors",
                  isCookedWeight
                    ? "border-2 border-ink bg-purple-pale text-purple-ink"
                    : "text-body hover:text-primary",
                )}
              >
                Cooked weight
              </button>
            </div>

            {!isCookedWeight ? (
              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => stepServings(-1)}
                  aria-label="Decrease servings"
                  className="pressable chunky-sm flex size-11 shrink-0 items-center justify-center rounded-xl border-ink bg-canvas text-primary"
                >
                  <IconMinus size={18} stroke={2} aria-hidden="true" />
                </button>

                <div className="flex items-baseline gap-1.5">
                  <input
                    type="number"
                    min="0"
                    step="1"
                    aria-label="Number of servings"
                    value={draft.servings}
                    onChange={(e) => {
                      const val = e.target.value;
                      setField("servings", val);
                      if (Number(val) <= 0) {
                        setErrors((prev) => ({
                          ...prev,
                          servings: "Enter at least 1 serving",
                        }));
                      } else {
                        setErrors((prev) => ({ ...prev, servings: undefined }));
                      }
                    }}
                    className="w-16 bg-transparent text-center text-h2 text-primary focus-visible:outline-none"
                  />
                  <span className="text-body-s text-body">
                    {servingsNum === 1 ? "serving" : "servings"}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => stepServings(1)}
                  aria-label="Increase servings"
                  className="pressable chunky-sm flex size-11 shrink-0 items-center justify-center rounded-xl border-ink bg-canvas text-primary"
                >
                  <IconPlus size={18} stroke={2} aria-hidden="true" />
                </button>
              </div>
            ) : (
              <Input
                label="Cooked weight (g)"
                type="number"
                step="1"
                min="1"
                value={draft.cookedWeightGrams}
                onChange={(e) => setField("cookedWeightGrams", e.target.value)}
              />
            )}

            {hasSplitError && (
              <p role="alert" className="text-caption text-error">
                {splitErrorMessage}
              </p>
            )}
          </div>

          <div className="chunky flex flex-col gap-4 rounded-[20px] border-ink bg-yellow-pale p-5">
            <div className="flex flex-col gap-1">
              <span className="text-caption text-yellow-ink">
                {isCookedWeight ? "Per 100 g cooked (estimate)" : "Per serving (estimate)"}
              </span>
              <p className="flex items-baseline gap-1.5">
                <span className="text-display-m text-primary">
                  {perPortion.valid ? perPortion.calories.toLocaleString() : "—"}
                </span>
                <span className="text-body-s text-body">kcal</span>
              </p>
            </div>

            <MacroBar macroBar={perPortion.macroBar} valid={perPortion.valid} />
            <MacroLines nutrition={perPortion} valid={perPortion.valid} />

            {initialRecipe && onLogPortion && (
              <Button
                type="button"
                variant="secondary"
                size="s"
                disabled={!perPortion.valid}
                onClick={() => onLogPortion(initialRecipe)}
                className="w-full"
              >
                {isCookedWeight ? "Log a portion" : "Log a serving"}
              </Button>
            )}
          </div>

          <p className="flex items-start gap-2 px-1 text-caption text-body">
            <IconInfoCircle
              size={16}
              stroke={2}
              className="mt-0.5 shrink-0 text-body"
              aria-hidden="true"
            />
            Editing this recipe won't change servings already in your food diary.
          </p>
        </aside>
      </div>
    </form>
  );
}