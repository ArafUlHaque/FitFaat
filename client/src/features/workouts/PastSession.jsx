import { IconInfoCircle, IconPencil } from "@tabler/icons-react";
import { useState } from "react";
import { Link } from "react-router";
import AlertBanner from "@/components/AlertBanner.jsx";
import Button from "@/components/Button.jsx";
import Input from "@/components/Input.jsx";
import Pill from "@/components/Pill.jsx";
import { pathOf } from "@/app/navigation.js";
import { cn } from "@/utils/cn.js";
import { Card, EffortSelect, MusclePills, SetNumberInput, effortLabel } from "./WorkoutParts.jsx";
import {
  checkSet,
  formatDate,
  formatKg,
  formatMinutes,
  parseNumber,
  plural,
  setErrorMessage,
  todayISO,
} from "./workoutFormat.js";
import { reopenSession, updateSession, updateSet } from "./workoutService.js";

const COLUMNS = "grid grid-cols-[40px_minmax(80px,110px)_minmax(80px,110px)_minmax(110px,150px)_1fr] items-center gap-3";

// One saved set: read-only, or the edit form (Figma 227:2233, set 2).
function PastSetRow({ number, set, editable, isEditing, onEdit, onDone, sessionId, entryId, run }) {
  const [weight, setWeight] = useState(String(set.weightKg ?? ""));
  const [reps, setReps] = useState(String(set.reps ?? ""));
  const [effort, setEffort] = useState(set.effort ?? "");
  const [errors, setErrors] = useState(null);
  const [saving, setSaving] = useState(false);

  function startEditing() {
    setWeight(String(set.weightKg ?? ""));
    setReps(String(set.reps ?? ""));
    setEffort(set.effort ?? "");
    setErrors(null);
    onEdit();
  }

  async function save() {
    const values = { weightKg: parseNumber(weight), reps: parseNumber(reps), effort: effort || null };
    const fieldErrors = checkSet(values, { forDone: set.done });
    if (Object.keys(fieldErrors).length) {
      setErrors({ fields: fieldErrors, message: setErrorMessage(number, fieldErrors, { ticking: false }) });
      return;
    }
    setSaving(true);
    try {
      await run(() => updateSet(sessionId, entryId, set.id, values));
      onDone();
    } catch (error) {
      setErrors({
        fields: error.details ?? {},
        message: error.details ? setErrorMessage(number, error.details, { ticking: false }) : error.message,
      });
    } finally {
      setSaving(false);
    }
  }

  if (isEditing) {
    const fields = errors?.fields ?? {};
    return (
      <div className="flex flex-col gap-2">
        <div role="row" className={cn(COLUMNS, "rounded-[14px] bg-orange-pale px-3 py-2")}>
          <span role="cell" className="text-label text-primary">
            {number}
          </span>
          <span role="cell">
            <SetNumberInput label={`Set ${number} weight in kg`} value={weight} error={fields.weightKg} onChange={(e) => setWeight(e.target.value)} autoFocus />
          </span>
          <span role="cell">
            <SetNumberInput label={`Set ${number} reps`} inputMode="numeric" value={reps} error={fields.reps} onChange={(e) => setReps(e.target.value)} />
          </span>
          <span role="cell">
            <EffortSelect label={`Set ${number} effort`} value={effort} error={fields.effort} onChange={(e) => setEffort(e.target.value)} />
          </span>
          <span role="cell" className="flex items-center justify-end gap-3">
            <Button size="s" onClick={save} disabled={saving}>
              {saving ? "Saving…" : "Save"}
            </Button>
            <button type="button" onClick={onDone} className="min-h-11 px-1 text-button-s text-primary underline underline-offset-2">
              Cancel
            </button>
          </span>
        </div>
        {errors && <AlertBanner>{errors.message}</AlertBanner>}
      </div>
    );
  }

  return (
    <div role="row" className={cn(COLUMNS, "min-h-[60px] px-3 text-label", set.done ? "text-primary" : "text-muted")}>
      <span role="cell">{number}</span>
      {set.done ? (
        <>
          <span role="cell">{set.weightKg}</span>
          <span role="cell">{set.reps}</span>
          <span role="cell">{effortLabel(set.effort)}</span>
        </>
      ) : (
        <span role="cell" className="col-span-3 text-body-s">
          Not done
        </span>
      )}
      <span role="cell" className="flex justify-end">
        {editable && set.done && (
          <button
            type="button"
            onClick={startEditing}
            aria-label={`Edit set ${number}`}
            className="flex size-11 items-center justify-center rounded-full text-body hover:bg-track"
          >
            <IconPencil size={20} stroke={2} aria-hidden="true" />
          </button>
        )}
      </span>
    </div>
  );
}

// Name, date and time, which can be corrected after finishing.
function DetailsForm({ session, run, onSaved }) {
  const [name, setName] = useState(session.name);
  const [date, setDate] = useState(session.date);
  const [minutes, setMinutes] = useState(String(session.durationMinutes ?? ""));
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState(null);

  async function save(event) {
    event.preventDefault();
    const changes = {};
    if (name.trim() !== session.name) changes.name = name.trim();
    if (date !== session.date) changes.date = date;
    const parsedMinutes = parseNumber(minutes);
    if (parsedMinutes !== session.durationMinutes) changes.durationMinutes = parsedMinutes;

    const found = {};
    if (!name.trim()) found.name = "Give the workout a name.";
    if ("durationMinutes" in changes && !(Number.isInteger(parsedMinutes) && parsedMinutes >= 1 && parsedMinutes <= 600)) {
      found.durationMinutes = "Time must be a whole number of minutes from 1 to 600.";
    }
    setErrors(found);
    if (Object.keys(found).length) return;
    if (!Object.keys(changes).length) return onSaved();

    try {
      await run(() => updateSession(session.id, changes));
      onSaved();
    } catch (error) {
      setErrors(error.details ?? {});
      setMessage(error.details ? null : error.message);
    }
  }

  return (
    <Card as="form" onSubmit={save} className="flex flex-col gap-4 p-6" aria-label="Workout details">
      <h2 className="text-h3 text-primary">Workout details</h2>
      <div className="grid gap-4 md:grid-cols-[2fr_1fr_1fr]">
        <Input label="Name" value={name} maxLength={60} error={errors.name} onChange={(e) => setName(e.target.value)} />
        <Input label="Date" type="date" value={date} max={todayISO()} error={errors.date} onChange={(e) => setDate(e.target.value)} />
        <Input
          label="Time (minutes)"
          inputMode="numeric"
          value={minutes}
          error={errors.durationMinutes}
          onChange={(e) => setMinutes(e.target.value)}
        />
      </div>
      {message && <AlertBanner>{message}</AlertBanner>}
      <div>
        <Button type="submit" size="s">
          Save details
        </Button>
      </div>
    </Card>
  );
}

/**
 * A finished session (Figma 227:2233): its sets as a saved record.
 * Edit sets shows a pencil on each set and the details form; Reopen session turns it
 * back into a live session (the page then shows LiveSession), to add sets or exercises.
 */
export default function PastSession({ workout }) {
  const { session } = workout.data;
  const [editing, setEditing] = useState(false);
  const [editingSetId, setEditingSetId] = useState(null);
  const [error, setError] = useState(null);
  const [reopening, setReopening] = useState(false);

  async function reopen() {
    setReopening(true);
    setError(null);
    try {
      await workout.run(() => reopenSession(session.id));
    } catch (reopenError) {
      // Another workout is already open: offer a link to it.
      setError({ message: reopenError.message, openId: reopenError.details?.sessionId });
      setReopening(false);
    }
  }

  const meta = [
    formatDate(session.date),
    session.durationMinutes ? formatMinutes(session.durationMinutes) : null,
    plural(session.totals.exerciseCount, "exercise"),
    formatKg(session.totals.volumeKg),
  ].filter(Boolean);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-h2 text-primary md:text-h1">{session.name}</h1>
            {session.edited && <Pill colour="orange">Edited</Pill>}
          </div>
          <p className="text-body-m text-body">{meta.join(" · ")}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button
            variant="secondary"
            onClick={() => {
              setEditing((value) => !value);
              setEditingSetId(null);
            }}
            aria-pressed={editing}
          >
            {editing ? "Done editing" : "Edit sets"}
          </Button>
          <Button onClick={reopen} disabled={reopening}>
            {reopening ? "Reopening…" : "Reopen session"}
          </Button>
        </div>
      </div>

      {error && (
        <AlertBanner
          action={
            error.openId && (
              <Link to={`${pathOf("workouts")}/${error.openId}`} className="text-button-s text-primary underline underline-offset-2">
                Go to it
              </Link>
            )
          }
        >
          {error.message}
        </AlertBanner>
      )}

      <p className="flex items-center gap-2.5 rounded-[14px] border-2 border-orange-ink bg-orange-pale px-[18px] py-3.5 text-label text-orange-ink">
        <IconInfoCircle size={20} stroke={2} className="shrink-0" aria-hidden="true" />
        This is a saved record. Changing your programme later won't change this session.
      </p>

      {editing && <DetailsForm key={session.id} session={session} run={workout.run} onSaved={() => setEditing(false)} />}

      {session.exercises.map((exercise) => (
        <Card key={exercise.id} className="flex flex-col gap-3 p-6">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-h3 text-primary">{exercise.name}</h2>
            <MusclePills muscles={exercise.muscles} />
          </div>
          <div className="-mx-2 overflow-x-auto px-2">
            <div role="table" aria-label={`${exercise.name} sets`} className="flex min-w-[520px] flex-col">
              <div role="row" className={cn(COLUMNS, "px-3 pb-1 text-caption text-body")}>
                <span role="columnheader">Set</span>
                <span role="columnheader">kg</span>
                <span role="columnheader">Reps</span>
                <span role="columnheader">Effort</span>
                <span role="columnheader" className="sr-only">
                  Edit
                </span>
              </div>
              {exercise.sets.map((set, index) => (
                <PastSetRow
                  key={set.id}
                  number={index + 1}
                  set={set}
                  editable={editing}
                  isEditing={editingSetId === set.id}
                  onEdit={() => setEditingSetId(set.id)}
                  onDone={() => setEditingSetId(null)}
                  sessionId={session.id}
                  entryId={exercise.id}
                  run={workout.run}
                />
              ))}
            </div>
          </div>
        </Card>
      ))}
    </div>
  );
}
