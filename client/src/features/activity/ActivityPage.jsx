import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import {
  IconArrowRight,
  IconCheck,
  IconFlame,
  IconPencil,
  IconPlus,
  IconRepeat,
  IconRoute,
  IconShoe,
  IconStopwatch,
  IconTrash,
  IconWalk,
  IconX,
} from "@tabler/icons-react";
import AlertBanner from "@/components/AlertBanner.jsx";
import Button from "@/components/Button.jsx";
import FeatureHeader from "@/components/FeatureHeader.jsx";
import Input from "@/components/Input.jsx";
import PageContainer from "@/components/PageContainer.jsx";
import Pill from "@/components/Pill.jsx";
import Skeleton from "@/components/Skeleton.jsx";
import { featurePage, groupNavPills, pathOf } from "@/app/navigation.js";
import { useAuth } from "@/features/auth/useAuth.js";
import { useApiData } from "@/hooks/useApiData.js";
import ActivityTimer from "./ActivityTimer.jsx";
import {
  createActivity,
  deleteActivity,
  deleteDailySteps,
  getActivities,
  getDailySteps,
  saveDailySteps,
  updateActivity,
  updateDailyStepGoal,
} from "./activityService.js";
import {
  ACTIVITY_TYPE_META,
  ACTIVITY_TYPES,
  addDaysISO,
  currentWeekMondayISO,
  DAILY_STEPS_BENCHMARK,
  DEFAULT_WEIGHT_KG,
  formatCaloriesEst,
  formatDistance,
  formatDuration,
  formatPace,
  formatReadableDate,
  formatSpeed,
  previewActivityMetrics,
  todayISO,
} from "./activityFormat.js";

const ACTIVITY_PAGE = featurePage("activity");
const QUICK_STEP_AMOUNTS = [500, 1000, 2500, 5000];
const DATE_RANGE_OPTIONS = [
  { key: "all", label: "All time" },
  { key: "week", label: "This week" },
  { key: "month", label: "Last 30 days" },
];

function Card({ className = "", children }) {
  return (
    <section className={`chunky flex flex-col gap-4 rounded-[20px] border-ink bg-canvas p-6 ${className}`}>
      {children}
    </section>
  );
}

function StatTile({ icon: Icon, label, value, badge }) {
  return (
    <div className="chunky flex flex-col gap-2 rounded-[20px] border-ink bg-canvas p-5">
      <div className="flex items-center justify-between gap-2">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-[12px] border-2 border-ink bg-track text-body">
          <Icon size={18} stroke={2} aria-hidden="true" />
        </span>
        {badge}
      </div>
      <p className="text-caption text-body">{label}</p>
      <p className="text-h2 text-primary">{value}</p>
    </div>
  );
}

function TypeSelector({ value, onChange, labelPrefix = "Select" }) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label={`${labelPrefix} activity type`}>
      {ACTIVITY_TYPES.map((typeKey) => {
        const meta = ACTIVITY_TYPE_META[typeKey];
        const Icon = meta.icon;
        const selected = value === typeKey;
        return (
          <button
            key={typeKey}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(typeKey)}
            className={`flex items-center justify-center gap-1.5 rounded-[14px] border-2 px-3 py-2.5 text-button-s transition-colors focus-visible:outline-2 focus-visible:outline-purple-ink ${
              selected
                ? "border-ink bg-lime text-primary"
                : "border-field-border bg-canvas text-body hover:bg-track/60"
            }`}
          >
            <Icon size={18} stroke={2} aria-hidden="true" />
            <span>{meta.label}</span>
          </button>
        );
      })}
    </div>
  );
}

function LoadingView() {
  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Skeleton className="h-[132px]" />
        <Skeleton className="h-[132px]" />
        <Skeleton className="h-[132px]" />
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Skeleton className="h-[460px]" />
        <Skeleton className="h-[460px]" />
      </div>
      <Skeleton className="h-[280px]" />
    </div>
  );
}

export default function ActivityPage() {
  const { user, signOut } = useAuth();
  const [typeFilter, setTypeFilter] = useState("all");
  const [rangeFilter, setRangeFilter] = useState("all");
  const [lastLoggedActivity, setLastLoggedActivity] = useState(null);

  const filterParams = useMemo(() => {
    const params = {};
    if (typeFilter !== "all") params.type = typeFilter;
    const today = todayISO();
    if (rangeFilter === "week") {
      params.startDate = currentWeekMondayISO();
      params.endDate = addDaysISO(params.startDate, 6);
    } else if (rangeFilter === "month") {
      params.startDate = addDaysISO(today, -29);
      params.endDate = today;
    }
    return params;
  }, [typeFilter, rangeFilter]);

  const {
    data,
    error,
    isLoading,
    reload,
  } = useApiData(
    async (signal) => {
      const today = todayISO();
      const [activityRes, todayRes, stepsRes] = await Promise.all([
        getActivities(filterParams, { signal }),
        getActivities({ startDate: today, endDate: today }, { signal }),
        getDailySteps({ days: 14 }, { signal }),
      ]);
      return {
        ...activityRes,
        todayActivities: todayRes.activities || [],
        stepsHistory: stepsRes.steps || [],
      };
    },
    [filterParams],
  );

  useEffect(() => {
    if (typeFilter === "all" && rangeFilter === "all" && data?.activities?.length) {
      setLastLoggedActivity(data.activities[0]);
    }
  }, [data, typeFilter, rangeFilter]);

  // --- Log Activity Form State ---
  const [formType, setFormType] = useState("walking");
  const [formDate, setFormDate] = useState(() => todayISO());
  const [formDuration, setFormDuration] = useState("");
  const [formDistance, setFormDistance] = useState("");
  const [formNotes, setFormNotes] = useState("");
  const [formErrors, setFormErrors] = useState({});
  const [formSubmitError, setFormSubmitError] = useState("");
  const [isCreating, setIsCreating] = useState(false);

  // --- Daily Steps Form State ---
  const [stepsDate, setStepsDate] = useState(() => todayISO());
  const [stepsInput, setStepsInput] = useState("");
  const [stepsError, setStepsError] = useState("");
  const [isSavingSteps, setIsSavingSteps] = useState(false);
  const [deletingStepDate, setDeletingStepDate] = useState(null);

  // --- Daily Step Goal State ---
  const [isEditingGoal, setIsEditingGoal] = useState(false);
  const [goalInput, setGoalInput] = useState("");
  const [goalError, setGoalError] = useState("");
  const [isSavingGoal, setIsSavingGoal] = useState(false);

  // --- History Edit / Delete State ---
  const [editingId, setEditingId] = useState(null);
  const [editDraft, setEditDraft] = useState(null);
  const [editErrors, setEditErrors] = useState({});
  const [editSubmitError, setEditSubmitError] = useState("");
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [isDeletingId, setIsDeletingId] = useState(null);
  const [historyError, setHistoryError] = useState("");

  const weightContext = data?.weightContext ?? { weightKg: DEFAULT_WEIGHT_KG, weightSource: "default" };
  const summary = data?.summary ?? {
    activityCount: 0,
    totalDurationMinutes: 0,
    totalDistanceKm: 0,
    totalEstimatedCalories: 0,
    todaySteps: 0,
    weeklySteps: 0,
    dailyStepGoal: DAILY_STEPS_BENCHMARK,
  };
  const dailyStepGoal = summary.dailyStepGoal ?? DAILY_STEPS_BENCHMARK;
  const activities = data?.activities ?? [];
  const todayTotals = useMemo(() => {
    const today = todayISO();
    const todayList = (data?.todayActivities ?? []).filter((item) => item.date === today);
    let durationMinutes = 0;
    let distanceKm = 0;
    let estimatedCalories = 0;
    for (const item of todayList) {
      durationMinutes += Number(item.durationMinutes) || 0;
      distanceKm += Number(item.distanceKm) || 0;
      estimatedCalories += Number(item.estimatedCalories) || 0;
    }
    return {
      durationMinutes: Math.round(durationMinutes * 100) / 100,
      distanceKm: Math.round(distanceKm * 100) / 100,
      estimatedCalories: Math.round(estimatedCalories),
    };
  }, [data?.todayActivities]);
  const stepsHistory = data?.stepsHistory ?? [];
  const recentSteps = stepsHistory.slice(0, 7);

  const selectedDateStepEntry = stepsHistory.find((entry) => entry.date === stepsDate);
  const selectedDateSteps = selectedDateStepEntry?.steps ?? 0;
  const stepsProgressPct = Math.min(100, Math.round((selectedDateSteps / dailyStepGoal) * 100));

  useEffect(() => {
    setStepsInput(selectedDateStepEntry ? String(selectedDateStepEntry.steps) : "");
    setStepsError("");
  }, [stepsDate, selectedDateStepEntry?.steps]);

  const livePreview = useMemo(
    () =>
      previewActivityMetrics({
        type: formType,
        durationMinutes: formDuration,
        distanceKm: formDistance,
        weightKg: weightContext.weightKg,
      }),
    [formType, formDuration, formDistance, weightContext.weightKg],
  );

  const editPreview = useMemo(() => {
    if (!editDraft) return null;
    return previewActivityMetrics({
      type: editDraft.type,
      durationMinutes: editDraft.durationMinutes,
      distanceKm: editDraft.distanceKm,
      weightKg: weightContext.weightKg,
    });
  }, [editDraft, weightContext.weightKg]);

  function handleRepeatLast() {
    if (!lastLoggedActivity) return;
    setFormType(lastLoggedActivity.type || "walking");
    setFormDate(todayISO());
    setFormDuration(String(lastLoggedActivity.durationMinutes ?? ""));
    setFormDistance(
      lastLoggedActivity.distanceKm !== null && lastLoggedActivity.distanceKm !== undefined
        ? String(lastLoggedActivity.distanceKm)
        : "",
    );
    setFormNotes(lastLoggedActivity.notes || "");
    setFormErrors({});
    setFormSubmitError("");
  }

  function validateActivityDraft(draft) {
    const errors = {};
    if (!ACTIVITY_TYPES.includes(draft.type)) {
      errors.type = "Choose an activity type.";
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.date || "")) {
      errors.date = "Enter a valid date.";
    }
    const dur = Number(draft.durationMinutes);
    if (!draft.durationMinutes || !Number.isFinite(dur) || dur <= 0 || dur > 1440) {
      errors.durationMinutes = "Duration must be between 1 and 1440 minutes.";
    }
    if (draft.distanceKm !== "" && draft.distanceKm !== null && draft.distanceKm !== undefined) {
      const dist = Number(draft.distanceKm);
      if (!Number.isFinite(dist) || dist < 0 || dist > 1000) {
        errors.distanceKm = "Distance must be 0 km or more.";
      }
    }
    if (draft.notes && draft.notes.trim().length > 300) {
      errors.notes = "Notes must be 300 characters or fewer.";
    }
    return errors;
  }

  async function handleCreateSubmit(event) {
    event.preventDefault();
    const draft = {
      type: formType,
      date: formDate,
      durationMinutes: formDuration,
      distanceKm: formDistance,
      notes: formNotes,
    };
    const errors = validateActivityDraft(draft);
    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }

    setIsCreating(true);
    setFormErrors({});
    setFormSubmitError("");
    try {
      const payload = {
        type: formType,
        date: formDate,
        durationMinutes: Number(formDuration),
        notes: formNotes.trim(),
      };
      if (formDistance !== "") {
        payload.distanceKm = Number(formDistance);
      }

      const res = await createActivity(payload);
      if (res?.activity) {
        setLastLoggedActivity(res.activity);
      }
      setFormDuration("");
      setFormDistance("");
      setFormNotes("");
      setFormDate(todayISO());
      reload();
    } catch (err) {
      if (err.details) setFormErrors(err.details);
      setFormSubmitError(err.message || "Could not save activity.");
    } finally {
      setIsCreating(false);
    }
  }

  async function handleQuickAddSteps(amount) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(stepsDate)) {
      setStepsError("Choose a valid date first.");
      return;
    }
    setIsSavingSteps(true);
    setStepsError("");
    try {
      await saveDailySteps(stepsDate, { steps: amount, mode: "increment" });
      reload();
    } catch (err) {
      setStepsError(err.message || "Could not add steps.");
    } finally {
      setIsSavingSteps(false);
    }
  }

  async function handleSaveStepsSubmit(event) {
    event.preventDefault();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(stepsDate)) {
      setStepsError("Choose a valid date.");
      return;
    }
    const parsed = Number(stepsInput);
    if (stepsInput === "" || !Number.isInteger(parsed) || parsed < 0 || parsed > 200000) {
      setStepsError("Enter a whole number between 0 and 200,000.");
      return;
    }

    setIsSavingSteps(true);
    setStepsError("");
    try {
      await saveDailySteps(stepsDate, { steps: parsed, mode: "set" });
      reload();
    } catch (err) {
      setStepsError(err.message || "Could not save steps.");
    } finally {
      setIsSavingSteps(false);
    }
  }

  async function handleDeleteStepEntry(date) {
    setDeletingStepDate(date);
    setStepsError("");
    try {
      await deleteDailySteps(date);
      reload();
    } catch (err) {
      setStepsError(err.message || "Could not delete step entry.");
    } finally {
      setDeletingStepDate(null);
    }
  }

  function openGoalEditor() {
    setGoalInput(String(dailyStepGoal));
    setGoalError("");
    setIsEditingGoal(true);
  }

  async function handleSaveGoalSubmit(event) {
    event.preventDefault();
    const parsed = Number(goalInput);
    if (goalInput === "" || !Number.isInteger(parsed) || parsed < 100 || parsed > 200000) {
      setGoalError("Enter a whole number between 100 and 200,000.");
      return;
    }

    setIsSavingGoal(true);
    setGoalError("");
    try {
      await updateDailyStepGoal(parsed);
      setIsEditingGoal(false);
      reload();
    } catch (err) {
      setGoalError(err.message || "Could not update daily step goal.");
    } finally {
      setIsSavingGoal(false);
    }
  }

  function startEditing(activity) {
    setConfirmDeleteId(null);
    setEditingId(activity.id);
    setEditDraft({
      type: activity.type,
      date: activity.date,
      durationMinutes: String(activity.durationMinutes ?? ""),
      distanceKm:
        activity.distanceKm !== null && activity.distanceKm !== undefined ? String(activity.distanceKm) : "",
      notes: activity.notes || "",
    });
    setEditErrors({});
    setEditSubmitError("");
  }

  function cancelEditing() {
    setEditingId(null);
    setEditDraft(null);
    setEditErrors({});
    setEditSubmitError("");
  }

  async function handleSaveEdit(activityId) {
    if (!editDraft) return;
    const errors = validateActivityDraft(editDraft);
    if (Object.keys(errors).length > 0) {
      setEditErrors(errors);
      return;
    }

    setIsSavingEdit(true);
    setEditErrors({});
    setEditSubmitError("");
    try {
      const payload = {
        type: editDraft.type,
        date: editDraft.date,
        durationMinutes: Number(editDraft.durationMinutes),
        distanceKm: editDraft.distanceKm === "" ? null : Number(editDraft.distanceKm),
        notes: editDraft.notes.trim(),
      };
      await updateActivity(activityId, payload);
      cancelEditing();
      reload();
    } catch (err) {
      if (err.details) setEditErrors(err.details);
      setEditSubmitError(err.message || "Could not update activity.");
    } finally {
      setIsSavingEdit(false);
    }
  }

  async function handleConfirmDelete(activityId) {
    setIsDeletingId(activityId);
    setHistoryError("");
    try {
      await deleteActivity(activityId);
      setConfirmDeleteId(null);
      reload();
    } catch (err) {
      setHistoryError(err.message || "Could not delete activity.");
    } finally {
      setIsDeletingId(null);
    }
  }

  return (
    <div className="min-h-screen bg-cream">
      <FeatureHeader
        group={ACTIVITY_PAGE.group.label}
        page={ACTIVITY_PAGE.title}
        pages={groupNavPills(ACTIVITY_PAGE.group)}
        user={user}
        onSignOut={signOut}
      />

      <PageContainer className="py-8 sm:py-10">
        <div className="flex flex-col gap-8">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex flex-col gap-2">
              <h1 className="text-h2 text-primary md:text-h1">Activity tracking</h1>
              <p className="max-w-2xl text-body-m text-body">
                Log walking, running, cycling, or other cardio sessions, track daily steps, and review estimated calories burned.
              </p>
            </div>

            <Link
              to={pathOf("weeklyReview")}
              className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-[12px] px-2 py-1 text-body-s font-bold text-purple-ink hover:bg-purple-pale focus-visible:outline-2 focus-visible:outline-purple-ink sm:self-auto"
            >
              <span>Weekly totals</span>
              <IconArrowRight size={16} stroke={2} aria-hidden="true" />
            </Link>
          </div>

          {isLoading && !data ? (
            <LoadingView />
          ) : error && !data ? (
            <AlertBanner
              action={
                <Button size="s" variant="secondary" onClick={reload}>
                  Try again
                </Button>
              }
            >
              {error.message || "Could not load your activity data."}
            </AlertBanner>
          ) : (
            <>
              {error && (
                <AlertBanner
                  action={
                    <Button size="s" variant="secondary" onClick={reload}>
                      Retry
                    </Button>
                  }
                >
                  {error.message || "Could not refresh activity data."}
                </AlertBanner>
              )}

              {/* Top Summary Strip (Today) */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <StatTile
                  icon={IconStopwatch}
                  label="Today's active time"
                  value={formatDuration(todayTotals.durationMinutes)}
                />
                <StatTile
                  icon={IconRoute}
                  label="Today's distance"
                  value={formatDistance(todayTotals.distanceKm)}
                />
                <StatTile
                  icon={IconFlame}
                  label="Today's est. calories"
                  value={`~${todayTotals.estimatedCalories.toLocaleString()} kcal`}
                />
              </div>

              {/* Two-Column Action Area */}
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                {/* Left Card: Log Activity */}
                <Card>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-[12px] border-2 border-ink bg-lime text-primary">
                        <IconWalk size={20} stroke={2} aria-hidden="true" />
                      </span>
                      <h2 className="text-h3 text-primary">Log activity</h2>
                    </div>

                    {lastLoggedActivity && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="s"
                        icon={IconRepeat}
                        onClick={handleRepeatLast}
                      >
                        Repeat last
                      </Button>
                    )}
                  </div>

                  {formSubmitError && <AlertBanner>{formSubmitError}</AlertBanner>}

                  <form onSubmit={handleCreateSubmit} className="flex flex-col gap-4" noValidate>
                    <div className="flex flex-col gap-1.5">
                      <span className="text-label text-primary">Activity type</span>
                      <TypeSelector value={formType} onChange={setFormType} />
                      {formErrors.type && <p className="text-caption text-error">{formErrors.type}</p>}
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <Input
                        label="Date"
                        type="date"
                        value={formDate}
                        onChange={(e) => setFormDate(e.target.value)}
                        error={formErrors.date}
                        required
                      />
                      <Input
                        label="Duration (minutes)"
                        type="number"
                        min="0.01"
                        max="1440"
                        step="any"
                        placeholder="e.g. 30"
                        helper={
                          formDuration !== "" &&
                          Number.isFinite(Number(formDuration)) &&
                          Number(formDuration) > 0 &&
                          !Number.isInteger(Number(formDuration))
                            ? `Exact time: ${formatDuration(formDuration)}`
                            : undefined
                        }
                        value={formDuration}
                        onChange={(e) => setFormDuration(e.target.value)}
                        error={formErrors.durationMinutes}
                        required
                      />
                    </div>

                    <ActivityTimer
                      onUseTime={(minutes) => {
                        setFormDuration(String(minutes));
                        setFormErrors((prev) => ({ ...prev, durationMinutes: undefined }));
                      }}
                    />

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <Input
                        label="Distance (km, optional)"
                        type="number"
                        min="0"
                        max="1000"
                        step="0.01"
                        placeholder="e.g. 5.0"
                        value={formDistance}
                        onChange={(e) => setFormDistance(e.target.value)}
                        error={formErrors.distanceKm}
                      />
                      <Input
                        label="Notes (optional)"
                        type="text"
                        maxLength={300}
                        placeholder="e.g. Evening park loop"
                        value={formNotes}
                        onChange={(e) => setFormNotes(e.target.value)}
                        error={formErrors.notes}
                      />
                    </div>

                    {/* Live Estimated Calories Preview */}
                    <div className="flex flex-col gap-2 rounded-[16px] border-2 border-field-border bg-cream/70 p-4">
                      <div className="flex items-center gap-2">
                        <IconFlame size={18} stroke={2} className="text-orange-ink" aria-hidden="true" />
                        <span className="text-label text-primary">Estimated calories burned</span>
                      </div>

                      <p className="text-h3 text-primary">
                        {livePreview
                          ? `~${livePreview.estimatedCalories.toLocaleString()} kcal`
                          : "Enter duration to preview"}
                      </p>

                      {livePreview && (livePreview.paceMinPerKm || livePreview.speedKmh) && (
                        <div className="flex flex-wrap items-center gap-3 text-body-s text-body">
                          {livePreview.paceMinPerKm && (
                            <span>Pace: {formatPace(livePreview.paceMinPerKm)}</span>
                          )}
                          {livePreview.speedKmh && (
                            <span>Speed: {formatSpeed(livePreview.speedKmh)}</span>
                          )}
                          <span>MET: {livePreview.metUsed}</span>
                        </div>
                      )}

                      <p className="text-caption text-body">
                        {weightContext.weightSource === "measurement" ? (
                          <>Using your latest recorded weight ({weightContext.weightKg} kg).</>
                        ) : (
                          <>
                            Estimated using {DEFAULT_WEIGHT_KG} kg default —{" "}
                            <Link
                              to={pathOf("measurements")}
                              className="font-bold text-purple-ink underline hover:no-underline"
                            >
                              log your weight in Measurements
                            </Link>{" "}
                            for personalized estimates.
                          </>
                        )}
                      </p>
                    </div>

                    <div className="pt-1">
                      <Button type="submit" icon={IconPlus} disabled={isCreating} className="w-full sm:w-auto">
                        {isCreating ? "Saving…" : "Log activity"}
                      </Button>
                    </div>
                  </form>
                </Card>

                {/* Right Card: Daily Steps */}
                <Card>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-[12px] border-2 border-ink bg-track text-body">
                        <IconShoe size={20} stroke={2} aria-hidden="true" />
                      </span>
                      <h2 className="text-h3 text-primary">Daily steps</h2>
                    </div>
                    {!isEditingGoal && (
                      <Button type="button" variant="secondary" size="s" icon={IconPencil} onClick={openGoalEditor}>
                        Edit goal
                      </Button>
                    )}
                  </div>

                  {isEditingGoal && (
                    <form
                      onSubmit={handleSaveGoalSubmit}
                      className="flex flex-col gap-3 rounded-[16px] border-2 border-field-border bg-cream/70 p-4 sm:flex-row sm:items-end"
                      noValidate
                    >
                      <Input
                        label="Daily step goal"
                        type="number"
                        min="100"
                        max="200000"
                        step="1"
                        value={goalInput}
                        onChange={(e) => setGoalInput(e.target.value)}
                        error={goalError}
                        className="flex-1"
                      />
                      <div className="flex items-center gap-2">
                        <Button type="submit" size="s" icon={IconCheck} disabled={isSavingGoal}>
                          {isSavingGoal ? "Saving…" : "Save"}
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          size="s"
                          icon={IconX}
                          disabled={isSavingGoal}
                          onClick={() => {
                            setIsEditingGoal(false);
                            setGoalError("");
                          }}
                        >
                          Cancel
                        </Button>
                      </div>
                    </form>
                  )}

                  {stepsError && <AlertBanner>{stepsError}</AlertBanner>}

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:items-end">
                    <Input
                      label="Date"
                      type="date"
                      value={stepsDate}
                      onChange={(e) => setStepsDate(e.target.value)}
                    />
                    <div className="flex flex-col gap-1 rounded-[14px] border-2 border-track bg-cream/60 px-4 py-2.5">
                      <span className="text-caption text-body">Logged for {formatReadableDate(stepsDate)}</span>
                      <span className="text-h3 text-primary">{selectedDateSteps.toLocaleString()} steps</span>
                    </div>
                  </div>

                  {/* Benchmark Progress Bar */}
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between text-caption text-body">
                      <span>Daily goal: {dailyStepGoal.toLocaleString()} steps</span>
                      <span className="font-extrabold text-primary">{stepsProgressPct}%</span>
                    </div>
                    <div
                      className="h-3.5 w-full overflow-hidden rounded-full border-2 border-ink bg-track"
                      role="progressbar"
                      aria-valuenow={Math.min(selectedDateSteps, dailyStepGoal)}
                      aria-valuemin={0}
                      aria-valuemax={dailyStepGoal}
                      aria-label="Daily steps goal progress"
                    >
                      <div
                        className="h-full bg-lime transition-all"
                        style={{ width: `${stepsProgressPct}%` }}
                      />
                    </div>
                  </div>

                  {/* 1-Tap Quick-Add Chips */}
                  <div className="flex flex-col gap-2">
                    <span className="text-label text-primary">Quick add</span>
                    <div className="flex flex-wrap gap-2">
                      {QUICK_STEP_AMOUNTS.map((amount) => (
                        <button
                          key={amount}
                          type="button"
                          disabled={isSavingSteps}
                          onClick={() => handleQuickAddSteps(amount)}
                          className="pressable rounded-full border-2 border-ink bg-canvas px-3.5 py-2 text-button-s text-primary hover:bg-lime-pale disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-purple-ink"
                        >
                          +{amount.toLocaleString()}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Direct Numeric Input */}
                  <form onSubmit={handleSaveStepsSubmit} className="flex flex-col gap-3 sm:flex-row sm:items-end" noValidate>
                    <Input
                      label="Set total steps"
                      type="number"
                      min="0"
                      max="200000"
                      step="1"
                      placeholder="e.g. 8500"
                      value={stepsInput}
                      onChange={(e) => setStepsInput(e.target.value)}
                      className="flex-1"
                    />
                    <Button type="submit" variant="secondary" size="m" disabled={isSavingSteps}>
                      {isSavingSteps ? "Saving…" : "Save steps"}
                    </Button>
                  </form>

                  {/* Recent Daily Steps (last 7 days) */}
                  <div className="flex flex-col gap-2 border-t-2 border-track pt-4">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-title text-primary">Recent daily steps</h3>
                      <span className="text-caption text-body">Last {recentSteps.length} logged days</span>
                    </div>

                    {recentSteps.length === 0 ? (
                      <p className="rounded-[14px] border-2 border-dashed border-field-border bg-cream/60 px-4 py-3 text-body-s text-body">
                        No daily step entries yet. Use quick-add or enter a step count above.
                      </p>
                    ) : (
                      <ul className="flex flex-col gap-2">
                        {recentSteps.map((entry) => {
                          const isSelected = entry.date === stepsDate;
                          return (
                            <li
                              key={entry.date}
                              className={`flex items-center justify-between gap-2 rounded-[14px] border-2 px-3.5 py-2.5 ${
                                isSelected ? "border-purple-ink bg-purple-pale/40" : "border-track bg-canvas"
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => setStepsDate(entry.date)}
                                className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left focus-visible:outline-2 focus-visible:outline-purple-ink"
                              >
                                <span className="text-body-s font-bold text-primary">
                                  {entry.date === todayISO() ? `Today (${formatReadableDate(entry.date)})` : formatReadableDate(entry.date)}
                                </span>
                                <span className="text-label text-primary">
                                  {entry.steps.toLocaleString()} steps
                                </span>
                              </button>
                              <button
                                type="button"
                                aria-label={`Delete steps for ${entry.date}`}
                                disabled={deletingStepDate === entry.date}
                                onClick={() => handleDeleteStepEntry(entry.date)}
                                className="flex size-9 shrink-0 items-center justify-center rounded-[10px] text-body hover:bg-error-bg hover:text-error disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-purple-ink"
                              >
                                <IconTrash size={16} stroke={2} aria-hidden="true" />
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                </Card>
              </div>

              {/* Bottom Section: Activity History */}
              <Card>
                <div className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="text-h3 text-primary">Activity history</h2>

                    {/* Date Range Selector */}
                    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by date range">
                      {DATE_RANGE_OPTIONS.map((opt) => {
                        const active = rangeFilter === opt.key;
                        return (
                          <button
                            key={opt.key}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setRangeFilter(opt.key)}
                            className={`rounded-full border-2 px-3.5 py-1.5 text-caption font-bold transition-colors focus-visible:outline-2 focus-visible:outline-purple-ink ${
                              active
                                ? "border-ink bg-ink text-white"
                                : "border-field-border bg-canvas text-body hover:bg-track/60"
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Type Filter Pills */}
                  <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by activity type">
                    <button
                      type="button"
                      aria-pressed={typeFilter === "all"}
                      onClick={() => setTypeFilter("all")}
                      className={`rounded-full border-2 px-3.5 py-1.5 text-caption font-bold transition-colors focus-visible:outline-2 focus-visible:outline-purple-ink ${
                        typeFilter === "all"
                          ? "border-ink bg-lime text-primary"
                          : "border-field-border bg-canvas text-body hover:bg-track/60"
                      }`}
                    >
                      All
                    </button>
                    {ACTIVITY_TYPES.map((typeKey) => {
                      const meta = ACTIVITY_TYPE_META[typeKey];
                      const active = typeFilter === typeKey;
                      return (
                        <button
                          key={typeKey}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setTypeFilter(typeKey)}
                          className={`rounded-full border-2 px-3.5 py-1.5 text-caption font-bold transition-colors focus-visible:outline-2 focus-visible:outline-purple-ink ${
                            active
                              ? "border-ink bg-lime text-primary"
                              : "border-field-border bg-canvas text-body hover:bg-track/60"
                          }`}
                        >
                          {meta.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {historyError && <AlertBanner>{historyError}</AlertBanner>}

                {activities.length === 0 ? (
                  <div className="flex flex-col items-start gap-2 rounded-[16px] border-2 border-dashed border-field-border bg-cream/60 p-6">
                    <p className="text-body-m font-bold text-primary">
                      {typeFilter !== "all" || rangeFilter !== "all"
                        ? "No activities match these filters."
                        : "No activities logged yet."}
                    </p>
                    <p className="text-body-s text-body">
                      {typeFilter !== "all" || rangeFilter !== "all"
                        ? "Try switching back to All types or All time to see your full history."
                        : "Use the Log activity form above to record your first walk, run, or ride."}
                    </p>
                    {(typeFilter !== "all" || rangeFilter !== "all") && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="s"
                        onClick={() => {
                          setTypeFilter("all");
                          setRangeFilter("all");
                        }}
                      >
                        Clear filters
                      </Button>
                    )}
                  </div>
                ) : (
                  <ul className="flex flex-col gap-3">
                    {activities.map((activity) => {
                      const meta = ACTIVITY_TYPE_META[activity.type] ?? ACTIVITY_TYPE_META.other;
                      const Icon = meta.icon;
                      const isEditing = editingId === activity.id;
                      const isConfirmingDelete = confirmDeleteId === activity.id;
                      const paceText = formatPace(activity.paceMinPerKm);
                      const speedText = formatSpeed(activity.speedKmh);

                      return (
                        <li
                          key={activity.id}
                          className="flex flex-col gap-3 rounded-[16px] border-2 border-track bg-canvas p-4"
                        >
                          {isEditing && editDraft ? (
                            <div className="flex flex-col gap-4">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-title text-primary">Edit activity</span>
                                {editPreview && (
                                  <Pill colour="orange">
                                    ~{editPreview.estimatedCalories.toLocaleString()} kcal · Estimate
                                  </Pill>
                                )}
                              </div>

                              {editSubmitError && <AlertBanner>{editSubmitError}</AlertBanner>}

                              <TypeSelector
                                value={editDraft.type}
                                onChange={(nextType) => setEditDraft((prev) => ({ ...prev, type: nextType }))}
                                labelPrefix="Edit"
                              />

                              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                                <Input
                                  label="Date"
                                  type="date"
                                  value={editDraft.date}
                                  onChange={(e) => setEditDraft((prev) => ({ ...prev, date: e.target.value }))}
                                  error={editErrors.date}
                                />
                                <Input
                                  label="Duration (min)"
                                  type="number"
                                  min="0.01"
                                  max="1440"
                                  step="any"
                                  helper={
                                    editDraft.durationMinutes !== "" &&
                                    Number.isFinite(Number(editDraft.durationMinutes)) &&
                                    Number(editDraft.durationMinutes) > 0 &&
                                    !Number.isInteger(Number(editDraft.durationMinutes))
                                      ? `Exact time: ${formatDuration(editDraft.durationMinutes)}`
                                      : undefined
                                  }
                                  value={editDraft.durationMinutes}
                                  onChange={(e) =>
                                    setEditDraft((prev) => ({ ...prev, durationMinutes: e.target.value }))
                                  }
                                  error={editErrors.durationMinutes}
                                />
                                <Input
                                  label="Distance (km)"
                                  type="number"
                                  min="0"
                                  max="1000"
                                  step="0.01"
                                  value={editDraft.distanceKm}
                                  onChange={(e) => setEditDraft((prev) => ({ ...prev, distanceKm: e.target.value }))}
                                  error={editErrors.distanceKm}
                                />
                                <Input
                                  label="Notes"
                                  type="text"
                                  maxLength={300}
                                  value={editDraft.notes}
                                  onChange={(e) => setEditDraft((prev) => ({ ...prev, notes: e.target.value }))}
                                  error={editErrors.notes}
                                />
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                <Button
                                  type="button"
                                  size="s"
                                  icon={IconCheck}
                                  disabled={isSavingEdit}
                                  onClick={() => handleSaveEdit(activity.id)}
                                >
                                  {isSavingEdit ? "Saving…" : "Save changes"}
                                </Button>
                                <Button
                                  type="button"
                                  variant="secondary"
                                  size="s"
                                  icon={IconX}
                                  disabled={isSavingEdit}
                                  onClick={cancelEditing}
                                >
                                  Cancel
                                </Button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                              <div className="flex min-w-0 items-start gap-3">
                                <span className="flex size-10 shrink-0 items-center justify-center rounded-[12px] border-2 border-ink bg-cream text-primary">
                                  <Icon size={20} stroke={2} aria-hidden="true" />
                                </span>

                                <div className="flex min-w-0 flex-col gap-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <Pill colour={meta.colour}>{meta.label}</Pill>
                                    <span className="text-body-s font-bold text-primary">
                                      {formatReadableDate(activity.date)}
                                    </span>
                                  </div>

                                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-body-s text-body">
                                    <span>{formatDuration(activity.durationMinutes)}</span>
                                    {activity.distanceKm !== null && activity.distanceKm !== undefined && (
                                      <span>· {formatDistance(activity.distanceKm)}</span>
                                    )}
                                    {paceText && <span>· {paceText}</span>}
                                    {speedText && <span>· {speedText}</span>}
                                  </div>

                                  {activity.notes && (
                                    <p className="text-body-s text-body">{activity.notes}</p>
                                  )}
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
                                <Pill colour="orange" icon={IconFlame}>
                                  {formatCaloriesEst(activity.estimatedCalories)}
                                </Pill>

                                {isConfirmingDelete ? (
                                  <div className="flex items-center gap-2">
                                    <Button
                                      type="button"
                                      variant="dark"
                                      size="s"
                                      disabled={isDeletingId === activity.id}
                                      onClick={() => handleConfirmDelete(activity.id)}
                                    >
                                      {isDeletingId === activity.id ? "Deleting…" : "Confirm delete"}
                                    </Button>
                                    <Button
                                      type="button"
                                      variant="secondary"
                                      size="s"
                                      disabled={isDeletingId === activity.id}
                                      onClick={() => setConfirmDeleteId(null)}
                                    >
                                      Cancel
                                    </Button>
                                  </div>
                                ) : (
                                  <div className="flex items-center gap-1.5">
                                    <Button
                                      type="button"
                                      variant="secondary"
                                      size="s"
                                      icon={IconPencil}
                                      onClick={() => startEditing(activity)}
                                    >
                                      Edit
                                    </Button>
                                    <Button
                                      type="button"
                                      variant="secondary"
                                      size="s"
                                      icon={IconTrash}
                                      onClick={() => {
                                        cancelEditing();
                                        setConfirmDeleteId(activity.id);
                                      }}
                                    >
                                      Delete
                                    </Button>
                                  </div>
                                )}
                              </div>
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </Card>
            </>
          )}
        </div>
      </PageContainer>
    </div>
  );
}
