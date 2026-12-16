import { IconBarbell, IconRefresh } from "@tabler/icons-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import AlertBanner from "@/components/AlertBanner.jsx";
import Button from "@/components/Button.jsx";
import FeatureHeader from "@/components/FeatureHeader.jsx";
import PageContainer from "@/components/PageContainer.jsx";
import Pill from "@/components/Pill.jsx";
import Skeleton from "@/components/Skeleton.jsx";
import { featurePage, groupNavPills, pathOf } from "@/app/navigation.js";
import { useAuth } from "@/features/auth/useAuth.js";
import { todaysWorkout } from "@/features/hub/hubSummary.js";
import { dayMinutes } from "@/features/programmes/programmeFormat.js";
import { useApiData } from "@/hooks/useApiData.js";
import { Card, StatCard } from "./WorkoutParts.jsx";
import YourProgramme from "./YourProgramme.jsx";
import { formatDate, formatKg, formatMinutes, plural, todayISO } from "./workoutFormat.js";
import { openWorkoutMessage, startProgrammeDay } from "./startProgrammeDay.js";
import { deleteSession, getSession, getWeekSummary, listProgrammes, listSessions, startSession } from "./workoutService.js";

const WORKOUTS = featurePage("workouts");
const sessionPath = (id) => `${WORKOUTS.path}/${id}`;

// Starts a workout and opens it. Only one workout can be open at a time:
//   - a programme day replaces an open workout that is still empty, so its exercises
//     always appear; one with exercises is kept, and the error offers Resume;
//   - an empty workout goes to the open one instead.
// error = { message, open?: { id, name } }
function useStartWorkout() {
  const navigate = useNavigate();
  const [starting, setStarting] = useState(null); // "programme" | "empty" | "day:mon"
  const [error, setError] = useState(null);

  async function start(kind, body) {
    setStarting(kind);
    setError(null);
    try {
      const request = { date: todayISO(), ...body };
      const { session } = body.programmeId
        ? await startProgrammeDay(request, { startSession, getSession, deleteSession })
        : await startSession(request);
      navigate(sessionPath(session.id));
    } catch (startError) {
      setStarting(null);
      if (startError.openSession) {
        setError({ message: openWorkoutMessage(startError.openSession.name), open: startError.openSession });
        window.scrollTo(0, 0); // the message is at the top; the button may have been further down
        return;
      }
      if (startError.details?.sessionId) return navigate(sessionPath(startError.details.sessionId));
      setError({ message: startError.message });
    }
  }
  return { start, starting, error };
}

// The big orange card: an unfinished workout to resume, today's programme day, or neither.
function TodayCard({ open, today, starter }) {
  const { start, starting } = starter;

  if (open) {
    return (
      <Card className="flex flex-col items-start gap-3 bg-orange-pale p-7">
        <p className="text-label text-orange-ink">Unfinished workout · started {formatDate(open.date)}</p>
        <h2 className="text-h2 text-primary">{open.name}</h2>
        <p className="text-body-m text-body">Every set you ticked is saved. Pick up where you left off.</p>
        <Button to={sessionPath(open.id)} className="mt-1">
          Resume {open.name}
        </Button>
      </Card>
    );
  }

  if (today?.kind === "today") {
    const { programme, day } = today;
    const names = day.exercises.map((e) => e.name).join(", ");
    return (
      <Card className="flex flex-col items-start gap-3 bg-orange-pale p-7">
        <p className="text-label text-orange-ink">Today · from your programme</p>
        <h2 className="text-h2 text-primary">{day.title}</h2>
        <p className="text-body-m text-body">
          {plural(day.exercises.length, "exercise")} · about {dayMinutes(programme, day)} min · {names}
        </p>
        <div className="mt-1 flex flex-wrap gap-3">
          <Button
            onClick={() => start("programme", { programmeId: programme.id, weekday: day.weekday })}
            disabled={Boolean(starting)}
          >
            {starting === "programme" ? "Starting…" : `Start ${day.title}`}
          </Button>
          <Button variant="secondary" onClick={() => start("empty", {})} disabled={Boolean(starting)}>
            {starting === "empty" ? "Starting…" : "Empty workout"}
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <Card className="flex flex-col items-start gap-3 bg-orange-pale p-7">
      <p className="text-label text-orange-ink">Today</p>
      <h2 className="text-h2 text-primary">{today?.kind === "rest" ? "Rest day" : "No programme day today"}</h2>
      <p className="text-body-m text-body">
        {today?.kind === "rest"
          ? `Next up: ${today.next.title} on ${today.nextDayName}. You can still log a workout of your own.`
          : "Start an empty workout and add exercises as you go."}
      </p>
      <Button onClick={() => start("empty", {})} disabled={Boolean(starting)} className="mt-1">
        {starting ? "Starting…" : "Start empty workout"}
      </Button>
    </Card>
  );
}

// "Log your first workout" (Figma 227:2229).
function FirstWorkout({ today, starter }) {
  const { start, starting } = starter;
  const programmeDay = today?.kind === "today" ? today : null;
  return (
    <Card className="flex flex-col items-center gap-3 px-6 py-14 text-center">
      <span className="chunky flex size-14 items-center justify-center rounded-2xl border-ink bg-orange">
        <IconBarbell size={28} stroke={2} aria-hidden="true" />
      </span>
      <h2 className="text-h3 text-primary">Log your first workout</h2>
      <p className="max-w-md text-body-s text-body">
        Start today's programme day or an empty workout. Every set you log shows up here, so next time you can see how
        you're improving.
      </p>
      <div className="mt-2 flex flex-wrap justify-center gap-3">
        {programmeDay && (
          <Button
            onClick={() => start("programme", { programmeId: programmeDay.programme.id, weekday: programmeDay.day.weekday })}
            disabled={Boolean(starting)}
          >
            {starting === "programme" ? "Starting…" : `Start ${programmeDay.day.title}`}
          </Button>
        )}
        <Button
          variant={programmeDay ? "secondary" : "primary"}
          onClick={() => start("empty", {})}
          disabled={Boolean(starting)}
        >
          {starting === "empty" ? "Starting…" : "Start empty workout"}
        </Button>
      </div>
      {today?.kind === "none" && (
        <Link to={pathOf("programmes")} className="text-button-s text-primary underline underline-offset-2">
          Or build a programme first
        </Link>
      )}
    </Card>
  );
}

function PastSessionsTable({ list, page, setPage }) {
  const { sessions, totalPages } = list.data;
  return (
    <Card className="flex flex-col gap-4 p-6">
      <div className="-mx-2 overflow-x-auto px-2">
        <table className={`w-full min-w-[640px] border-collapse text-left ${list.isLoading ? "opacity-60" : ""}`}>
          <thead>
            <tr className="border-b-2 border-track text-caption text-body">
              <th scope="col" className="px-3 py-2.5 font-bold">Date</th>
              <th scope="col" className="px-3 py-2.5 font-bold">Workout</th>
              <th scope="col" className="px-3 py-2.5 font-bold">Exercises</th>
              <th scope="col" className="px-3 py-2.5 font-bold">Time</th>
              <th scope="col" className="px-3 py-2.5 font-bold">Volume</th>
              <th scope="col" className="px-3 py-2.5">
                <span className="sr-only">Open</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {sessions.map((session) => (
              <tr key={session.id} className="border-b-2 border-track last:border-b-0">
                <td className="px-3 py-3 text-label text-primary">{formatDate(session.date)}</td>
                <th scope="row" className="px-3 py-3 text-title text-primary">
                  <span className="flex flex-wrap items-center gap-2.5">
                    {session.name}
                    {session.edited && <Pill colour="orange">Edited</Pill>}
                  </span>
                </th>
                <td className="px-3 py-3 text-body-m text-body">{session.exerciseCount}</td>
                <td className="px-3 py-3 text-body-m text-body">
                  {session.durationMinutes ? formatMinutes(session.durationMinutes) : "–"}
                </td>
                <td className="px-3 py-3 text-body-m text-body">{formatKg(session.volumeKg)}</td>
                <td className="px-3 py-3 text-right">
                  <Button to={sessionPath(session.id)} variant="secondary" size="s" aria-label={`View ${session.name} on ${formatDate(session.date)}`}>
                    View
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {totalPages > 1 && (
        <nav aria-label="Past session pages" className="flex items-center justify-center gap-4">
          <Button size="s" variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            Newer
          </Button>
          <p className="text-label text-primary">
            Page {page} of {totalPages}
          </p>
          <Button size="s" variant="secondary" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>
            Older
          </Button>
        </nav>
      )}
    </Card>
  );
}

/**
 * Workouts home at /workouts (Figma 227:2228; Empty 227:2229).
 * Three requests load side by side, so a failing one doesn't blank the page:
 * this week's totals (and any unfinished workout), the past sessions, and the
 * saved programmes for "Today · from your programme" and "Your programme"
 * (the current programme's week; any day can be started).
 */
export default function WorkoutsPage() {
  const { user, signOut } = useAuth();
  const [page, setPage] = useState(1);
  const summary = useApiData((signal) => getWeekSummary(todayISO(), signal), []);
  const list = useApiData((signal) => listSessions(page, signal), [page]);
  const programmes = useApiData(listProgrammes, []);
  const starter = useStartWorkout();

  // A failed programme load just means no "from your programme" card.
  const today = programmes.data ? todaysWorkout(programmes.data) : programmes.error ? { kind: "none" } : null;
  const isLoading = !summary.data && !summary.error;
  const isNew = summary.data && !summary.data.inProgress && list.data?.total === 0;
  const loadError = summary.error ?? list.error;

  function retry() {
    if (summary.error) summary.reload();
    if (list.error) list.reload();
  }

  return (
    <div className="min-h-dvh">
      <title>Workouts · FitFaat</title>
      <FeatureHeader
        group={WORKOUTS.group.label}
        page={WORKOUTS.title}
        pages={groupNavPills(WORKOUTS.group)}
        user={user}
        onSignOut={signOut}
      />

      <PageContainer as="main" className="flex flex-col gap-8 pt-10 pb-16">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-h2 text-primary md:text-h1">{WORKOUTS.title}</h1>
          <p className="text-body-m text-body">Log your sessions and see how you're getting stronger.</p>
        </div>

        {starter.error && (
          <AlertBanner
            action={
              starter.error.open && (
                <Button size="s" variant="secondary" to={sessionPath(starter.error.open.id)}>
                  Resume {starter.error.open.name}
                </Button>
              )
            }
          >
            {starter.error.message}
          </AlertBanner>
        )}
        {loadError && (
          <AlertBanner
            action={
              <Button size="s" variant="secondary" icon={IconRefresh} onClick={retry}>
                Try again
              </Button>
            }
          >
            {loadError.message}
          </AlertBanner>
        )}

        {isLoading || (!today && !programmes.error) ? (
          <div className="grid gap-6 lg:grid-cols-[1fr_352px]" aria-busy="true">
            <span className="sr-only">Loading your workouts</span>
            <Skeleton className="h-[256px]" />
            <div className="flex flex-col gap-4">
              <Skeleton className="h-[76px] rounded-[16px]" />
              <Skeleton className="h-[76px] rounded-[16px]" />
              <Skeleton className="h-[76px] rounded-[16px]" />
            </div>
          </div>
        ) : isNew ? (
          <FirstWorkout today={today} starter={starter} />
        ) : (
          summary.data && (
            <div className="grid items-start gap-6 lg:grid-cols-[1fr_352px]">
              <TodayCard open={summary.data.inProgress} today={today} starter={starter} />
              <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-1">
                <StatCard label="This week" value={plural(summary.data.workouts, "workout")} />
                <StatCard label="Time this week" value={formatMinutes(summary.data.minutes)} />
                <StatCard label="Volume this week" value={formatKg(summary.data.volumeKg)} />
              </div>
            </div>
          )
        )}

        {!isLoading && programmes.data?.length > 0 && <YourProgramme programmes={programmes} starter={starter} />}

        {!isNew && (
          <section aria-labelledby="past-sessions" className="flex flex-col gap-4">
            <h2 id="past-sessions" className="text-h3 text-primary">
              Past sessions
            </h2>
            {list.data ? (
              list.data.total === 0 ? (
                <p className="text-body-m text-body">Finished workouts show up here.</p>
              ) : (
                <PastSessionsTable list={list} page={page} setPage={setPage} />
              )
            ) : (
              !list.error && <Skeleton className="h-[300px]" />
            )}
          </section>
        )}
      </PageContainer>
    </div>
  );
}
