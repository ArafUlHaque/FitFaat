import { IconArrowLeft, IconCalendar, IconChevronDown, IconPlus } from "@tabler/icons-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import AlertBanner from "@/components/AlertBanner.jsx";
import Button from "@/components/Button.jsx";
import PageContainer from "@/components/PageContainer.jsx";
import { pathOf } from "@/app/navigation.js";
import { cn } from "@/utils/cn.js";
import AddExerciseDialog from "./AddExerciseDialog.jsx";
import RestTimerCard from "./RestTimerCard.jsx";
import SetTable from "./SetTable.jsx";
import { firstUnfinished, formatDate, setsDone, todayISO } from "./workoutFormat.js";
import { deleteSession, finishSession, updateSession } from "./workoutService.js";

const CHIP = "flex h-11 items-center gap-2 rounded-full border-2 border-field-border bg-canvas px-4 text-label text-primary";

// The workout's name, edited in place. Saves when the box loses focus or on Enter.
function NameField({ session, run, onError }) {
  const [name, setName] = useState(session.name);
  useEffect(() => setName(session.name), [session.name]);

  function save() {
    const trimmed = name.trim();
    if (trimmed === session.name) return;
    if (!trimmed) {
      setName(session.name);
      return;
    }
    run(() => updateSession(session.id, { name: trimmed })).catch((error) => {
      setName(session.name);
      onError(error.message);
    });
  }

  return (
    <input
      aria-label="Workout name"
      value={name}
      maxLength={60}
      onChange={(event) => setName(event.target.value)}
      onBlur={save}
      onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()}
      className="min-w-0 rounded-[10px] border-2 border-transparent bg-transparent px-1.5 py-1 text-h3 text-primary [field-sizing:content] hover:border-field-border focus-visible:border-purple-ink focus-visible:outline-none"
    />
  );
}

// "Thu 9 Dec ⌄": opens the browser's date picker; a session can't be dated in the future.
function DateChip({ session, run, onError }) {
  const input = useRef(null);
  function change(event) {
    const date = event.target.value;
    if (!date || date === session.date) return;
    run(() => updateSession(session.id, { date })).catch((error) => onError(error.message));
  }
  return (
    <label className={cn(CHIP, "relative cursor-pointer focus-within:border-purple-ink")}>
      <IconCalendar size={18} stroke={2} aria-hidden="true" />
      {formatDate(session.date)}
      <IconChevronDown size={16} stroke={2} aria-hidden="true" />
      <span className="sr-only">Change the workout date</span>
      <input
        ref={input}
        type="date"
        value={session.date}
        max={todayISO()}
        onChange={change}
        onClick={() => input.current?.showPicker?.()}
        className="absolute inset-0 cursor-pointer opacity-0"
      />
    </label>
  );
}

/**
 * Live session (Figma 227:2230; Invalid set values 227:2231).
 * Every change is saved as it's made, so leaving the page and coming back loses nothing.
 * Left: the exercises with their progress. Middle: the selected exercise's sets.
 * Right: the rest timer.
 */
export default function LiveSession({ workout }) {
  const navigate = useNavigate();
  const { session, comparison } = workout.data;
  const [selectedId, setSelectedId] = useState(() => firstUnfinished(session.exercises)?.id ?? null);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  // If the selected exercise was removed, show the first one left.
  const selected =
    session.exercises.find((e) => e.id === selectedId) ?? session.exercises[0] ?? null;
  const finishedCount = session.exercises.filter((e) => e.sets.length && setsDone(e) === e.sets.length).length;

  async function finish() {
    setBusy(true);
    setError(null);
    try {
      // Wait for any set still saving, then finish. Not through workout.run: that would
      // show the past-session view for a moment before the summary opens.
      await workout.whenSaved();
      await finishSession(session.id);
      navigate(`${pathOf("workouts")}/${session.id}/summary`);
    } catch (finishError) {
      setError(finishError.message);
      setBusy(false);
    }
  }

  async function discard() {
    const done = session.exercises.reduce((sum, e) => sum + setsDone(e), 0);
    const warning = done ? ` The ${done} ${done === 1 ? "set" : "sets"} you've ticked will be deleted.` : "";
    if (!window.confirm(`Discard ${session.name}?${warning} This can't be undone.`)) return;
    setBusy(true);
    try {
      await deleteSession(session.id);
      navigate(pathOf("workouts"), { replace: true });
    } catch (discardError) {
      setError(discardError.message);
      setBusy(false);
    }
  }

  return (
    <div className="min-h-dvh">
      <title>{`${session.name} · Workouts · FitFaat`}</title>
      <header className="border-b-2 border-ink bg-canvas">
        <PageContainer className="flex flex-wrap items-center gap-x-4 gap-y-3 pt-4 pb-[18px]">
          <Button to={pathOf("workouts")} variant="secondary" size="nav" icon={IconArrowLeft}>
            Workouts
          </Button>
          <NameField session={session} run={workout.run} onError={setError} />
          <DateChip session={session} run={workout.run} onError={setError} />
          <div className="flex-1" />
          <button
            type="button"
            onClick={discard}
            disabled={busy}
            className="min-h-11 px-2 text-button-s text-primary underline underline-offset-2 disabled:opacity-50"
          >
            Discard
          </button>
          <Button onClick={finish} disabled={busy}>
            {busy ? "Saving…" : "Finish workout"}
          </Button>
        </PageContainer>
      </header>

      <PageContainer as="main" className="flex flex-col gap-6 pt-8 pb-16">
        <h1 className="sr-only">{session.name}, live workout</h1>
        {error && <AlertBanner>{error}</AlertBanner>}

        <div className="grid items-start gap-6 lg:grid-cols-[272px_minmax(0,1fr)] xl:grid-cols-[272px_minmax(0,1fr)_232px]">
          <nav aria-label="Exercises in this workout" className="flex flex-col gap-3">
            <p className="text-label text-body">
              Exercises · {finishedCount} of {session.exercises.length} done
            </p>
            <ul className="flex flex-col gap-3">
              {session.exercises.map((exercise) => {
                const isSelected = exercise.id === selected?.id;
                return (
                  <li key={exercise.id}>
                    <button
                      type="button"
                      aria-current={isSelected ? "true" : undefined}
                      onClick={() => setSelectedId(exercise.id)}
                      className={cn(
                        "pressable chunky flex w-full flex-col items-start gap-0.5 rounded-[16px] border-ink px-4 py-3 text-left",
                        isSelected ? "bg-orange-pale" : "bg-canvas",
                      )}
                    >
                      <span className="text-title text-primary">{exercise.name}</span>
                      <span className={cn("text-body-s", isSelected ? "text-orange-ink" : "text-body")}>
                        {setsDone(exercise)} of {exercise.sets.length} sets
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <button
              type="button"
              onClick={() => setAdding(true)}
              className="flex min-h-[52px] items-center justify-center gap-2 rounded-[16px] border-2 border-dashed border-field-border text-button-s text-primary hover:border-ink"
            >
              <IconPlus size={18} stroke={2.5} aria-hidden="true" />
              Add exercise
            </button>
          </nav>

          {selected ? (
            <SetTable
              sessionId={session.id}
              exercise={selected}
              comparison={comparison.exercises.find((e) => e.id === selected.id)}
              run={workout.run}
            />
          ) : (
            <div className="chunky flex flex-col items-center gap-3 rounded-[20px] border-ink bg-canvas px-6 py-12 text-center">
              <h2 className="text-h3 text-primary">Add your first exercise</h2>
              <p className="max-w-sm text-body-s text-body">
                Search the exercise library, then log each set as you go. Every set is saved straight away.
              </p>
              <Button size="s" icon={IconPlus} onClick={() => setAdding(true)}>
                Add exercise
              </Button>
            </div>
          )}

          <div className="lg:col-start-2 xl:col-start-auto">
            <RestTimerCard exercises={session.exercises} current={selected} />
          </div>
        </div>
      </PageContainer>

      <AddExerciseDialog
        open={adding}
        onClose={() => setAdding(false)}
        sessionId={session.id}
        exercises={session.exercises}
        run={workout.run}
        onAdded={(entryId) => entryId && setSelectedId(entryId)}
      />
    </div>
  );
}
