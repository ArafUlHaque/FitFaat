import { useState } from "react";
import {
  IconBarbell,
  IconCalendar,
  IconChartLine,
  IconCheck,
  IconChevronLeft,
  IconChevronRight,
  IconDiamond,
  IconNotebook,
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
import { getWeeklyReview, respondToSuggestion } from "@/services/weeklyReviewService.js";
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

function ReviewCard({ className = "", children }) {
  return (
    <section className={`chunky flex flex-col gap-4 rounded-[20px] border-ink bg-canvas p-6 ${className}`}>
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
          <Button to={pathOf("workouts")} variant="secondary" size="s">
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
            <div className="flex flex-col gap-2 rounded-[16px] border-2 border-track bg-cream/60 px-4 py-3.5">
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
        <ul className="flex max-h-[380px] flex-col gap-3 overflow-y-auto pr-1">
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
            <StatBox label="Total steps" value={activity.totalSteps.toLocaleString()} />
          )}
          {typeof activity.activeMinutes === "number" && (
            <StatBox label="Active minutes" value={formatMinutes(activity.activeMinutes)} />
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
          <Button to={pathOf("measurements")} variant="secondary" size="s">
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

function SuggestionsSection({ isPremium, suggestions, weekStart, onRespond, submittingKey, actionError }) {
  return (
    <section aria-labelledby="weekly-suggestions-heading" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <IconDiamond size={24} stroke={2} className="text-teal-ink" aria-hidden="true" />
          <h2 id="weekly-suggestions-heading" className="text-h2 text-primary">
            Personalized suggestions
          </h2>
        </div>
        {isPremium && <Pill colour="teal" icon={IconDiamond}>FitFaat Premium</Pill>}
      </div>

      {actionError && <AlertBanner>{actionError}</AlertBanner>}

      {!isPremium ? (
        <div className="chunky flex flex-col items-start justify-between gap-5 rounded-[20px] border-ink bg-teal-pale p-6 sm:flex-row sm:items-center">
          <div className="flex flex-col gap-1.5">
            <Pill colour="teal" icon={IconDiamond} className="w-fit bg-canvas">
              Premium feature
            </Pill>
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
            const isAccepted = suggestion.status === "accepted";
            const isDismissed = suggestion.status === "dismissed";

            return (
              <article
                key={suggestion.ruleKey}
                className="chunky flex flex-col justify-between gap-4 rounded-[20px] border-ink bg-canvas p-6"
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

                <div className="flex flex-wrap items-center gap-3 border-t-2 border-track pt-4">
                  <Button
                    variant={isAccepted ? "primary" : "secondary"}
                    size="s"
                    icon={IconCheck}
                    disabled={isBusy || isAccepted}
                    onClick={() => onRespond(suggestion.ruleKey, weekStart, "accepted")}
                  >
                    {isAccepted ? "Accepted" : isBusy ? "Saving…" : "Accept"}
                  </Button>
                  <Button
                    variant="secondary"
                    size="s"
                    icon={IconX}
                    disabled={isBusy || isDismissed}
                    onClick={() => onRespond(suggestion.ruleKey, weekStart, "dismissed")}
                  >
                    {isDismissed ? "Dismissed" : "Dismiss"}
                  </Button>
                </div>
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
  const [actionError, setActionError] = useState("");

  const { data, error, isLoading, reload, setData } = useApiData(
    (signal) => getWeeklyReview(weekStart, { signal }),
    [weekStart],
  );

  const currentMonday = currentWeekMondayISO();
  const displayedWeekStart = data?.weekRange?.start ?? weekStart;
  const displayedWeekEnd = data?.weekRange?.end ?? addDaysISO(displayedWeekStart, 6);
  const isCurrentWeek = displayedWeekStart >= currentMonday;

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
      await respondToSuggestion(ruleKey, { weekStart: targetWeekStart, status });
      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          suggestions: prev.suggestions.map((item) =>
            item.ruleKey === ruleKey ? { ...item, status } : item,
          ),
        };
      });
    } catch (err) {
      setActionError(err?.message || "Could not save your response. Please try again.");
    } finally {
      setSubmittingKey(null);
    }
  }

  return (
    <div className="min-h-dvh">
      <title>{`${WEEKLY_REVIEW_PAGE.title} · FitFaat`}</title>

      <FeatureHeader
        group={WEEKLY_REVIEW_PAGE.group.label}
        page={WEEKLY_REVIEW_PAGE.title}
        pages={groupNavPills(WEEKLY_REVIEW_PAGE.group)}
        user={user}
        onSignOut={signOut}
      />

      <PageContainer as="main" className="flex flex-col gap-8 pt-8 pb-16">
        <div className="flex flex-col justify-between gap-5 border-b-2 border-track pb-6 lg:flex-row lg:items-end">
          <div className="flex flex-col gap-2">
            <Pill colour="neutral" icon={IconChartLine} className="w-fit border-2 border-track">
              Progress review
            </Pill>
            <h1 className="text-h2 text-primary md:text-h1">Weekly review</h1>
            <p className="max-w-2xl text-body-m text-body">
              Compare your workouts, exercise performance, activity, and goal progress week over week.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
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
              <span>{formatWeekRange(displayedWeekStart, displayedWeekEnd)}</span>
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
              submittingKey={submittingKey}
              actionError={actionError}
            />
          </>
        )}
      </PageContainer>
    </div>
  );
}
