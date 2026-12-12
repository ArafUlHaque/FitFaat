import { IconPencil, IconPlus, IconTarget, IconTrendingDown, IconTrendingUp } from "@tabler/icons-react";
import Button from "@/components/Button.jsx";
import Pill from "@/components/Pill.jsx";
import {
  GOAL_TYPES,
  daysRemainingUntil,
  formatShortDate,
  formatSignedDelta,
} from "./measurementValidation.js";

function goalTypeLabel(value) {
  return GOAL_TYPES.find((item) => item.value === value)?.label ?? "Weight goal";
}

export default function GoalSummaryCard({ progress, onEditGoal }) {
  const goal = progress?.goal ?? null;
  const summary = progress?.summary ?? {};

  const startWeight = summary.startWeight ?? goal?.startWeight ?? null;
  const currentWeight = summary.currentWeight ?? null;
  const targetWeight = summary.targetWeight ?? goal?.targetWeight ?? null;
  const totalChange = summary.totalChange ?? 0;
  const remainingToGoal = summary.remainingToGoal ?? 0;
  const progressPercentage = Math.min(100, Math.max(0, summary.progressPercentage ?? 0));

  const daysLeft = goal?.targetDate ? daysRemainingUntil(goal.targetDate) : null;
  const isAchieved = goal?.status === "achieved" || (goal && progressPercentage >= 100);

  return (
    <section
      aria-labelledby="goal-summary-heading"
      className="chunky relative overflow-hidden rounded-[20px] border-ink bg-canvas p-6 md:p-8"
    >
      <div className="absolute inset-x-0 top-0 h-2 bg-pink" aria-hidden="true" />

      <div className="flex flex-col justify-between gap-5 border-b border-track pb-6 lg:flex-row lg:items-center">
        <div className="flex items-start gap-4 sm:items-center">
          <div className="chunky-sm flex size-12 shrink-0 items-center justify-center rounded-[16px] border-ink bg-pink-pale text-pink-ink">
            <IconTarget size={24} stroke={2} aria-hidden="true" />
          </div>
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 id="goal-summary-heading" className="text-h3 text-primary md:text-h2">
                Target weight goal
              </h2>
              {goal ? (
                <Pill colour={isAchieved ? "lime" : "pink"}>
                  {isAchieved ? "Goal achieved" : "Active progress"}
                </Pill>
              ) : (
                <Pill colour="neutral">No goal set</Pill>
              )}
              {goal?.goalType && <Pill colour="purple">{goalTypeLabel(goal.goalType)}</Pill>}
            </div>

            {!goal && (
              <p className="text-body-s text-body">
                Set a personal target weight to track your progress percentage and remaining distance.
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3">
          <Button
            variant={goal ? "secondary" : "primary"}
            size="s"
            icon={goal ? IconPencil : IconPlus}
            onClick={onEditGoal}
          >
            {goal ? "Edit target goal" : "Set target goal"}
          </Button>
        </div>
      </div>

      {goal ? (
        <div className="flex flex-col gap-6 pt-6">
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <div className="rounded-[16px] border-2 border-field-border bg-cream p-4">
              <span className="mb-1 block text-caption text-body">Starting weight</span>
              <div className="flex items-baseline gap-1">
                <span className="text-h2 text-primary">
                  {startWeight !== null ? startWeight : "—"}
                </span>
                {startWeight !== null && <span className="text-caption text-body">kg</span>}
              </div>
              <span className="text-caption text-body">
                {goal.startDate ? `Started ${formatShortDate(goal.startDate)}` : "Baseline"}
              </span>
            </div>

            <div className="rounded-[16px] border-2 border-field-border bg-cream p-4">
              <span className="mb-1 block text-caption text-body">Current weight</span>
              <div className="flex items-baseline gap-1">
                <span className="text-h2 text-primary">
                  {currentWeight !== null ? currentWeight : "—"}
                </span>
                {currentWeight !== null && <span className="text-caption text-body">kg</span>}
              </div>
              <span className="inline-flex items-center gap-1 text-caption text-body">
                {currentWeight !== null && startWeight !== null ? (
                  <>
                    {totalChange <= 0 ? (
                      <IconTrendingDown size={14} stroke={2.5} className="text-success" aria-hidden="true" />
                    ) : (
                      <IconTrendingUp size={14} stroke={2.5} className="text-pink-ink" aria-hidden="true" />
                    )}
                    <span>{formatSignedDelta(totalChange, "kg")} total</span>
                  </>
                ) : (
                  "Log a measurement"
                )}
              </span>
            </div>

            <div className="rounded-[16px] border-2 border-pink bg-pink-pale p-4">
              <span className="mb-1 block text-caption text-pink-ink">Target weight</span>
              <div className="flex items-baseline gap-1">
                <span className="text-h2 text-pink-ink">{targetWeight}</span>
                <span className="text-caption text-pink-ink">kg</span>
              </div>
              <span className="text-caption text-pink-ink">
                {goal.targetDate ? `Target: ${formatShortDate(goal.targetDate)}` : "Open timeline"}
              </span>
            </div>

            <div className="rounded-[16px] border-2 border-field-border bg-cream p-4">
              <span className="mb-1 block text-caption text-body">Remaining to goal</span>
              <div className="flex items-baseline gap-1">
                <span className="text-h2 text-primary">{remainingToGoal}</span>
                <span className="text-caption text-body">kg</span>
              </div>
              <span className="text-caption text-body">
                {daysLeft === null
                  ? isAchieved
                    ? "Target reached"
                    : "Keep going"
                  : daysLeft > 0
                    ? `${daysLeft} days left`
                    : daysLeft === 0
                      ? "Target date is today"
                      : "Target date passed"}
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-label">
              <span className="flex items-center gap-2 text-primary">
                <span>Goal journey</span>
                <span className="rounded-full border border-ink bg-pink px-2.5 py-0.5 text-caption text-primary">
                  {progressPercentage}%
                </span>
              </span>
              {isAchieved && <span className="text-body">Target reached</span>}
            </div>

            <div
              role="progressbar"
              aria-label="Goal progress"
              aria-valuenow={progressPercentage}
              aria-valuemin={0}
              aria-valuemax={100}
              className="relative h-5 w-full overflow-hidden rounded-full border-2 border-ink bg-track p-0.5"
            >
              <div
                className="flex h-full items-center justify-end rounded-full bg-pink pr-1.5 transition-all duration-300 motion-reduce:transition-none"
                style={{ width: `${Math.max(progressPercentage, progressPercentage > 0 ? 4 : 0)}%` }}
              >
                {progressPercentage >= 8 && <span className="size-2 rounded-full bg-canvas/90" />}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-start justify-between gap-4 pt-6 sm:flex-row sm:items-center">
          <div className="flex flex-wrap gap-6">
            <div>
              <span className="block text-caption text-body">Latest weight</span>
              <span className="text-h3 text-primary">
                {currentWeight !== null ? `${currentWeight} kg` : "No entries yet"}
              </span>
            </div>
            {startWeight !== null && (
              <div>
                <span className="block text-caption text-body">First logged weight</span>
                <span className="text-h3 text-primary">{startWeight} kg</span>
              </div>
            )}
          </div>
          <p className="text-body-s text-body">
            Create a goal to unlock directional progress tracking and a target line on your weight chart.
          </p>
        </div>
      )}
    </section>
  );
}
