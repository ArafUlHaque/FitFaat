import {
  IconAdjustments,
  IconCircleCheck,
  IconHistory,
  IconListCheck,
  IconPencil,
  IconPlayerPlay,
  IconRefresh,
  IconTrash,
  IconZoomQuestion,
} from "@tabler/icons-react";
import { useEffect, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router";
import AlertBanner from "@/components/AlertBanner.jsx";
import Button from "@/components/Button.jsx";
import EmptyState from "@/components/EmptyState.jsx";
import FeatureHeader from "@/components/FeatureHeader.jsx";
import PageContainer from "@/components/PageContainer.jsx";
import Pill from "@/components/Pill.jsx";
import Skeleton from "@/components/Skeleton.jsx";
import { featurePage, groupNavPills, pathOf } from "@/app/navigation.js";
import { useAuth } from "@/features/auth/useAuth.js";
import { openWorkoutMessage, startProgrammeDay } from "@/features/workouts/startProgrammeDay.js";
import { deleteSession, getSession, startSession } from "@/features/workouts/workoutService.js";
import { todayISO, weekdayKey } from "@/features/workouts/workoutFormat.js";
import { useApiData } from "@/hooks/useApiData.js";
import { AnswerPills, Card, DayExercises, ProgrammeWeek } from "./ProgrammeParts.jsx";
import ProgrammeReview from "./ProgrammeReview.jsx";
import {
  editableCopy,
  emptyDayProblem,
  formatSavedDate,
  isCustom,
  makeCurrent,
  saveErrors,
  toUpdateBody,
} from "./programmeFormat.js";
import { activateProgramme, deleteProgramme, getProgramme, listProgrammes, updateProgramme } from "./programmeService.js";

const PROGRAMMES = featurePage("programmes");

/**
 * One saved programme at /programmes/:id: the week and each day's exercises, Start for
 * today's day, Use in Workouts (makes it the current programme), Delete, and Edit programme, which opens the same editor as a new
 * programme (rename, swap, add, edit, remove, move a day) and saves with PATCH.
 * Workouts already logged keep their own copy, so editing never changes them.
 * Adjust (4.8) proposes changes for missing equipment, less time or a missed session;
 * History lists every version. Saving an edit also saves a new version.
 * Not in Figma yet (DESIGN.md → Where the code differs).
 */
export default function ProgrammeDetailPage() {
  const { id } = useParams();
  const { state } = useLocation();
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const programme = useApiData((signal) => getProgramme(id, signal), [id]);
  // Only to know whether this is the current programme (the first in the list).
  const programmes = useApiData(listProgrammes, [id]);
  const isCurrent = programmes.data?.[0]?.id === id;
  const [selected, setSelected] = useState(null);
  const [busy, setBusy] = useState(null); // "start" | "delete" | "save" | "use"
  const [actionError, setActionError] = useState(null);
  const [openWorkout, setOpenWorkout] = useState(null); // { id, name } blocking Start
  const [edit, setEdit] = useState(null); // { name, schedule } while editing, else null
  const [edited, setEdited] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [notice, setNotice] = useState(
    state?.saved
      ? "Programme saved. Its days now show up in Workouts and on your home page."
      : state?.adjusted
        ? `Saved as version ${state.adjusted}. Your earlier versions are in History, and workouts you've already logged don't change.`
        : null,
  );

  // Warn before a refresh or closing the tab throws away unsaved edits.
  useEffect(() => {
    if (!edited) return undefined;
    const warn = (event) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [edited]);

  const data = programme.data;
  const today = data?.schedule.find((d) => d.weekday === weekdayKey());
  const day = data && (data.schedule.find((d) => d.weekday === selected) ?? today ?? data.schedule[0]);

  async function start() {
    setBusy("start");
    setActionError(null);
    setOpenWorkout(null);
    try {
      const { session } = await startProgrammeDay(
        { date: todayISO(), programmeId: data.id, weekday: today.weekday },
        { startSession, getSession, deleteSession },
      );
      navigate(`${pathOf("workouts")}/${session.id}`);
    } catch (error) {
      // An unfinished workout with exercises in it: say so and offer Resume.
      setActionError(error.openSession ? openWorkoutMessage(error.openSession.name) : error.message);
      setOpenWorkout(error.openSession ?? null);
      setBusy(null);
    }
  }

  function startEditing() {
    setEdit(editableCopy(data));
    setEdited(false);
    setSaveError(null);
    setActionError(null);
    setOpenWorkout(null);
    setNotice(null);
    setSelected(day.weekday);
  }

  function cancelEditing() {
    if (edited && !window.confirm("Discard your changes to this programme?")) return;
    setEdit(null);
    setEdited(false);
    setSaveError(null);
  }

  async function saveEdits() {
    // A custom programme's day can be emptied while editing, but the server needs one exercise a day.
    const problem = emptyDayProblem(edit.schedule);
    if (problem) {
      setSaveError({ message: problem, byExercise: {}, other: [] });
      window.scrollTo(0, 0);
      return;
    }
    setBusy("save");
    setSaveError(null);
    try {
      const updated = await updateProgramme(data.id, toUpdateBody(edit));
      programme.setData(() => updated);
      setEdit(null);
      setEdited(false);
      setNotice(`Changes saved as version ${updated.version}. Workouts you've already logged keep the exercises they had.`);
      window.scrollTo(0, 0);
    } catch (error) {
      setSaveError({ message: error.message, ...saveErrors(error.details, edit.schedule) });
    } finally {
      setBusy(null);
    }
  }

  async function use() {
    setBusy("use");
    setActionError(null);
    setOpenWorkout(null);
    try {
      const current = await activateProgramme(data.id);
      programmes.setData((list) => makeCurrent(list, current));
      setNotice(`${data.name} is now your current programme. Workouts and your home page use it.`);
    } catch (error) {
      setActionError(error.message);
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    if (!window.confirm(`Delete ${data.name}? Workouts you've already logged stay, but this can't be undone.`)) return;
    setBusy("delete");
    setActionError(null);
    setOpenWorkout(null);
    try {
      await deleteProgramme(data.id);
      navigate(PROGRAMMES.path);
    } catch (error) {
      setActionError(error.message);
      setBusy(null);
    }
  }

  return (
    <div className="min-h-dvh">
      <title>{data ? `${data.name} · FitFaat` : "Programme · FitFaat"}</title>
      <FeatureHeader
        group={PROGRAMMES.group.label}
        page={data?.name ?? "Programme"}
        pages={groupNavPills(PROGRAMMES.group)}
        back={{ to: PROGRAMMES.path, label: "Programmes" }}
        user={user}
        onSignOut={signOut}
      />

      <PageContainer as="main" className="flex flex-col gap-6 pt-10 pb-16">
        {programme.error?.status === 404 ? (
          <Card>
            <EmptyState
              icon={IconZoomQuestion}
              title="Programme not found"
              actions={<Button to={PROGRAMMES.path}>All programmes</Button>}
            >
              It may have been deleted.
            </EmptyState>
          </Card>
        ) : programme.error ? (
          <AlertBanner
            action={
              <Button size="s" variant="secondary" icon={IconRefresh} onClick={programme.reload}>
                Try again
              </Button>
            }
          >
            {programme.error.message}
          </AlertBanner>
        ) : !data ? (
          <div className="flex flex-col gap-6" aria-busy="true">
            <span className="sr-only">Loading the programme</span>
            <Skeleton className="h-14 w-[420px] max-w-full rounded-[14px]" />
            <Skeleton className="h-[100px]" />
            <Skeleton className="h-[320px]" />
          </div>
        ) : (
          <>
            {notice && (
              <p
                role="status"
                className="flex items-center gap-2.5 rounded-[14px] border-2 border-success bg-lime-pale px-[18px] py-3.5 text-label text-primary"
              >
                <IconCircleCheck size={20} stroke={2} aria-hidden="true" className="shrink-0 text-lime-ink" />
                {notice}
              </p>
            )}

            {edit ? (
              <ProgrammeReview
                custom={isCustom(data)}
                proposal={edit}
                answers={data.answers}
                selectedDay={selected}
                onSelectDay={setSelected}
                onChange={(next) => {
                  setEdit(next);
                  setEdited(true);
                }}
                onSave={saveEdits}
                saving={busy === "save"}
                saveError={saveError}
                saveLabel="Save changes"
                secondary={{ label: "Cancel", onClick: cancelEditing }}
              />
            ) : (
              <>
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-3">
                    <h1 className="text-h2 text-primary md:text-h1">{data.name}</h1>
                    {isCurrent && <Pill className="border-2 border-purple-pale">Current</Pill>}
                    <Pill colour="neutral" className="border-2 border-field-border">
                      Version {data.version ?? 1}
                    </Pill>
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <Button variant="secondary" icon={IconTrash} onClick={remove} disabled={Boolean(busy)}>
                      {busy === "delete" ? "Deleting…" : "Delete"}
                    </Button>
                    <Button variant="secondary" icon={IconHistory} to={`${PROGRAMMES.path}/${data.id}/history`}>
                      History
                    </Button>
                    <Button variant="secondary" icon={IconPencil} onClick={startEditing} disabled={Boolean(busy)}>
                      Edit programme
                    </Button>
                    <Button variant="secondary" icon={IconAdjustments} to={`${PROGRAMMES.path}/${data.id}/adjust`}>
                      Adjust
                    </Button>
                    {programmes.data && !isCurrent && (
                      <Button variant="secondary" icon={IconListCheck} onClick={use} disabled={Boolean(busy)}>
                        {busy === "use" ? "Switching…" : "Use in Workouts"}
                      </Button>
                    )}
                    {today && (
                      <Button icon={IconPlayerPlay} onClick={start} disabled={Boolean(busy)}>
                        {busy === "start" ? "Starting…" : `Start ${today.title}`}
                      </Button>
                    )}
                  </div>
                </div>

                {actionError && (
                  <AlertBanner
                    action={
                      openWorkout && (
                        <Button size="s" variant="secondary" to={`${pathOf("workouts")}/${openWorkout.id}`}>
                          Resume {openWorkout.name}
                        </Button>
                      )
                    }
                  >
                    {actionError}
                  </AlertBanner>
                )}

                <div className="flex flex-col gap-2">
                  {isCustom(data) ? (
                    <div>
                      <Pill colour="neutral" className="border-2 border-field-border">
                        Built by you
                      </Pill>
                    </div>
                  ) : (
                    <AnswerPills answers={data.answers} />
                  )}
                  <p className="text-caption text-body">Saved {formatSavedDate(data.createdAt)}</p>
                </div>

                <h2 className="text-h3 text-primary">Your week</h2>
                <ProgrammeWeek schedule={data.schedule} selected={day.weekday} onSelect={setSelected} today={weekdayKey()} />
                <DayExercises day={day} />
              </>
            )}
          </>
        )}
      </PageContainer>
    </div>
  );
}
