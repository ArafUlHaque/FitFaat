import Button from "@/components/Button.jsx";
import Skeleton from "@/components/Skeleton.jsx";
import { pathOf } from "@/app/navigation.js";
import { cn } from "@/utils/cn.js";
import { formatRelativeDateLabel } from "@/features/measurements/measurementValidation.js";
import { dayMinutes } from "@/features/programmes/programmeFormat.js";
import { plural, todaysWorkout } from "./hubSummary.js";

// One card in the hub's "Today" row (Figma 56:220): a coloured label, then the content.
function TodayCard({ label, labelColour, className, children }) {
  return (
    <section
      aria-label={label}
      className={cn("chunky flex flex-col items-start gap-2.5 rounded-[20px] border-ink bg-canvas p-[26px] pt-6", className)}
    >
      <h3 className={cn("text-label", labelColour)}>{label}</h3>
      {children}
    </section>
  );
}

function CardError({ message, onRetry }) {
  return (
    <>
      <p className="text-body-s text-body" role="alert">
        {message}
      </p>
      <Button variant="secondary" size="s" onClick={onRetry}>
        Try again
      </Button>
    </>
  );
}

function CardLoading() {
  return (
    <div className="flex w-full flex-col gap-2.5" aria-busy="true">
      <span className="sr-only">Loading</span>
      <Skeleton className="h-6 w-2/3 rounded-lg" />
      <Skeleton className="h-4 w-full rounded-lg" />
      <Skeleton className="h-11 w-32 rounded-[14px]" />
    </div>
  );
}

// Today's workout: from the newest saved programme (Member 1, GET /programmes).
export function WorkoutCard({ programmes }) {
  const { data, error, isLoading, reload } = programmes;
  const workout = data ? todaysWorkout(data) : null;

  return (
    <TodayCard label="Today's workout" labelColour="text-purple-ink" className="bg-purple-pale">
      {isLoading && <CardLoading />}
      {error && <CardError message="We couldn't load your programme." onRetry={reload} />}

      {workout?.kind === "today" && (
        <>
          <p className="text-h3 text-primary">
            {workout.day.title} · {dayMinutes(workout.programme, workout.day)} min
          </p>
          <p className="text-body-s text-body">
            {plural(workout.day.exercises.length, "exercise")} from {workout.programme.name}
          </p>
          <Button to={pathOf("workouts")} size="s" className="mt-1">
            Start workout
          </Button>
        </>
      )}

      {workout?.kind === "rest" && (
        <>
          <p className="text-h3 text-primary">Rest day</p>
          <p className="text-body-s text-body">
            Next up: {workout.next.title} on {workout.nextDayName}.
          </p>
          <Button to={pathOf("programmes")} variant="secondary" size="s" className="mt-1">
            View programme
          </Button>
        </>
      )}

      {workout?.kind === "none" && (
        <>
          <p className="text-h3 text-primary">No workout scheduled</p>
          <p className="text-body-s text-body">Make a programme and your next session shows up here.</p>
          <Button to={pathOf("programmes")} size="s" className="mt-1">
            Make a programme
          </Button>
        </>
      )}
    </TodayCard>
  );
}

// Calories today. The food diary isn't built yet, so nothing can have been logged.
// There's no daily calorie target anywhere yet, so the Figma "/ 2,200 kcal" isn't shown.
// When the food diary API is merged, load today's totals in hubService.js and show them here.
export function CaloriesCard() {
  return (
    <TodayCard label="Calories today" labelColour="text-blue-ink">
      <p className="flex items-baseline gap-1.5">
        <span className="text-h2 text-primary">0</span>
        <span className="text-body-s text-body">kcal</span>
      </p>
      <p className="text-body-s text-body">Nothing logged today.</p>
      <Button to={pathOf("foodDiary")} variant="secondary" size="s" className="mt-1">
        Log a meal
      </Button>
    </TodayCard>
  );
}

// Weight: populated from the user's latest logged measurement via measurementService.
export function WeightCard({ latestMeasurement }) {
  const { data, error, isLoading, reload } = latestMeasurement ?? {};

  return (
    <TodayCard label="Weight" labelColour="text-pink-ink">
      {isLoading && <CardLoading />}
      {error && <CardError message="We couldn't load your weight." onRetry={reload} />}

      {!isLoading && !error && data && (
        <>
          <p className="flex items-baseline gap-1.5">
            <span className="text-h2 text-primary">{data.weight}</span>
            <span className="text-body-s text-body">kg</span>
          </p>
          <p className="text-body-s text-body">{formatRelativeDateLabel(data.date)}</p>
          <Button to={pathOf("measurements")} variant="secondary" size="s" className="mt-1">
            Update weight
          </Button>
        </>
      )}

      {!isLoading && !error && !data && (
        <>
          <p className="text-h2 text-primary" aria-label="No weight">
            —
          </p>
          <p className="text-body-s text-body">No weight recorded yet.</p>
          <Button to={pathOf("measurements")} variant="secondary" size="s" className="mt-1">
            Add weight
          </Button>
        </>
      )}
    </TodayCard>
  );
}
