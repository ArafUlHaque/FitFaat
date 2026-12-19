import { useState } from "react";
import AlertBanner from "@/components/AlertBanner.jsx";
import Button from "@/components/Button.jsx";
import Input from "@/components/Input.jsx";
import { MealDialog } from "./MealPlanParts.jsx";
import { validateTargetsDraft } from "./mealPlanFormat.js";
import { clearTargets, saveTargets } from "./mealPlanService.js";

const FIELDS = [
  ["calories", "Calories (kcal)", "Required"],
  ["proteinGrams", "Protein (g)", "Optional"],
  ["carbsGrams", "Carbs (g)", "Optional"],
  ["fatGrams", "Fat (g)", "Optional"],
];

const toDraft = (targets) =>
  Object.fromEntries(FIELDS.map(([key]) => [key, targets?.[key] === null || targets?.[key] === undefined ? "" : String(targets[key])]));

/**
 * The daily targets each planned day is compared with. Calories are required; a macro left
 * empty is simply not compared. `onSaved(targets | null)` runs after a save or a clear.
 */
export default function TargetsDialog({ open, onClose, targets, onSaved }) {
  const [draft, setDraft] = useState(() => toDraft(targets));
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function run(action) {
    setBusy(true);
    setSubmitError(null);
    try {
      onSaved(await action());
    } catch (err) {
      if (err.details && typeof err.details === "object") setErrors(err.details);
      setSubmitError(err.message);
      setBusy(false);
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    if (busy) return;
    const { errors: found, payload } = validateTargetsDraft(draft);
    setErrors(found);
    if (Object.keys(found).length) return;
    run(() => saveTargets(payload));
  }

  function handleClear() {
    if (!window.confirm("Clear your nutrition targets? Your plan stays; days just won't be compared.")) return;
    run(async () => {
      await clearTargets();
      return null;
    });
  }

  return (
    <MealDialog
      open={open}
      onClose={onClose}
      title="Daily nutrition targets"
      subtitle="Each planned day is compared with these. Within 10% counts as on target."
    >
      <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-5">
        {submitError && <AlertBanner>{submitError}</AlertBanner>}
        <div className="grid gap-4 sm:grid-cols-2">
          {FIELDS.map(([key, label, helper]) => (
            <Input
              key={key}
              label={label}
              helper={helper}
              type="number"
              inputMode="numeric"
              min={key === "calories" ? "500" : "1"}
              value={draft[key]}
              error={errors[key]}
              onChange={(e) => {
                setDraft((d) => ({ ...d, [key]: e.target.value }));
                setErrors((prev) => ({ ...prev, [key]: undefined }));
              }}
            />
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          {targets ? (
            <button
              type="button"
              onClick={handleClear}
              disabled={busy}
              className="min-h-11 rounded-xl px-3 text-label text-error hover:bg-error-bg"
            >
              Clear targets
            </button>
          ) : (
            <span />
          )}
          <div className="flex flex-wrap gap-3">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Saving…" : "Save targets"}
            </Button>
          </div>
        </div>
      </form>
    </MealDialog>
  );
}
