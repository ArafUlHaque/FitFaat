import { useEffect, useState } from "react";
import { IconCheck, IconPlus, IconX } from "@tabler/icons-react";
import AlertBanner from "@/components/AlertBanner.jsx";
import Button from "@/components/Button.jsx";
import Input from "@/components/Input.jsx";
import Pill from "@/components/Pill.jsx";
import {
  OPTIONAL_MEASUREMENT_FIELDS,
  todayDateString,
  validateMeasurementForm,
} from "./measurementValidation.js";

function buildInitialForm(editingEntry) {
  if (editingEntry) {
    return {
      date: editingEntry.date ? String(editingEntry.date).split("T")[0] : todayDateString(),
      weight: editingEntry.weight ?? "",
      waist: editingEntry.waist ?? "",
      chest: editingEntry.chest ?? "",
      hips: editingEntry.hips ?? "",
      arms: editingEntry.arms ?? "",
      bodyFat: editingEntry.bodyFat ?? "",
      bmi: editingEntry.bmi ?? "",
      notes: editingEntry.notes ?? "",
    };
  }
  return {
    date: todayDateString(),
    weight: "",
    waist: "",
    chest: "",
    hips: "",
    arms: "",
    bodyFat: "",
    bmi: "",
    notes: "",
  };
}

export default function MeasurementFormCard({
  editingEntry,
  onSave,
  onCancelEdit,
  weightInputRef,
}) {
  const [values, setValues] = useState(() => buildInitialForm(editingEntry));
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isEditing = Boolean(editingEntry);

  useEffect(() => {
    setValues(buildInitialForm(editingEntry));
    setErrors({});
    setSubmitError("");
  }, [editingEntry]);

  function handleChange(field, nextValue) {
    setValues((prev) => ({ ...prev, [field]: nextValue }));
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
    const { errors: nextErrors, payload, isValid } = validateMeasurementForm(values);
    if (!isValid) {
      setErrors(nextErrors);
      return;
    }

    setIsSubmitting(true);
    setSubmitError("");
    try {
      await onSave(payload, editingEntry?.id ?? null);
      if (!isEditing) {
        setValues(buildInitialForm(null));
      }
    } catch (error) {
      if (error?.details && typeof error.details === "object") {
        setErrors(error.details);
      }
      setSubmitError(error?.message || "Could not save measurement. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section
      aria-labelledby="measurement-form-heading"
      className="chunky flex flex-col gap-5 rounded-[20px] border-ink bg-canvas p-6 md:p-7 lg:sticky lg:top-6 lg:col-span-5"
    >
      <div className="flex items-center justify-between gap-3 border-b border-track pb-3">
        <div>
          <h2 id="measurement-form-heading" className="text-h3 text-primary">
            {isEditing ? "Edit measurement" : "Log measurement"}
          </h2>
          <p className="text-body-s text-body">
            Record body metrics with date and units.
          </p>
        </div>
        <Pill colour={isEditing ? "pink" : "lime"}>
          {isEditing ? "Editing entry" : "New entry"}
        </Pill>
      </div>

      {submitError && <AlertBanner>{submitError}</AlertBanner>}

      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        <Input
          label="Date of measurement"
          type="date"
          max={todayDateString()}
          value={values.date}
          onChange={(e) => handleChange("date", e.target.value)}
          error={errors.date}
          required
        />

        <Input
          ref={weightInputRef}
          label="Body weight"
          type="number"
          step="0.1"
          min="0.1"
          max="500"
          placeholder="e.g. 78.5"
          value={values.weight}
          onChange={(e) => handleChange("weight", e.target.value)}
          error={errors.weight}
          required
          trailing={
            <span className="rounded-lg border border-field-border bg-track px-2 py-0.5 text-caption text-primary">
              kg
            </span>
          }
        />

        <div className="border-t border-track pt-3">
          <p className="mb-3 text-label text-body">Optional body measurements</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {OPTIONAL_MEASUREMENT_FIELDS.map((field) => (
              <Input
                key={field.key}
                label={field.fullLabel}
                type="number"
                step={field.step}
                min="0.1"
                max="500"
                placeholder={field.placeholder}
                value={values[field.key]}
                onChange={(e) => handleChange(field.key, e.target.value)}
                error={errors[field.key]}
                trailing={
                  field.unit ? (
                    <span className="rounded-lg border border-field-border bg-track px-2 py-0.5 text-caption text-primary">
                      {field.unit}
                    </span>
                  ) : null
                }
              />
            ))}
          </div>

          <div className="mt-3">
            <Input
              label="Notes (optional)"
              type="text"
              placeholder="e.g. Morning, fasted weigh-in"
              value={values.notes}
              onChange={(e) => handleChange("notes", e.target.value)}
              error={errors.notes}
            />
          </div>
        </div>

        <div className="flex flex-col gap-2.5 pt-2 sm:flex-row">
          <Button
            type="submit"
            variant="primary"
            icon={isEditing ? IconCheck : IconPlus}
            disabled={isSubmitting}
            className="flex-1"
          >
            {isSubmitting
              ? isEditing
                ? "Updating..."
                : "Saving..."
              : isEditing
                ? "Update measurement"
                : "Save measurement"}
          </Button>

          {isEditing && (
            <Button
              type="button"
              variant="secondary"
              icon={IconX}
              onClick={onCancelEdit}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
          )}
        </div>
      </form>
    </section>
  );
}
