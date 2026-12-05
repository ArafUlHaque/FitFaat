import { useEffect, useState } from "react";
import { IconTarget, IconX } from "@tabler/icons-react";
import AlertBanner from "@/components/AlertBanner.jsx";
import Button from "@/components/Button.jsx";
import ChoiceChip from "@/components/ChoiceChip.jsx";
import Input from "@/components/Input.jsx";
import {
  GOAL_TYPES,
  inferGoalType,
  todayDateString,
  validateGoalForm,
} from "./measurementValidation.js";

function buildGoalValues(goal, latestWeight, isGoalAchieved) {
  const shouldRebaseline = Boolean(isGoalAchieved && typeof latestWeight === "number");
  const startWeight = shouldRebaseline ? latestWeight : (goal?.startWeight ?? latestWeight ?? "");
  const targetWeight = goal?.targetWeight ?? "";
  const inferred = inferGoalType(startWeight, targetWeight);
  return {
    goalType: shouldRebaseline && inferred ? inferred : (goal?.goalType ?? inferred ?? "weight_loss"),
    targetWeight,
    startWeight,
    targetBodyFat: goal?.targetBodyFat ?? "",
    startDate: shouldRebaseline
      ? todayDateString()
      : goal?.startDate
        ? String(goal.startDate).split("T")[0]
        : todayDateString(),
    targetDate: goal?.targetDate ? String(goal.targetDate).split("T")[0] : "",
    status: shouldRebaseline ? "active" : (goal?.status ?? "active"),
  };
}

export default function GoalModal({
  isOpen,
  goal,
  latestWeight,
  hasMeasurements,
  isGoalAchieved = false,
  onClose,
  onSave,
}) {
  const [values, setValues] = useState(() => buildGoalValues(goal, latestWeight, isGoalAchieved));
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const hasExistingGoal = Boolean(goal);

  useEffect(() => {
    if (isOpen) {
      setValues(buildGoalValues(goal, latestWeight, isGoalAchieved));
      setErrors({});
      setSubmitError("");
    }
  }, [isOpen, goal, latestWeight, isGoalAchieved]);

  useEffect(() => {
    if (!isOpen) return undefined;
    function onKeyDown(event) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  function handleChange(field, nextValue) {
    setValues((prev) => {
      const next = { ...prev, [field]: nextValue };
      if (field === "startWeight" || field === "targetWeight") {
        const inferred = inferGoalType(next.startWeight, next.targetWeight);
        if (inferred) next.goalType = inferred;
      }
      return next;
    });
    if (errors[field]) {
      setErrors((prev) => {
        const copy = { ...prev };
        delete copy[field];
        return copy;
      });
    }
    if (submitError) setSubmitError("");
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const { errors: nextErrors, payload, isValid } = validateGoalForm(values, {
      hasMeasurements,
      hasExistingGoal,
    });
    if (!isValid) {
      setErrors(nextErrors);
      return;
    }

    setIsSubmitting(true);
    setSubmitError("");
    try {
      await onSave(payload);
      onClose();
    } catch (error) {
      if (error?.details && typeof error.details === "object") {
        setErrors(error.details);
      }
      setSubmitError(error?.message || "Could not save personal goal.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="goal-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="chunky max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-[20px] border-ink bg-canvas p-6 md:p-8">
        <div className="flex items-center justify-between gap-3 border-b border-track pb-4">
          <div className="flex items-center gap-3">
            <span className="chunky-sm flex size-10 items-center justify-center rounded-xl border-ink bg-pink-pale text-pink-ink">
              <IconTarget size={20} stroke={2} aria-hidden="true" />
            </span>
            <h2 id="goal-modal-title" className="text-h3 text-primary">
              {hasExistingGoal ? "Update personal goal" : "Set personal goal"}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close goal modal"
            className="flex size-11 items-center justify-center rounded-xl border-2 border-transparent text-body hover:border-ink hover:bg-cream hover:text-primary"
          >
            <IconX size={20} stroke={2} aria-hidden="true" />
          </button>
        </div>

        {submitError && (
          <div className="mt-4">
            <AlertBanner>{submitError}</AlertBanner>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="mt-5 flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <span className="text-label text-primary">Goal type</span>
            <div className="flex flex-wrap gap-2">
              {GOAL_TYPES.map((option) => (
                <ChoiceChip
                  key={option.value}
                  selected={values.goalType === option.value}
                  onClick={() => handleChange("goalType", option.value)}
                >
                  {option.label}
                </ChoiceChip>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Target weight"
              type="number"
              step="0.1"
              min="0.1"
              max="500"
              placeholder="e.g. 74.0"
              value={values.targetWeight}
              onChange={(e) => handleChange("targetWeight", e.target.value)}
              error={errors.targetWeight}
              required
              trailing={
                <span className="rounded-lg border border-field-border bg-track px-2 py-0.5 text-caption text-primary">
                  kg
                </span>
              }
            />

            <Input
              label="Starting weight"
              type="number"
              step="0.1"
              min="0.1"
              max="500"
              placeholder="e.g. 82.5"
              helper={!hasMeasurements && !hasExistingGoal ? "Required before first log" : "Baseline for progress"}
              value={values.startWeight}
              onChange={(e) => handleChange("startWeight", e.target.value)}
              error={errors.startWeight}
              trailing={
                <span className="rounded-lg border border-field-border bg-track px-2 py-0.5 text-caption text-primary">
                  kg
                </span>
              }
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Start date (optional)"
              type="date"
              value={values.startDate}
              onChange={(e) => handleChange("startDate", e.target.value)}
              error={errors.startDate}
            />

            <Input
              label="Target deadline (optional)"
              type="date"
              value={values.targetDate}
              onChange={(e) => handleChange("targetDate", e.target.value)}
              error={errors.targetDate}
            />
          </div>

          {hasExistingGoal && typeof latestWeight === "number" && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-field-border bg-cream px-3 py-2">
              <span className="text-caption text-body">
                {isGoalAchieved
                  ? `Starting baseline pre-filled from your latest weight (${latestWeight} kg).`
                  : `Latest logged weight: ${latestWeight} kg`}
              </span>
              {(Number(values.startWeight) !== latestWeight || values.startDate !== todayDateString()) && (
                <button
                  type="button"
                  onClick={() => {
                    const inferred = inferGoalType(latestWeight, values.targetWeight);
                    setValues((prev) => ({
                      ...prev,
                      startWeight: String(latestWeight),
                      startDate: todayDateString(),
                      status: "active",
                      ...(inferred ? { goalType: inferred } : {}),
                    }));
                  }}
                  className="text-caption font-extrabold text-purple-ink underline hover:text-primary"
                >
                  Use {latestWeight} kg &amp; today as baseline
                </button>
              )}
            </div>
          )}

          <Input
            label="Target body fat (optional)"
            type="number"
            step="0.1"
            min="0.1"
            max="100"
            placeholder="e.g. 16.0"
            value={values.targetBodyFat}
            onChange={(e) => handleChange("targetBodyFat", e.target.value)}
            error={errors.targetBodyFat}
            trailing={
              <span className="rounded-lg border border-field-border bg-track px-2 py-0.5 text-caption text-primary">
                %
              </span>
            }
          />

          {hasExistingGoal && (
            <div className="flex flex-col gap-2">
              <span className="text-label text-primary">Goal status</span>
              <div className="flex flex-wrap gap-2">
                <ChoiceChip
                  selected={values.status === "active"}
                  onClick={() => handleChange("status", "active")}
                >
                  Active
                </ChoiceChip>
                <ChoiceChip
                  selected={values.status === "achieved"}
                  onClick={() => handleChange("status", "achieved")}
                >
                  Achieved
                </ChoiceChip>
              </div>
            </div>
          )}

          <div className="flex flex-col gap-2.5 pt-3 sm:flex-row">
            <Button type="submit" variant="primary" disabled={isSubmitting} className="flex-1">
              {isSubmitting ? "Saving..." : hasExistingGoal ? "Save goal changes" : "Save personal goal"}
            </Button>
            <Button type="button" variant="secondary" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
