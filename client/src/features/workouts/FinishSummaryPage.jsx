import { IconTrendingDown, IconTrendingUp } from "@tabler/icons-react";
import { Navigate, useParams } from "react-router";
import Button from "@/components/Button.jsx";
import { pathOf } from "@/app/navigation.js";
import { cn } from "@/utils/cn.js";
import { Card, StatCard } from "./WorkoutParts.jsx";
import { useWorkoutSession } from "./useWorkoutSession.js";
import { SessionLoadState, WorkoutsFrame } from "./WorkoutSessionPage.jsx";
import { describeSets, formatDate, formatKg, formatMinutes, volumeChangeLabel } from "./workoutFormat.js";

// The Change column (Figma Comparison Row 226:369): green up, red down, grey otherwise.
function Change({ change }) {
  if (change.status === "up" || change.status === "down") {
    const up = change.status === "up";
    const Icon = up ? IconTrendingUp : IconTrendingDown;
    return (
      <span className={cn("flex items-center gap-1.5 text-label", up ? "text-lime-ink" : "text-error")}>
        <Icon size={18} stroke={2.5} aria-hidden="true" />
        {change.label}
      </span>
    );
  }
  return <span className="text-label text-body">{change.label}</span>;
}

/**
 * /workouts/:id/summary: shown after Finish workout (Figma 227:2232).
 * Totals, the volume against the last session of the same name, and each
 * exercise against the last time it was done. Opening it for an unfinished
 * session goes to the live session instead.
 */
export default function FinishSummaryPage() {
  const { id } = useParams();
  const workout = useWorkoutSession(id);
  const sessionPath = `${pathOf("workouts")}/${id}`;

  if (!workout.data) {
    return (
      <WorkoutsFrame title="Workout summary">
        <SessionLoadState workout={workout} />
      </WorkoutsFrame>
    );
  }

  const { session, comparison } = workout.data;
  if (session.status !== "completed") return <Navigate to={sessionPath} replace />;

  const previous = comparison.previousSession;
  const { setsDone, setsTotal, volumeKg } = session.totals;

  return (
    <WorkoutsFrame title={`${session.name} done`}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-h2 text-primary md:text-h1">{session.name} done</h1>
          <p className="text-body-m text-body">
            Saved for {formatDate(session.date)}.
            {previous
              ? ` Compared with your last ${session.name} on ${formatDate(previous.date)}.`
              : ` This is your first ${session.name}, so there's no earlier one to compare with.`}
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button to={sessionPath} variant="secondary">
            View session
          </Button>
          <Button to={pathOf("workouts")}>Back to Workouts</Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 md:gap-6 lg:grid-cols-4">
        <StatCard label="Time" value={formatMinutes(session.durationMinutes)} />
        <StatCard label="Sets finished" value={`${setsDone} of ${setsTotal}`} />
        <StatCard label="Volume" value={formatKg(volumeKg)} />
        <StatCard label="Volume vs last time" value={volumeChangeLabel(comparison.volumeChangePercent)} />
      </div>

      <Card className="flex flex-col gap-3 p-6">
        <h2 className="text-h3 text-primary">Compared with last time</h2>
        <div className="-mx-2 overflow-x-auto px-2">
          <table className="w-full min-w-[640px] border-collapse text-left">
            <thead>
              <tr className="border-b-2 border-track text-caption text-body">
                <th scope="col" className="px-3 py-2.5 font-bold">Exercise</th>
                <th scope="col" className="px-3 py-2.5 font-bold">Last time</th>
                <th scope="col" className="px-3 py-2.5 font-bold">Today</th>
                <th scope="col" className="px-3 py-2.5 font-bold">Change</th>
              </tr>
            </thead>
            <tbody>
              {comparison.exercises.map((exercise) => (
                <tr key={exercise.id} className="border-b-2 border-track last:border-b-0">
                  <th scope="row" className="px-3 py-4 text-title text-primary">
                    {exercise.name}
                  </th>
                  <td className={cn("px-3 py-4 text-body-m", exercise.lastTime ? "text-body" : "text-muted")}>
                    {exercise.lastTime ? describeSets(exercise.lastTime.sets) : "Not done before"}
                  </td>
                  <td className="px-3 py-4 text-body-m text-body">{describeSets(exercise.today)}</td>
                  <td className="px-3 py-4">
                    <Change change={exercise.change} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </WorkoutsFrame>
  );
}
