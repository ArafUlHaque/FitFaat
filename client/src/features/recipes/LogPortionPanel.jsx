import { useId, useState } from "react";
import { IconMinus, IconPlus, IconToolsKitchen2, IconX } from "@tabler/icons-react";
import AlertBanner from "@/components/AlertBanner.jsx";
import Button from "@/components/Button.jsx";
import ChoiceChip from "@/components/ChoiceChip.jsx";
import Input from "@/components/Input.jsx";
import Pill from "@/components/Pill.jsx";
import { MacroLines } from "./MacroSummary.jsx";
import {
  computeDiaryPortionPreview,
  MEAL_OPTIONS,
  todayLocalISO,
  validateLogPortionDraft,
} from "./recipeCalculations.js";
import { logRecipePortion } from "./recipeService.js";

export default function LogPortionPanel({ recipe, onClose, onLogged }) {
  const isCookedWeight = recipe.splitMode === "cooked_weight";
  const [date, setDate] = useState(() => todayLocalISO());
  const [mealType, setMealType] = useState("lunch");
  const [amount, setAmount] = useState(() => (isCookedWeight ? "100" : "1"));
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState(null);
  const [isLogging, setIsLogging] = useState(false);
  const dateId = useId();

  const preview = computeDiaryPortionPreview(recipe, amount);

  function stepAmount(delta) {
    const current = Number(amount) || 0;
    const step = isCookedWeight ? 25 : 0.5;
    const min = isCookedWeight ? 25 : 0.5;
    const next = Math.max(min, Math.round((current + delta * step) * 100) / 100);
    setAmount(String(next));
    if (errors.amount) setErrors((prev) => ({ ...prev, amount: undefined }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (isLogging) return;

    const validation = validateLogPortionDraft({ date, mealType, amount }, recipe.splitMode);
    setErrors(validation.errors);
    setSubmitError(null);
    if (Object.keys(validation.errors).length > 0) return;

    setIsLogging(true);
    try {
      const entry = await logRecipePortion(recipe.id, validation.payload);
      onLogged(entry, recipe);
    } catch (err) {
      if (err.details && typeof err.details === "object") {
        setErrors(err.details);
      }
      setSubmitError(err.message);
      setIsLogging(false);
    }
  }

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      className="chunky flex flex-col gap-5 rounded-[20px] border-ink bg-yellow-pale p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-h3 text-primary">Log “{recipe.name}” to food diary</h2>
          <Pill colour="yellow">
            {isCookedWeight
              ? `${recipe.cookedWeightGrams} g cooked total`
              : `${recipe.servings} servings total`}
          </Pill>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close log portion form"
          className="flex size-11 items-center justify-center rounded-xl text-body hover:bg-canvas"
        >
          <IconX size={20} stroke={2} aria-hidden="true" />
        </button>
      </div>

      {submitError && <AlertBanner>{submitError}</AlertBanner>}

      <div className="grid gap-4 md:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={dateId} className="text-label text-primary">
            Diary date
          </label>
          <input
            id={dateId}
            type="date"
            value={date}
            onChange={(e) => {
              setDate(e.target.value);
              if (errors.date) setErrors((prev) => ({ ...prev, date: undefined }));
            }}
            className="min-h-[54px] rounded-[14px] border-2 border-field-border bg-canvas px-4 py-3 text-body-m text-primary focus-visible:border-purple-ink"
          />
          {errors.date && <p className="text-caption text-error">{errors.date}</p>}
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-label text-primary">Meal</span>
          <div role="group" aria-label="Meal type" className="flex flex-wrap gap-2">
            {MEAL_OPTIONS.map((option) => (
              <ChoiceChip
                key={option.value}
                selected={mealType === option.value}
                onClick={() => setMealType(option.value)}
              >
                {option.label}
              </ChoiceChip>
            ))}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <Input
          label={isCookedWeight ? "Portion weight (g)" : "Servings to log"}
          type="number"
          step={isCookedWeight ? "1" : "0.25"}
          min="0.01"
          value={amount}
          error={errors.amount}
          onChange={(e) => {
            setAmount(e.target.value);
            if (errors.amount) setErrors((prev) => ({ ...prev, amount: undefined }));
          }}
          className="w-full max-w-xs"
        />
        <div className="flex gap-2 pb-0.5">
          <Button
            type="button"
            variant="secondary"
            size="s"
            icon={IconMinus}
            onClick={() => stepAmount(-1)}
            aria-label="Decrease portion"
          >
            {isCookedWeight ? "25 g" : "0.5"}
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="s"
            icon={IconPlus}
            onClick={() => stepAmount(1)}
            aria-label="Increase portion"
          >
            {isCookedWeight ? "25 g" : "0.5"}
          </Button>
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border-2 border-ink bg-canvas p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <span className="text-label text-yellow-ink">
            Nutrition snapshot ({preview.portions}{" "}
            {preview.portionUnit === "g" ? "g" : preview.portions === 1 ? "serving" : "servings"})
          </span>
          <span className="text-h2 text-primary">{preview.calories} kcal</span>
        </div>
        <MacroLines nutrition={preview} />
        <p className="text-caption text-body">
          Editing this recipe later won't change servings already in your food diary.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-3">
        <Button type="button" variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" icon={IconToolsKitchen2} disabled={isLogging}>
          {isLogging ? "Logging portion…" : "Log to food diary"}
        </Button>
      </div>
    </form>
  );
}