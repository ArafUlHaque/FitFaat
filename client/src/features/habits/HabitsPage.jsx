import { useState } from "react";
import { IconBell, IconChecklist, IconPlus, IconRefresh } from "@tabler/icons-react";
import { FEATURE_GROUPS, groupNavPills } from "@/app/navigation.js";
import AlertBanner from "@/components/AlertBanner.jsx";
import Button from "@/components/Button.jsx";
import FeatureHeader from "@/components/FeatureHeader.jsx";
import PageContainer from "@/components/PageContainer.jsx";
import Skeleton from "@/components/Skeleton.jsx";
import { useAuth } from "@/features/auth/useAuth.js";
import { useApiData } from "@/hooks/useApiData.js";
import DeleteHabitDialog from "./DeleteHabitDialog.jsx";
import HabitDialog from "./HabitDialog.jsx";
import HabitHistory from "./HabitHistory.jsx";
import HabitTile from "./HabitTile.jsx";
import { changeMessage, localDateISO, splitToday, todaySummary } from "./habitFormat.js";
import { dismissReminder, getHabit, recordProgress } from "./habitService.js";
import UndoToast from "./UndoToast.jsx";
import { useTodayHabits } from "./useTodayHabits.js";

const NUTRITION_GROUP = FEATURE_GROUPS.find((g) => g.key === "nutrition");
const TILE_GRID = "grid gap-5 sm:grid-cols-2 lg:grid-cols-4";

// Habit Tracking (requirement 4.10): today's habits as tiles, in-app reminders, and the open
// habit's history. The server decides what counts as done; this page shows it and sends changes.
export default function HabitsPage() {
  const { user, signOut } = useAuth();
  const today = useTodayHabits();
  const [openId, setOpenId] = useState(null);
  const [historyVersion, setHistoryVersion] = useState(0);
  const [busyIds, setBusyIds] = useState([]); // habits with a save in progress
  const [actionError, setActionError] = useState(null);
  const [dialog, setDialog] = useState(null); // { mode: "create" } | { mode: "edit", habit }
  const [deleting, setDeleting] = useState(null);
  const [lastChange, setLastChange] = useState(null); // { habitId, date, previousValue, message }

  const habits = today.data?.habits ?? [];
  const reminders = today.data?.reminders ?? [];
  const todayDate = today.data?.date ?? localDateISO();
  const { dueToday, notToday } = splitToday(habits);
  // Open the first habit until the user picks another, or when the open one was deleted.
  const open = habits.find((habit) => habit.id === openId) ?? dueToday[0] ?? habits[0] ?? null;

  const history = useApiData(
    (signal) => (open ? getHabit(open.id, { date: todayDate, signal }) : Promise.resolve(null)),
    [open?.id, todayDate, historyVersion],
  );

  // Runs one change, then updates the tiles and the history grid. Each habit saves one change at
  // a time (its buttons are disabled meanwhile); different habits can save together.
  async function run(habitId, change) {
    if (busyIds.includes(habitId)) return false;
    setBusyIds((ids) => [...ids, habitId]);
    setActionError(null);
    try {
      await change();
      today.refresh();
      setHistoryVersion((n) => n + 1);
      return true;
    } catch (error) {
      setActionError(error.message);
      return false;
    } finally {
      setBusyIds((ids) => ids.filter((id) => id !== habitId));
    }
  }

  // Records progress and offers Undo, which puts back the day's total from before the change.
  async function record(habit, change, date = todayDate, previousValue = habit.today.value) {
    const saved = await run(habit.id, () => recordProgress(habit.id, { date, ...change }));
    if (saved) {
      setLastChange({ habitId: habit.id, date, previousValue, message: changeMessage(habit, change, date, todayDate) });
    }
  }

  async function undo() {
    const { habitId, date, previousValue } = lastChange;
    const undone = await run(habitId, () => recordProgress(habitId, { date, value: previousValue }));
    if (undone) setLastChange(null);
  }

  const dismiss = (reminder) => run(reminder.habitId, () => dismissReminder(reminder.habitId, todayDate));

  function handleSaved(saved) {
    setDialog(null);
    setOpenId(saved.habit.id);
    today.refresh();
    setHistoryVersion((n) => n + 1);
  }

  function handleDeleted(habit) {
    setDeleting(null);
    setOpenId(null);
    if (lastChange?.habitId === habit.id) setLastChange(null);
    today.refresh();
  }

  function tileFor(habit) {
    return (
      <HabitTile
        key={habit.id}
        habit={habit}
        selected={habit.id === open?.id}
        busy={busyIds.includes(habit.id)}
        onSelect={() => setOpenId(habit.id)}
        onProgress={(change) => record(habit, change)}
      />
    );
  }

  const isEmpty = !today.isLoading && !today.error && habits.length === 0;

  return (
    <div className="min-h-dvh">
      <title>Habits · FitFaat</title>
      <FeatureHeader
        group="Nutrition"
        page="Habits"
        pages={groupNavPills(NUTRITION_GROUP)}
        user={user}
        onSignOut={signOut}
      />

      <PageContainer as="main" className="flex flex-col gap-6 pt-8 pb-28">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="text-h1 text-primary">Habits</h1>
            {today.data && (
              <p className="text-body-s text-body">
                {habits.length === 0 ? "No habits yet" : todaySummary(today.data.date, habits)}
              </p>
            )}
          </div>
          {habits.length > 0 && (
            <Button size="s" icon={IconPlus} onClick={() => setDialog({ mode: "create" })}>
              New habit
            </Button>
          )}
        </div>

        {reminders.map((reminder) => (
          <div
            key={reminder.habitId}
            role="status"
            className="flex items-center gap-3 rounded-[14px] border-2 border-purple-ink bg-purple-pale px-[18px] py-3"
          >
            <IconBell size={20} stroke={2} className="shrink-0 text-purple-ink" aria-hidden="true" />
            <p className="min-w-0 flex-1 text-label text-purple-ink">{reminder.label}</p>
            <button
              type="button"
              disabled={busyIds.includes(reminder.habitId)}
              onClick={() => dismiss(reminder)}
              className="min-h-11 rounded-xl px-2 text-label text-purple-ink underline disabled:opacity-50"
            >
              Dismiss
            </button>
          </div>
        ))}

        {actionError && <AlertBanner>{actionError}</AlertBanner>}

        {today.isLoading && (
          <div className={TILE_GRID} aria-busy="true" aria-label="Loading habits">
            {[0, 1, 2, 3].map((n) => (
              <Skeleton key={n} className="h-[270px]" />
            ))}
          </div>
        )}

        {today.error && (
          <AlertBanner
            action={
              <Button variant="secondary" size="s" icon={IconRefresh} onClick={today.reload}>
                Try again
              </Button>
            }
          >
            {today.error.message}
          </AlertBanner>
        )}

        {isEmpty && (
          <div className="chunky flex flex-col items-center gap-3 rounded-[20px] border-ink bg-canvas px-6 py-16 text-center">
            <span className="flex size-20 items-center justify-center rounded-full bg-track">
              <IconChecklist size={32} stroke={2} aria-hidden="true" />
            </span>
            <h2 className="text-h3 text-primary">Start your first habit</h2>
            <p className="max-w-md text-body-s text-body">
              Track things like drinking water or a mobility session. FitFaat reminds you when one is due.
            </p>
            <div className="pt-2">
              <Button size="s" icon={IconPlus} onClick={() => setDialog({ mode: "create" })}>
                New habit
              </Button>
            </div>
          </div>
        )}

        {habits.length > 0 && (
          <>
            {dueToday.length > 0 && (
              <section aria-labelledby="due-today-title" className="flex flex-col gap-3">
                <h2 id="due-today-title" className="sr-only">
                  Due today
                </h2>
                <ul className={TILE_GRID}>{dueToday.map(tileFor)}</ul>
              </section>
            )}

            {notToday.length > 0 && (
              <section aria-labelledby="not-today-title" className="flex flex-col gap-3">
                <h2 id="not-today-title" className="text-title text-body">
                  Not scheduled today
                </h2>
                <ul className={TILE_GRID}>{notToday.map(tileFor)}</ul>
              </section>
            )}

            {open && (
              <HabitHistory
                habit={open}
                history={history.data?.history}
                error={history.error}
                onRetry={history.reload}
                busy={busyIds.includes(open.id)}
                onEdit={() => setDialog({ mode: "edit", habit: open })}
                onDelete={() => setDeleting(open)}
                onSetDay={(date, value, previousValue) => record(open, { value }, date, previousValue)}
              />
            )}
          </>
        )}
      </PageContainer>

      {lastChange && (
        <UndoToast
          message={lastChange.message}
          busy={busyIds.includes(lastChange.habitId)}
          onUndo={undo}
          onClose={() => setLastChange(null)}
        />
      )}
      {dialog && <HabitDialog habit={dialog.habit} onClose={() => setDialog(null)} onSaved={handleSaved} />}
      {deleting && (
        <DeleteHabitDialog habit={deleting} onClose={() => setDeleting(null)} onDeleted={handleDeleted} />
      )}
    </div>
  );
}
