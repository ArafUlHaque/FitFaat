import { useState } from "react";
import {
  IconBarbell,
  IconCalendar,
  IconCheck,
  IconChevronLeft,
  IconChevronRight,
  IconDiamond,
  IconListCheck,
  IconLock,
  IconNotebook,
  IconPrinter,
  IconRulerMeasure,
  IconWalk,
  IconX,
} from "@tabler/icons-react";
import AlertBanner from "@/components/AlertBanner.jsx";
import Button from "@/components/Button.jsx";
import FeatureHeader from "@/components/FeatureHeader.jsx";
import PageContainer from "@/components/PageContainer.jsx";
import Pill from "@/components/Pill.jsx";
import Skeleton from "@/components/Skeleton.jsx";
import { featurePage, groupNavPills, pathOf, PREMIUM_PAGE } from "@/app/navigation.js";
import { useAuth } from "@/features/auth/useAuth.js";
import { useApiData } from "@/hooks/useApiData.js";
import { getWeeklyReview, respondToSuggestion } from "./weeklyReviewService.js";
import { formatDistance, formatDuration } from "@/features/activity/activityFormat.js";
import {
  addDaysISO,
  currentWeekMondayISO,
  EFFORT_LABELS,
  formatKg,
  formatMinutes,
  formatSignedDelta,
  formatWeekRange,
  PACE_STATUS_META,
  SUGGESTION_CATEGORY_META,
} from "./weeklyReviewFormat.js";

const WEEKLY_REVIEW_PAGE = featurePage("weeklyReview");

const EFFORT_BUCKET_COLOURS = {
  easy: { bar: "bg-lime", dot: "bg-lime" },
  good: { bar: "bg-yellow", dot: "bg-yellow" },
  hard: { bar: "bg-orange", dot: "bg-orange" },
};

function ReviewCard({ className = "", children }) {
  return (
    <section
      className={`chunky break-inside-avoid flex flex-col gap-4 rounded-[20px] border-ink bg-canvas p-6 [print-color-adjust:exact] ${className}`}
    >
      {children}
    </section>
  );
}

function PillarHeader({ icon: Icon, iconBg, iconInk, title, badge }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-3">
        <span className={`flex size-10 shrink-0 items-center justify-center rounded-[12px] border-2 border-ink ${iconBg} ${iconInk}`}>
          <Icon size={20} stroke={2} aria-hidden="true" />
        </span>
        <h2 className="text-h3 text-primary">{title}</h2>
      </div>
      {badge}
    </div>
  );
}

function DeltaPill({ value, unit = "", suffix = "vs last week" }) {
  if (value === null || value === undefined) return null;
  const formatted = formatSignedDelta(value, unit);
  const colour = value > 0 ? "lime" : value < 0 ? "orange" : "neutral";
  return (
    <Pill colour={colour}>
      {formatted} {suffix}
    </Pill>
  );
}

function StatBox({ label, value, delta }) {
  return (
    <div className="flex flex-col gap-1.5 rounded-[16px] border-2 border-track bg-canvas px-4 py-3.5">
      <p className="text-caption text-body">{label}</p>
      <p className="text-h3 text-primary">{value}</p>
      {delta && <div className="pt-0.5">{delta}</div>}
    </div>
  );
}

function ConsistencyStrip({ dailyBreakdown }) {
  if (!Array.isArray(dailyBreakdown) || dailyBreakdown.length === 0) return null;

  return (
    <div className="flex flex-col gap-2">
      <p className="text-caption text-body">Mon–Sun consistency</p>
      <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
        {dailyBreakdown.map((entry) => {
          const isActive = entry.completedCount > 0;
          const sessionWord = entry.completedCount === 1 ? "session" : "sessions";
          return (
            <div
              key={entry.date}
              title={`${entry.date} · ${entry.completedCount} ${sessionWord}`}
              className={`flex items-center justify-center gap-1 rounded-full border-2 px-1.5 py-1.5 text-caption [print-color-adjust:exact] ${
                isActive
                  ? "border-ink bg-orange font-extrabold text-primary"
                  : "border-field-border bg-canvas text-body"
              }`}
            >
              <span>{entry.day}</span>
              {entry.completedCount > 1 && (
                <span className="rounded-full bg-canvas/90 px-1.5 py-0.5 text-[11px] leading-none font-extrabold text-primary">
                  {entry.completedCount}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function EffortSplitBar({ effortBreakdown, hasWorkouts }) {
  if (!effortBreakdown || effortBreakdown.totalLogged === 0) {
    if (!hasWorkouts) return null;
    return <p className="text-caption text-body">No effort ratings logged this week</p>;
  }

  return (
    <div className="flex flex-col gap-2">
      <p className="text-caption text-body">Effort split</p>

      <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-track [print-color-adjust:exact]">
        {effortBreakdown.buckets
          .filter((bucket) => bucket.count > 0)
          .map((bucket) => {
            const key = bucket.label.toLowerCase();
            const colour = EFFORT_BUCKET_COLOURS[key]?.bar ?? "bg-track";
            const widthPercent = (bucket.count / effortBreakdown.totalLogged) * 100;
            return (
              <div
                key={bucket.label}
                className={`h-full ${colour}`}
                style={{ width: `${widthPercent}%` }}
                title={`${bucket.label}: ${bucket.percentage}% (${bucket.count})`}
              />
            );
          })}
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-body">
        {effortBreakdown.buckets.map((bucket) => {
          const key = bucket.label.toLowerCase();
          const dotColour = EFFORT_BUCKET_COLOURS[key]?.dot ?? "bg-track";
          return (
            <span key={bucket.label} className="inline-flex items-center gap-1.5">
              <span
                className={`size-2.5 shrink-0 rounded-full border border-ink [print-color-adjust:exact] ${dotColour}`}
                aria-hidden="true"
              />
              <span>
                {bucket.label} {bucket.percentage}%
              </span>
            </span>
          );
        })}
      </div>
    </div>
  );
}

function WorkoutsPillar({ workouts }) {
  const hasWorkouts = workouts.completedCount > 0;
  const hasPlanned = workouts.plannedCount !== null && workouts.plannedCount > 0;

  return (
    <ReviewCard>
      <PillarHeader
        icon={IconNotebook}
        iconBg="bg-orange-pale"
        iconInk="text-orange-ink"
        title="Workouts"
        badge={
          hasWorkouts && workouts.deltas ? (
            <DeltaPill value={workouts.deltas.completedCount} suffix="sessions vs last week" />
          ) : null
        }
      />

      {!hasWorkouts ? (
        <div className="flex flex-1 flex-col items-start justify-center gap-3 rounded-[16px] border-2 border-dashed border-field-border bg-cream/60 p-5">
          <p className="text-body-m text-body">
            No completed workouts logged for this week.
            {hasPlanned ? ` (0 of ${workouts.plannedCount} planned sessions)` : ""}
          </p>
          <Button to={pathOf("workouts")} variant="secondary" size="s" className="print:hidden">
            Go to workouts
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <StatBox
              label="Completed"
              value={`${workouts.completedCount} ${workouts.completedCount === 1 ? "session" : "sessions"}`}
              delta={
                workouts.deltas ? (
                  <DeltaPill value={workouts.deltas.completedCount} />
                ) : null
              }
            />
            <StatBox
              label="Total sets"
              value={workouts.totalSets.toLocaleString()}
              delta={
                workouts.deltas ? (
                  <DeltaPill value={workouts.deltas.totalSets} />
                ) : null
              }
            />
            <StatBox
              label="Duration"
              value={formatMinutes(workouts.totalDurationMinutes)}
              delta={
                workouts.deltas?.totalDurationMinutes !== null &&
                workouts.deltas?.totalDurationMinutes !== undefined ? (
                  <DeltaPill value={workouts.deltas.totalDurationMinutes} unit="min" />
                ) : null
              }
            />
          </div>

          {hasPlanned && (
            <div className="flex flex-col gap-2 rounded-[16px] border-2 border-track bg-cream/60 px-4 py-3.5 [print-color-adjust:exact]">
              <div className="flex items-center justify-between gap-2 text-label text-primary">
                <span>Programme plan progress</span>
                <span>
                  {workouts.completedCount} of {workouts.plannedCount} planned
                  {workouts.completionRatePercent !== null ? ` (${workouts.completionRatePercent}%)` : ""}
                </span>
              </div>
              <div className="h-3 w-full overflow-hidden rounded-full bg-track">
                <div
                  className="h-full rounded-full bg-orange transition-all"
                  style={{ width: `${Math.min(workouts.completionRatePercent ?? 0, 100)}%` }}
                />
              </div>
            </div>
          )}
        </div>
      )}

      {(Array.isArray(workouts.dailyBreakdown) || workouts.effortBreakdown) && (
        <div className="flex flex-col gap-3 border-t-2 border-track pt-3">
          <ConsistencyStrip dailyBreakdown={workouts.dailyBreakdown} />
          <EffortSplitBar effortBreakdown={workouts.effortBreakdown} hasWorkouts={hasWorkouts} />
        </div>
      )}
    </ReviewCard>
  );
}

function ExercisePerformancePillar({ exercises }) {
  return (
    <ReviewCard>
      <PillarHeader
        icon={IconBarbell}
        iconBg="bg-lime-pale"
        iconInk="text-lime-ink"
        title="Exercise performance"
        badge={
          exercises.length > 0 ? (
            <Pill colour="lime">
              {exercises.length} {exercises.length === 1 ? "exercise" : "exercises"}
            </Pill>
          ) : null
        }
      />

      {exercises.length === 0 ? (
        <div className="flex flex-1 flex-col items-start justify-center gap-2 rounded-[16px] border-2 border-dashed border-field-border bg-cream/60 p-5">
          <p className="text-body-m text-body">No logged exercises recorded for this week.</p>
        </div>
      ) : (
        <ul className="flex max-h-[380px] flex-col gap-3 overflow-y-auto pr-1 print:max-h-none print:overflow-visible">
          {exercises.map((ex) => (
            <li
              key={ex.exerciseId}
              className="flex flex-col gap-2.5 rounded-[16px] border-2 border-track bg-canvas p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-title text-primary">{ex.name}</h3>
                  <p className="text-body-s text-body">
                    {ex.sessionCount} {ex.sessionCount === 1 ? "session" : "sessions"} · {ex.totalSets}{" "}
                    {ex.totalSets === 1 ? "set" : "sets"}
                  </p>
                </div>
                {ex.deltas && (
                  <Pill colour={ex.deltas.volumeDeltaKg >= 0 ? "lime" : "orange"}>
                    {formatSignedDelta(ex.deltas.volumeDeltaKg, "kg")}
                    {ex.deltas.volumeDeltaPercent !== null
                      ? ` (${formatSignedDelta(ex.deltas.volumeDeltaPercent, "%")})`
                      : ""}{" "}
                    vol
                  </Pill>
                )}
              </div>

              <div className="flex flex-wrap gap-x-5 gap-y-1 text-body-s text-body">
                <span>
                  Volume: <strong className="font-bold text-primary">{formatKg(ex.totalVolumeKg)}</strong>
                </span>
                {ex.maxWeightKg !== null && (
                  <span>
                    Max weight: <strong className="font-bold text-primary">{formatKg(ex.maxWeightKg)}</strong>
                    {ex.deltas?.maxWeightDeltaKg !== null && ex.deltas?.maxWeightDeltaKg !== undefined && ex.deltas.maxWeightDeltaKg !== 0
                      ? ` (${formatSignedDelta(ex.deltas.maxWeightDeltaKg, "kg")})`
                      : ""}
                  </span>
                )}
                {ex.bestSet && (
                  <span>
                    Best set:{" "}
                    <strong className="font-bold text-primary">
                      {ex.bestSet.weightKg} kg × {ex.bestSet.reps}
                    </strong>
                  </span>
                )}
                {ex.avgEffortScore !== null && (
                  <span>
                    Avg effort:{" "}
                    <strong className="font-bold text-primary">
                      {EFFORT_LABELS[ex.avgEffortLabel] ?? ex.avgEffortLabel} ({ex.avgEffortScore}/3)
                    </strong>
                  </span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </ReviewCard>
  );
}

function ActivityPillar({ activity }) {
  const stepsDelta =
    activity && activity.previousWeek?.totalSteps > 0
      ? activity.totalSteps - activity.previousWeek.totalSteps
      : null;

  return (
    <ReviewCard>
      <PillarHeader
        icon={IconWalk}
        iconBg="bg-track"
        iconInk="text-body"
        title="Activity"
      />

      {!activity ? (
        <div className="flex flex-1 flex-col items-start justify-center gap-2 rounded-[16px] border-2 border-dashed border-field-border bg-cream/60 p-5">
          <p className="text-body-m text-body">No activity logs recorded for this week.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {typeof activity.totalSteps === "number" && (
            <StatBox
              label="Steps"
              value={activity.totalSteps.toLocaleString()}
              delta={stepsDelta !== null ? <DeltaPill value={stepsDelta} unit="steps" /> : null}
            />
          )}
          {typeof activity.activeMinutes === "number" && (
            <StatBox label="Active time" value={formatDuration(activity.activeMinutes)} />
          )}
          {typeof activity.totalDistanceKm === "number" && (
            <StatBox
              label="Distance"
              value={formatDistance(activity.totalDistanceKm)}
            />
          )}
          {typeof activity.totalEstimatedCalories === "number" && (
            <StatBox
              label="Est. calories"
              value={`~${activity.totalEstimatedCalories.toLocaleString()} kcal`}
            />
          )}
        </div>
      )}
    </ReviewCard>
  );
}

function GoalsPillar({ goals }) {
  const paceMeta = goals ? (PACE_STATUS_META[goals.paceStatus] ?? PACE_STATUS_META.insufficient_data) : null;

  return (
    <ReviewCard>
      <PillarHeader
        icon={IconRulerMeasure}
        iconBg="bg-pink-pale"
        iconInk="text-pink-ink"
        title="Goals"
        badge={paceMeta ? <Pill colour={paceMeta.colour}>{paceMeta.label}</Pill> : null}
      />

      {!goals ? (
        <div className="flex flex-1 flex-col items-start justify-center gap-3 rounded-[16px] border-2 border-dashed border-field-border bg-cream/60 p-5">
          <p className="text-body-m text-body">
            No active weight goal set. Set a goal to track your weekly pace and remaining target.
          </p>
          <Button to={pathOf("measurements")} variant="secondary" size="s" className="print:hidden">
            Set a goal
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <StatBox label={`Target (${goals.goalType})`} value={formatKg(goals.targetWeightKg)} />
            <StatBox
              label="Weekly change"
              value={
                goals.weeklyWeightDeltaKg !== null
                  ? formatSignedDelta(goals.weeklyWeightDeltaKg, "kg")
                  : "Needs 2+ weigh-ins"
              }
            />
            <StatBox
              label="Remaining"
              value={goals.remainingWeightKg !== null ? formatKg(goals.remainingWeightKg) : "–"}
            />
          </div>

          {goals.progressPercent !== null && (
            <div className="flex flex-col gap-2 rounded-[16px] border-2 border-track bg-cream/60 px-4 py-3.5">
              <div className="flex items-center justify-between gap-2 text-label text-primary">
                <span>
                  Goal progress ({formatKg(goals.startWeightKg)} → {formatKg(goals.targetWeightKg)})
                </span>
                <span>{goals.progressPercent}%</span>
              </div>
              <div className="h-3 w-full overflow-hidden rounded-full bg-track">
                <div
                  className="h-full rounded-full bg-pink transition-all"
                  style={{ width: `${Math.min(Math.max(goals.progressPercent, 0), 100)}%` }}
                />
              </div>
              {goals.currentWeightKg !== null && (
                <p className="text-body-s text-body">
                  Latest recorded weight: <strong className="font-bold text-primary">{formatKg(goals.currentWeightKg)}</strong>
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </ReviewCard>
  );
}

function NextWeekFocusPanel({ acceptedSuggestions, weekStart, onToggleComplete, togglingKey }) {
  if (acceptedSuggestions.length === 0) return null;

  const completedCount = acceptedSuggestions.filter((item) => Boolean(item.completed)).length;

  return (
    <div className="chunky break-inside-avoid flex flex-col gap-4 rounded-[20px] border-ink bg-teal-pale/60 p-6 [print-color-adjust:exact]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-[12px] border-2 border-ink bg-canvas text-teal-ink">
            <IconListCheck size={18} stroke={2} aria-hidden="true" />
          </span>
          <h3 className="text-h3 text-primary">Next week focus</h3>
        </div>
        <Pill colour="teal">
          {completedCount} / {acceptedSuggestions.length} completed
        </Pill>
      </div>

      <ul className="flex flex-col gap-3">
        {acceptedSuggestions.map((suggestion) => {
          const isCompleted = Boolean(suggestion.completed);
          const isBusy = togglingKey === suggestion.ruleKey;

          return (
            <li
              key={suggestion.ruleKey}
              className="rounded-[16px] border-2 border-ink bg-canvas px-4 py-3"
            >
              <label className="flex min-h-[44px] cursor-pointer items-center gap-3">
                <input
                  type="checkbox"
                  checked={isCompleted}
                  disabled={isBusy}
                  onChange={() => onToggleComplete(suggestion.ruleKey, weekStart, !isCompleted)}
                  className="size-5 shrink-0 cursor-pointer rounded border-2 border-ink accent-teal-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-ink disabled:cursor-not-allowed disabled:opacity-50"
                />
                <span className={`text-title text-primary ${isCompleted ? "line-through opacity-70" : ""}`}>
                  {suggestion.title}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function SuggestionsSection({
  isPremium,
  suggestions,
  weekStart,
  onRespond,
  onToggleComplete,
  submittingKey,
  togglingKey,
  actionError,
}) {
  const acceptedSuggestions = isPremium
    ? suggestions.filter((item) => item.status === "accepted")
    : [];

  return (
    <section aria-labelledby="weekly-suggestions-heading" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <IconDiamond size={24} stroke={2} className="text-teal-ink" aria-hidden="true" />
          <h2 id="weekly-suggestions-heading" className="text-h2 text-primary">
            Personalized suggestions
          </h2>
        </div>
        {isPremium && (
          <Pill colour="teal" icon={IconDiamond} className="[print-color-adjust:exact]">
            FitFaat Premium
          </Pill>
        )}
      </div>

      {actionError && <AlertBanner>{actionError}</AlertBanner>}

      {isPremium && (
        <NextWeekFocusPanel
          acceptedSuggestions={acceptedSuggestions}
          weekStart={weekStart}
          onToggleComplete={onToggleComplete}
          togglingKey={togglingKey}
        />
      )}

      {!isPremium ? (
        <div className="chunky flex flex-col items-start justify-between gap-5 rounded-[20px] border-ink bg-teal-pale p-6 sm:flex-row sm:items-center print:hidden">
          <div className="flex flex-col gap-1.5">
            <h3 className="text-h3 text-primary">Unlock data-backed weekly coaching suggestions</h3>
            <p className="max-w-2xl text-body-m text-body">
              Get personalized overload, recovery, consistency, and goal-pace recommendations tailored to your recorded
              workouts and measurements on FitFaat Premium.
            </p>
          </div>
          <Button to={PREMIUM_PAGE.path} variant="premium" icon={IconDiamond}>
            Go premium
          </Button>
        </div>
      ) : suggestions.length === 0 ? (
        <ReviewCard>
          <p className="text-body-m text-body">No new suggestions triggered for this week.</p>
        </ReviewCard>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {suggestions.map((suggestion) => {
            const catMeta = SUGGESTION_CATEGORY_META[suggestion.category] ?? {
              label: suggestion.category,
              colour: "neutral",
            };
            const isBusy = submittingKey === suggestion.ruleKey;
            const isPending = suggestion.status === "pending";
            const isAccepted = suggestion.status === "accepted";
            const isDismissed = suggestion.status === "dismissed";

            return (
              <article
                key={suggestion.ruleKey}
                className="chunky break-inside-avoid flex flex-col justify-between gap-4 rounded-[20px] border-ink bg-canvas p-6 [print-color-adjust:exact]"
              >
                <div className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Pill colour={catMeta.colour}>{catMeta.label}</Pill>
                    {isAccepted && (
                      <Pill colour="lime" icon={IconCheck}>
                        Accepted
                      </Pill>
                    )}
                    {isDismissed && (
                      <Pill colour="neutral" icon={IconX}>
                        Dismissed
                      </Pill>
                    )}
                  </div>
                  <h3 className="text-h3 text-primary">{suggestion.title}</h3>
                  <p className="text-body-m text-body">{suggestion.explanation}</p>
                </div>

                {isPending && (
                  <div className="flex flex-wrap items-center gap-3 border-t-2 border-track pt-4 print:hidden">
                    <Button
                      variant="secondary"
                      size="s"
                      icon={IconCheck}
                      disabled={isBusy}
                      onClick={() => onRespond(suggestion.ruleKey, weekStart, "accepted")}
                    >
                      {isBusy ? "Saving…" : "Accept"}
                    </Button>
                    <Button
                      variant="secondary"
                      size="s"
                      icon={IconX}
                      disabled={isBusy}
                      onClick={() => onRespond(suggestion.ruleKey, weekStart, "dismissed")}
                    >
                      Dismiss
                    </Button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

function WeeklyReviewLoading() {
  return (
    <div className="flex flex-col gap-8" aria-busy="true" aria-label="Loading weekly review">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Skeleton className="h-[240px]" />
        <Skeleton className="h-[240px]" />
        <Skeleton className="h-[200px]" />
        <Skeleton className="h-[200px]" />
      </div>
      <Skeleton className="h-[180px]" />
    </div>
  );
}

export default function WeeklyReviewPage() {
  const { user, signOut } = useAuth();
  const [weekStart, setWeekStart] = useState(() => currentWeekMondayISO());
  const [submittingKey, setSubmittingKey] = useState(null);
  const [togglingKey, setTogglingKey] = useState(null);
  const [actionError, setActionError] = useState("");

  const { data, error, isLoading, reload, setData } = useApiData(
    (signal) => getWeeklyReview(weekStart, { signal }),
    [weekStart],
  );

  const currentMonday = currentWeekMondayISO();
  const displayedWeekStart = data?.weekRange?.start ?? weekStart;
  const displayedWeekEnd = data?.weekRange?.end ?? addDaysISO(displayedWeekStart, 6);
  const isCurrentWeek = displayedWeekStart >= currentMonday;
  const formattedRange = formatWeekRange(displayedWeekStart, displayedWeekEnd);
  const generatedDateLabel = new Date().toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });

  function handlePrevWeek() {
    setActionError("");
    setWeekStart(addDaysISO(displayedWeekStart, -7));
  }

  function handleNextWeek() {
    if (isCurrentWeek) return;
    setActionError("");
    setWeekStart(addDaysISO(displayedWeekStart, 7));
  }

  async function handleRespondToSuggestion(ruleKey, targetWeekStart, status) {
    setSubmittingKey(ruleKey);
    setActionError("");
    try {
      const res = await respondToSuggestion(ruleKey, { weekStart: targetWeekStart, status });
      const saved = res?.response;
      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          suggestions: prev.suggestions.map((item) =>
            item.ruleKey === ruleKey
              ? {
                  ...item,
                  status: saved?.status ?? status,
                  completed:
                    saved?.completed !== undefined
                      ? Boolean(saved.completed)
                      : status === "dismissed"
                        ? false
                        : Boolean(item.completed),
                }
              : item,
          ),
        };
      });
    } catch (err) {
      setActionError(err?.message || "Could not save your response. Please try again.");
    } finally {
      setSubmittingKey(null);
    }
  }

  async function handleToggleSuggestionComplete(ruleKey, targetWeekStart, completed) {
    setTogglingKey(ruleKey);
    setActionError("");
    try {
      const res = await respondToSuggestion(ruleKey, { weekStart: targetWeekStart, completed });
      const saved = res?.response;
      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          suggestions: prev.suggestions.map((item) =>
            item.ruleKey === ruleKey
              ? { ...item, completed: saved?.completed !== undefined ? Boolean(saved.completed) : completed }
              : item,
          ),
        };
      });
    } catch (err) {
      setActionError(err?.message || "Could not update checklist item. Please try again.");
    } finally {
      setTogglingKey(null);
    }
  }

  return (
    <div className="min-h-dvh print:min-h-0 print:bg-white">
      <title>{`${WEEKLY_REVIEW_PAGE.title} · FitFaat`}</title>

      <div className="print:hidden">
        <FeatureHeader
          group={WEEKLY_REVIEW_PAGE.group.label}
          page={WEEKLY_REVIEW_PAGE.title}
          pages={groupNavPills(WEEKLY_REVIEW_PAGE.group)}
          user={user}
          onSignOut={signOut}
        />
      </div>

      <PageContainer as="main" className="flex flex-col gap-8 pt-8 pb-16 print:gap-6 print:pt-4 print:pb-4">
        <header className="hidden border-b-2 border-ink pb-4 print:block">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h1 className="text-h2 text-primary">FitFaat — Weekly Coaching Summary</h1>
            <span className="text-body-s text-body">Generated {generatedDateLabel}</span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-body-s text-body">
            <span>
              Week: <strong className="font-bold text-primary">{formattedRange}</strong>
            </span>
            {(user?.name || user?.email) && (
              <span>
                Member:{" "}
                <strong className="font-bold text-primary">
                  {user?.name && user?.email ? `${user.name} (${user.email})` : user.name || user.email}
                </strong>
              </span>
            )}
          </div>
        </header>

        <div className="flex flex-col justify-between gap-5 border-b-2 border-track pb-6 lg:flex-row lg:items-end print:hidden">
          <div className="flex flex-col gap-2">
            <h1 className="text-h2 text-primary md:text-h1">Weekly review</h1>
            <p className="max-w-2xl text-body-m text-body">
              Compare your workouts, exercise performance, activity, and goal progress week over week.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 print:hidden">
            <Button
              variant="secondary"
              size="s"
              icon={IconChevronLeft}
              onClick={handlePrevWeek}
              disabled={isLoading}
            >
              Previous week
            </Button>
            <div className="flex items-center gap-2 rounded-[14px] border-2 border-ink bg-canvas px-4 py-2.5 text-label text-primary">
              <IconCalendar size={18} stroke={2} className="shrink-0 text-body" aria-hidden="true" />
              <span>{formattedRange}</span>
            </div>
            <Button
              variant="secondary"
              size="s"
              onClick={handleNextWeek}
              disabled={isCurrentWeek || isLoading}
            >
              Next week
              <IconChevronRight size={18} stroke={2} aria-hidden="true" />
            </Button>

            {data &&
              (data.isPremium ? (
                <Button variant="premium" size="s" icon={IconPrinter} onClick={() => window.print()}>
                  Export PDF
                </Button>
              ) : (
                <Button
                  to={PREMIUM_PAGE.path}
                  variant="secondary"
                  size="s"
                  icon={IconLock}
                  title="Upgrade to FitFaat Premium to export a PDF coaching summary"
                >
                  Export PDF (Premium)
                </Button>
              ))}
          </div>
        </div>

        {error && (
          <AlertBanner
            action={
              <Button variant="secondary" size="s" onClick={reload}>
                Try again
              </Button>
            }
          >
            {error.message}
          </AlertBanner>
        )}

        {isLoading && <WeeklyReviewLoading />}

        {!isLoading && !error && data && (
          <>
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <WorkoutsPillar workouts={data.comparison.workouts} />
              <ExercisePerformancePillar exercises={data.comparison.exercises} />
              <ActivityPillar activity={data.comparison.activity} />
              <GoalsPillar goals={data.comparison.goals} />
            </div>

            <SuggestionsSection
              isPremium={data.isPremium}
              suggestions={data.suggestions}
              weekStart={displayedWeekStart}
              onRespond={handleRespondToSuggestion}
              onToggleComplete={handleToggleSuggestionComplete}
              submittingKey={submittingKey}
              togglingKey={togglingKey}
              actionError={actionError}
            />
          </>
        )}
      </PageContainer>
    </div>
  );
}
