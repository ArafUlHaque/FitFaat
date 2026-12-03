import { useEffect, useId, useRef, useState } from "react";
import {
  IconCamera,
  IconCheck,
  IconPlus,
  IconRefresh,
  IconSparkles,
  IconToolsKitchen2,
  IconTrash,
  IconX,
} from "@tabler/icons-react";
import { FEATURE_GROUPS, groupNavPills } from "@/app/navigation.js";
import AlertBanner from "@/components/AlertBanner.jsx";
import Button from "@/components/Button.jsx";
import ChoiceChip from "@/components/ChoiceChip.jsx";
import FeatureHeader from "@/components/FeatureHeader.jsx";
import Input from "@/components/Input.jsx";
import PageContainer from "@/components/PageContainer.jsx";
import Pill from "@/components/Pill.jsx";
import Skeleton from "@/components/Skeleton.jsx";
import { useAuth } from "@/features/auth/useAuth.js";
import { useApiData } from "@/hooks/useApiData.js";
import {
  deleteDiaryEntry,
  discardPhotoEstimate,
  estimateMealPhoto,
  getDiaryDay,
  loadPrivatePhotoUrl,
  saveDiaryEntry,
} from "./diaryService.js";
import {
  MEAL_OPTIONS,
  todayLocalISO,
  validateMealForm,
  validateSelectedPhoto,
} from "./diaryValidation.js";

const NUTRITION_GROUP = FEATURE_GROUPS.find((g) => g.key === "nutrition");

function PrivateMealImage({ photoUrl, alt, className }) {
  const [src, setSrc] = useState(null);

  useEffect(() => {
    if (!photoUrl) {
      setSrc(null);
      return;
    }
    const controller = new AbortController();
    let objectUrl = null;

    loadPrivatePhotoUrl(photoUrl, controller.signal)
      .then((url) => {
        objectUrl = url;
        setSrc(url);
      })
      .catch(() => {});

    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [photoUrl]);

  if (!src) return null;
  return <img src={src} alt={alt} className={className} />;
}

function emptyMealDraft(mealType = "lunch") {
  return {
    mealType,
    name: "",
    portions: "1",
    portionUnit: "serving",
    calories: "",
    proteinGrams: "",
    carbsGrams: "",
    fatGrams: "",
  };
}

export default function FoodDiaryPage() {
  const { user, signOut } = useAuth();
  const [date, setDate] = useState(() => todayLocalISO());
  const dateInputId = useId();
  const fileInputRef = useRef(null);

  const { data, error, isLoading, reload } = useApiData(
    (signal) => getDiaryDay(date, { signal }),
    [date],
  );

  // Photo upload & AI suggestion state
  const [isEstimating, setIsEstimating] = useState(false);
  const [photoError, setPhotoError] = useState(null);
  const [pendingEstimate, setPendingEstimate] = useState(null);
  const [quotaOverride, setQuotaOverride] = useState(null);

  // Meal form state (shared between AI suggestion review and manual entry)
  const [formMode, setFormMode] = useState(null); // null | "review" | "manual"
  const [draft, setDraft] = useState(() => emptyMealDraft());
  const [fieldErrors, setFieldErrors] = useState({});
  const [saveError, setSaveError] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  const quota = quotaOverride ?? data?.quota ?? null;

  useEffect(() => {
    setQuotaOverride(null);
  }, [data]);

  function openManualForm(mealType = "lunch") {
    setFormMode("manual");
    setPendingEstimate(null);
    setDraft(emptyMealDraft(mealType));
    setFieldErrors({});
    setSaveError(null);
  }

  async function handlePhotoSelected(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    const clientError = validateSelectedPhoto(file);
    if (clientError) {
      setPhotoError(clientError);
      return;
    }

    setPhotoError(null);
    setSaveError(null);
    setIsEstimating(true);

    try {
      const result = await estimateMealPhoto(file, date);
      setPendingEstimate(result.estimate);
      if (result.quota) setQuotaOverride(result.quota);

      const s = result.estimate.suggestion;
      setDraft({
        mealType: "lunch",
        name: s.name,
        portions: String(s.portions),
        portionUnit: s.portionUnit,
        calories: String(s.calories),
        proteinGrams: String(s.proteinGrams),
        carbsGrams: String(s.carbsGrams),
        fatGrams: String(s.fatGrams),
      });
      setFieldErrors({});
      setFormMode("review");
    } catch (err) {
      setPhotoError(err.message);
      if (err.details?.quota) setQuotaOverride(err.details.quota);
      // Fallback: open manual form so the user can still log their meal immediately
      if (err.status === 502 || err.status === 503 || err.status === 429) {
        setFormMode("manual");
        setDraft(emptyMealDraft());
      }
    } finally {
      setIsEstimating(false);
    }
  }

  async function handleDiscardEstimate() {
    if (pendingEstimate?.id) {
      await discardPhotoEstimate(pendingEstimate.id).catch(() => {});
    }
    setPendingEstimate(null);
    setFormMode(null);
    setFieldErrors({});
    setSaveError(null);
  }

  function updateField(name, value) {
    setDraft((prev) => ({ ...prev, [name]: value }));
    if (fieldErrors[name]) {
      setFieldErrors((prev) => ({ ...prev, [name]: undefined }));
    }
  }

  async function handleSaveMeal(event) {
    event.preventDefault();
    if (isSaving) return;

    const errors = validateMealForm(draft);
    setFieldErrors(errors);
    setSaveError(null);
    if (Object.keys(errors).length > 0) return;

    setIsSaving(true);
    try {
      await saveDiaryEntry({
        date,
        mealType: draft.mealType,
        sourceType: pendingEstimate ? "photo" : "custom",
        photoEstimateId: pendingEstimate?.id ?? null,
        name: draft.name.trim(),
        portions: Number(draft.portions),
        portionUnit: draft.portionUnit,
        calories: Number(draft.calories),
        proteinGrams: Number(draft.proteinGrams),
        carbsGrams: Number(draft.carbsGrams),
        fatGrams: Number(draft.fatGrams),
      });

      setPendingEstimate(null);
      setFormMode(null);
      setDraft(emptyMealDraft());
      reload();
    } catch (err) {
      if (err.details && typeof err.details === "object") {
        setFieldErrors(err.details);
      }
      setSaveError(err.message);
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDeleteEntry(id) {
    setDeletingId(id);
    try {
      await deleteDiaryEntry(id);
      reload();
    } catch (err) {
      setSaveError(err.message);
    } finally {
      setDeletingId(null);
    }
  }

  const entries = data?.entries ?? [];
  const totals = data?.totals ?? { calories: 0, proteinGrams: 0, carbsGrams: 0, fatGrams: 0 };

  return (
    <div className="min-h-dvh">
      <title>Food diary · FitFaat</title>
      <FeatureHeader
        group="Nutrition"
        page="Food diary"
        pages={groupNavPills(NUTRITION_GROUP)}
        user={user}
        onSignOut={signOut}
      />

      <PageContainer as="main" className="flex flex-col gap-8 pt-8 pb-20">
        {/* Page title, date selector, and primary manual action */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-1.5">
            <h1 className="text-h1 text-primary">Food diary</h1>
            <p className="text-body-m text-body">
              Log meals manually or upload a food photo for a rough AI nutrition estimate.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex flex-col gap-1">
              <label htmlFor={dateInputId} className="text-caption text-body">
                Diary date
              </label>
              <input
                id={dateInputId}
                type="date"
                value={date}
                onChange={(e) => {
                  if (e.target.value) setDate(e.target.value);
                }}
                className="min-h-11 rounded-[14px] border-2 border-field-border bg-canvas px-3.5 py-2 text-label text-primary focus-visible:border-purple-ink"
              />
            </div>

            <Button onClick={() => openManualForm("lunch")} icon={IconPlus}>
              Log meal manually
            </Button>
          </div>
        </div>

        {/* AI Meal Photo Upload Card (Blue feature area) */}
        <section
          aria-labelledby="photo-estimate-heading"
          className="chunky flex flex-col gap-4 rounded-[20px] border-ink bg-blue-pale p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-[14px] border-2 border-ink bg-blue text-primary">
                <IconCamera size={24} stroke={2} aria-hidden="true" />
              </span>
              <div>
                <h2 id="photo-estimate-heading" className="text-h3 text-primary">
                  Estimate meal from a food photo
                </h2>
                <p className="text-body-s text-body">
                  Food photos only (JPEG, PNG, or WebP up to 5 MB). Estimates are suggestions you review before saving.
                </p>
              </div>
            </div>

            {quota && (
              <Pill colour={quota.tier === "premium" ? "teal" : "blue"} icon={IconSparkles}>
                {quota.remaining} of {quota.limit} {quota.tier} estimates left today
              </Pill>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handlePhotoSelected}
              className="sr-only"
              aria-label="Upload food photo"
            />
            <Button
              variant="secondary"
              icon={IconCamera}
              disabled={isEstimating || (quota && quota.remaining <= 0)}
              onClick={() => fileInputRef.current?.click()}
            >
              {isEstimating ? "Estimating meal nutrition…" : "Upload food photo"}
            </Button>
            {quota && quota.remaining <= 0 && (
              <span className="text-body-s text-blue-ink">
                Daily photo limit reached — use “Log meal manually” to keep tracking today.
              </span>
            )}
          </div>

          {photoError && (
            <AlertBanner
              action={
                <Button variant="secondary" size="s" onClick={() => openManualForm()}>
                  Log manually instead
                </Button>
              }
            >
              {photoError}
            </AlertBanner>
          )}
        </section>

        {/* Review AI Suggestion OR Manual Meal Entry Form */}
        {formMode && (
          <form
            noValidate
            onSubmit={handleSaveMeal}
            className="chunky flex flex-col gap-5 rounded-[20px] border-ink bg-canvas p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-h3 text-primary">
                  {formMode === "review" ? "Review & confirm meal estimate" : "Log meal manually"}
                </h2>
                {formMode === "review" && (
                  <Pill colour="blue" icon={IconSparkles}>
                    AI suggestion · edit before saving
                  </Pill>
                )}
              </div>

              <button
                type="button"
                onClick={formMode === "review" ? handleDiscardEstimate : () => setFormMode(null)}
                aria-label="Close meal form"
                className="flex size-11 items-center justify-center rounded-xl text-body hover:bg-track"
              >
                <IconX size={20} stroke={2} aria-hidden="true" />
              </button>
            </div>

            {pendingEstimate?.photoUrl && (
              <div className="flex flex-col gap-3 rounded-2xl border-2 border-field-border bg-cream p-4 sm:flex-row sm:items-center">
                <PrivateMealImage
                  photoUrl={pendingEstimate.photoUrl}
                  alt="Uploaded food photo preview"
                  className="size-24 shrink-0 rounded-xl border-2 border-ink object-cover"
                />
                <div className="flex flex-col gap-1">
                  <p className="text-label text-primary">Uploaded food photo</p>
                  <p className="text-body-s text-body">
                    {pendingEstimate.suggestion?.notes ||
                      "Check the meal name, portion, and macros below before saving."}
                  </p>
                </div>
              </div>
            )}

            {saveError && <AlertBanner>{saveError}</AlertBanner>}

            <div className="flex flex-col gap-2">
              <span className="text-label text-primary">Meal</span>
              <div role="group" aria-label="Meal type" className="flex flex-wrap gap-2">
                {MEAL_OPTIONS.map((option) => (
                  <ChoiceChip
                    key={option.value}
                    selected={draft.mealType === option.value}
                    onClick={() => updateField("mealType", option.value)}
                  >
                    {option.label}
                  </ChoiceChip>
                ))}
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              <Input
                label="Meal name"
                placeholder="e.g. Grilled chicken rice bowl"
                value={draft.name}
                error={fieldErrors.name}
                onChange={(e) => updateField("name", e.target.value)}
                className="md:col-span-2"
              />
              <Input
                label={`Portion (${draft.portionUnit === "g" ? "g" : "servings"})`}
                type="number"
                step="0.1"
                min="0.01"
                value={draft.portions}
                error={fieldErrors.portions}
                onChange={(e) => updateField("portions", e.target.value)}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Input
                label="Calories (kcal)"
                type="number"
                min="0"
                value={draft.calories}
                error={fieldErrors.calories}
                onChange={(e) => updateField("calories", e.target.value)}
              />
              <Input
                label="Protein (g)"
                type="number"
                step="0.1"
                min="0"
                value={draft.proteinGrams}
                error={fieldErrors.proteinGrams}
                onChange={(e) => updateField("proteinGrams", e.target.value)}
              />
              <Input
                label="Carbs (g)"
                type="number"
                step="0.1"
                min="0"
                value={draft.carbsGrams}
                error={fieldErrors.carbsGrams}
                onChange={(e) => updateField("carbsGrams", e.target.value)}
              />
              <Input
                label="Fat (g)"
                type="number"
                step="0.1"
                min="0"
                value={draft.fatGrams}
                error={fieldErrors.fatGrams}
                onChange={(e) => updateField("fatGrams", e.target.value)}
              />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3">
              <Button
                type="button"
                variant="secondary"
                onClick={formMode === "review" ? handleDiscardEstimate : () => setFormMode(null)}
              >
                {formMode === "review" ? "Discard estimate" : "Cancel"}
              </Button>
              <Button type="submit" icon={IconCheck} disabled={isSaving}>
                {isSaving ? "Saving meal…" : "Confirm & save meal"}
              </Button>
            </div>
          </form>
        )}

        {/* Daily Nutrition Totals */}
        <section aria-label="Daily nutrition totals" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="chunky flex flex-col gap-1 rounded-[20px] border-ink bg-canvas p-5">
            <span className="text-caption text-blue-ink">Calories</span>
            <span className="text-h2 text-primary">{totals.calories} kcal</span>
          </div>
          <div className="chunky flex flex-col gap-1 rounded-[20px] border-ink bg-canvas p-5">
            <span className="flex items-center gap-2 text-caption text-body">
              <span className="size-2.5 rounded-full bg-protein" aria-hidden="true" />
              Protein
            </span>
            <span className="text-h2 text-primary">{totals.proteinGrams} g</span>
          </div>
          <div className="chunky flex flex-col gap-1 rounded-[20px] border-ink bg-canvas p-5">
            <span className="flex items-center gap-2 text-caption text-body">
              <span className="size-2.5 rounded-full bg-carbs" aria-hidden="true" />
              Carbohydrates
            </span>
            <span className="text-h2 text-primary">{totals.carbsGrams} g</span>
          </div>
          <div className="chunky flex flex-col gap-1 rounded-[20px] border-ink bg-canvas p-5">
            <span className="flex items-center gap-2 text-caption text-body">
              <span className="size-2.5 rounded-full bg-fat" aria-hidden="true" />
              Fat
            </span>
            <span className="text-h2 text-primary">{totals.fatGrams} g</span>
          </div>
        </section>

        {/* Diary States: Loading, Error, Empty, Populated */}
        {isLoading && (
          <div className="flex flex-col gap-4" aria-busy="true">
            <Skeleton className="h-28" />
            <Skeleton className="h-28" />
          </div>
        )}

        {error && (
          <AlertBanner
            action={
              <Button variant="secondary" size="s" icon={IconRefresh} onClick={reload}>
                Try again
              </Button>
            }
          >
            {error.message}
          </AlertBanner>
        )}

        {!isLoading && !error && entries.length === 0 && (
          <div className="chunky flex flex-col items-center gap-4 rounded-[20px] border-ink bg-blue-pale px-6 py-12 text-center">
            <span className="flex size-14 items-center justify-center rounded-2xl border-2 border-ink bg-canvas">
              <IconToolsKitchen2 size={28} stroke={2} className="text-blue-ink" aria-hidden="true" />
            </span>
            <h2 className="text-h3 text-primary">No meals logged for {date}</h2>
            <p className="max-w-md text-body-m text-body">
              Upload a food photo to get a rough macro suggestion, or log a meal manually to start tracking your day.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <Button variant="secondary" icon={IconCamera} onClick={() => fileInputRef.current?.click()}>
                Upload food photo
              </Button>
              <Button icon={IconPlus} onClick={() => openManualForm()}>
                Log meal manually
              </Button>
            </div>
          </div>
        )}

        {!isLoading && !error && entries.length > 0 && (
          <div className="flex flex-col gap-6">
            {MEAL_OPTIONS.map((meal) => {
              const mealEntries = entries.filter((entry) => entry.mealType === meal.value);
              return (
                <section key={meal.value} className="flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-h3 text-primary">{meal.label}</h2>
                    <Button
                      variant="secondary"
                      size="s"
                      icon={IconPlus}
                      onClick={() => openManualForm(meal.value)}
                    >
                      Add to {meal.label.toLowerCase()}
                    </Button>
                  </div>

                  {mealEntries.length === 0 ? (
                    <p className="rounded-2xl border-2 border-dashed border-field-border bg-canvas px-4 py-3.5 text-body-s text-body">
                      Nothing logged for {meal.label.toLowerCase()} yet.
                    </p>
                  ) : (
                    <ul className="flex flex-col gap-3">
                      {mealEntries.map((entry) => (
                        <li
                          key={entry.id}
                          className="chunky flex flex-wrap items-center justify-between gap-4 rounded-[20px] border-ink bg-canvas p-4"
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-3.5">
                            {entry.photoUrl && (
                              <PrivateMealImage
                                photoUrl={entry.photoUrl}
                                alt={`Photo of ${entry.name}`}
                                className="size-16 shrink-0 rounded-xl border-2 border-ink object-cover"
                              />
                            )}
                            <div className="flex min-w-0 flex-col gap-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="truncate text-title text-primary">{entry.name}</span>
                                {entry.sourceType === "photo" && (
                                  <Pill colour="blue" icon={IconCamera}>
                                    Photo estimate
                                  </Pill>
                                )}
                              </div>
                              <p className="text-body-s text-body">
                                {entry.portions} {entry.portionUnit === "g" ? "g" : entry.portions === 1 ? "serving" : "servings"} ·{" "}
                                <strong className="text-primary">{entry.calories} kcal</strong> · P {entry.proteinGrams} g · C {entry.carbsGrams} g · F {entry.fatGrams} g
                              </p>
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={deletingId === entry.id}
                            onClick={() => handleDeleteEntry(entry.id)}
                            aria-label={`Delete ${entry.name}`}
                            className="flex size-11 shrink-0 items-center justify-center rounded-xl border-2 border-field-border bg-canvas text-error hover:bg-error-bg disabled:opacity-50"
                          >
                            <IconTrash size={20} stroke={2} aria-hidden="true" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </PageContainer>
    </div>
  );
}