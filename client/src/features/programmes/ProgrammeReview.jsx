import { IconCheck, IconPencil, IconTrash } from "@tabler/icons-react";
import { useState } from "react";
import AlertBanner from "@/components/AlertBanner.jsx";
import Button from "@/components/Button.jsx";
import Input from "@/components/Input.jsx";
import Select from "@/components/Select.jsx";
import ExercisePickerDialog from "@/features/exercises/ExercisePickerDialog.jsx";
import { cn } from "@/utils/cn.js";
import { DayExercises, ProgrammeDialog, ProgrammeWeek, ReasonBox } from "./ProgrammeParts.jsx";
import {
  MAX_DAY_TITLE,
  MAX_EXERCISES_PER_DAY,
  REST_CHOICES,
  addDay,
  addExercise,
  checkDayTitle,
  checkExerciseEdit,
  dayName,
  formatRest,
  freeWeekdays,
  moveDay,
  patternLabel,
  removeDay,
  removeExercise,
  renameDay,
  swapExercise,
  updateExercise,
} from "./programmeFormat.js";

// The programme's name: a heading with a Rename button that turns it into a text box.
function NameEditor({ name, onRename }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(name);
  const [error, setError] = useState(null);

  function done(event) {
    event.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || trimmed.length > 60) return setError("The name must be 1 to 60 characters.");
    onRename(trimmed);
    setEditing(false);
  }

  if (editing) {
    return (
      <form onSubmit={done} className="flex flex-wrap items-start gap-3">
        <Input
          label="Programme name"
          value={text}
          maxLength={60}
          error={error}
          autoFocus
          onChange={(event) => {
            setText(event.target.value);
            setError(null);
          }}
          className="w-[min(420px,100%)]"
        />
        <Button type="submit" size="s" variant="secondary" icon={IconCheck} className="mt-[30px]">
          Done
        </Button>
      </form>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-3">
      <h1 className="text-h2 text-primary md:text-h1">{name}</h1>
      <Button
        size="s"
        variant="secondary"
        icon={IconPencil}
        onClick={() => {
          setText(name);
          setEditing(true);
        }}
        aria-label={`Rename ${name}`}
      >
        Rename
      </Button>
    </div>
  );
}

// Swap exercise (Figma 85:1315): pick one of the alternatives the generator found for
// this movement with the user's equipment.
function SwapDialog({ exercise, onSwap, onClose }) {
  const [chosen, setChosen] = useState(null);
  const open = Boolean(exercise);

  return (
    <ProgrammeDialog
      open={open}
      onClose={() => {
        setChosen(null);
        onClose();
      }}
      title={exercise ? `Swap ${exercise.name}` : ""}
      subtitle={exercise ? `Same movement (${patternLabel(exercise.pattern).toLowerCase()}), using your equipment.` : ""}
      footer={
        <>
          <Button
            size="s"
            variant="secondary"
            onClick={() => {
              setChosen(null);
              onClose();
            }}
          >
            Cancel
          </Button>
          <Button
            size="s"
            disabled={!chosen}
            onClick={() => {
              onSwap(chosen);
              setChosen(null);
            }}
          >
            Swap exercise
          </Button>
        </>
      }
    >
      {exercise && (
        <fieldset className="flex flex-col gap-2.5">
          <legend className="sr-only">Swap {exercise.name} for</legend>
          {exercise.alternatives.map((alternative) => {
            const selected = chosen === alternative.exerciseId;
            return (
              <label
                key={alternative.exerciseId}
                className={cn(
                  "flex min-h-12 cursor-pointer items-center gap-3 rounded-[14px] border-2 px-4 py-2.5 has-[:focus-visible]:border-purple-ink",
                  selected ? "border-purple-ink bg-purple-pale" : "border-field-border bg-canvas",
                )}
              >
                <input
                  type="radio"
                  name="swap"
                  value={alternative.exerciseId}
                  checked={selected}
                  onChange={() => setChosen(alternative.exerciseId)}
                  className="sr-only"
                />
                <span className={cn("flex-1 text-title", selected ? "text-purple-ink" : "text-primary")}>
                  {alternative.name}
                </span>
                {selected && <IconCheck size={20} stroke={2} aria-hidden="true" />}
              </label>
            );
          })}
        </fieldset>
      )}
    </ProgrammeDialog>
  );
}

// Rename day: the day's title, e.g. "Day A" → "Legs". Not in Figma.
function RenameDayDialog({ day, onRename, onClose }) {
  return (
    <ProgrammeDialog open={Boolean(day)} onClose={onClose} title={day ? `Rename ${day.title}` : ""}>
      {day && <RenameDayForm key={`${day.weekday}-${day.title}`} day={day} onRename={onRename} onClose={onClose} />}
    </ProgrammeDialog>
  );
}

function RenameDayForm({ day, onRename, onClose }) {
  const [text, setText] = useState(day.title);
  const [error, setError] = useState(null);

  function save(event) {
    event.preventDefault();
    const problem = checkDayTitle(text);
    if (problem) return setError(problem);
    onRename(text.trim());
  }

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-4">
      <Input
        label={`Name for ${dayName(day.weekday)}`}
        value={text}
        maxLength={MAX_DAY_TITLE}
        autoComplete="off"
        helper='For example "Legs" or "Upper body"'
        error={error}
        autoFocus
        onChange={(event) => {
          setText(event.target.value);
          setError(null);
        }}
      />
      <div className="flex flex-wrap justify-end gap-3">
        <Button size="s" variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button size="s" type="submit">
          Rename day
        </Button>
      </div>
    </form>
  );
}

// Edit exercise: sets, reps and rest, or remove it from the day. Not in Figma.
function EditExerciseDialog({ exercise, canRemove, onSave, onRemove, onClose }) {
  const open = Boolean(exercise);
  return (
    <ProgrammeDialog open={open} onClose={onClose} title={exercise ? `Edit ${exercise.name}` : ""}>
      {exercise && (
        <EditExerciseForm
          key={`${exercise.exerciseId}-${exercise.sets}-${exercise.reps}-${exercise.restSeconds}`}
          exercise={exercise}
          canRemove={canRemove}
          onSave={onSave}
          onRemove={onRemove}
          onClose={onClose}
        />
      )}
    </ProgrammeDialog>
  );
}

function EditExerciseForm({ exercise, canRemove, onSave, onRemove, onClose }) {
  const [form, setForm] = useState({
    sets: String(exercise.sets),
    reps: exercise.reps,
    restSeconds: String(exercise.restSeconds),
  });
  const [errors, setErrors] = useState({});
  const restOptions = REST_CHOICES.includes(exercise.restSeconds)
    ? REST_CHOICES
    : [...REST_CHOICES, exercise.restSeconds].sort((a, b) => a - b);

  function save(event) {
    event.preventDefault();
    const result = checkExerciseEdit(form);
    // A rest time the template used that isn't in the list is still fine.
    if (Number(form.restSeconds) === exercise.restSeconds) delete result.errors.restSeconds;
    if (Object.keys(result.errors).length) return setErrors(result.errors);
    onSave(result.value);
  }

  const field = (name) => ({
    value: form[name],
    error: errors[name],
    onChange: (event) => {
      setForm((previous) => ({ ...previous, [name]: event.target.value }));
      setErrors((previous) => ({ ...previous, [name]: undefined }));
    },
  });

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="Sets" inputMode="numeric" autoComplete="off" helper="1 to 10" {...field("sets")} />
        <Input label="Reps" autoComplete="off" maxLength={20} helper='e.g. "8-10" or "30s"' {...field("reps")} />
      </div>
      <Select
        label="Rest between sets"
        options={restOptions.map((seconds) => ({ value: String(seconds), label: formatRest(seconds) }))}
        value={form.restSeconds}
        onChange={field("restSeconds").onChange}
      />
      <div className="flex flex-wrap items-center gap-3">
        <Button
          size="s"
          variant="secondary"
          icon={IconTrash}
          disabled={!canRemove}
          onClick={onRemove}
          title={canRemove ? undefined : "A day needs at least one exercise"}
        >
          Remove from day
        </Button>
        <div className="flex-1" />
        <Button size="s" variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button size="s" type="submit">
          Update exercise
        </Button>
      </div>
      {!canRemove && <p className="text-caption text-body">A day needs at least one exercise, so this one can't be removed.</p>}
    </form>
  );
}

/**
 * The programme editor: the week and the selected day's exercises, where everything can
 * change: swap, add, edit or remove exercises, move a day, rename. Nothing is saved until
 * the save button. Used for a new proposal (Figma 85:1140, with "Why this fits you"),
 * for editing a saved programme (no reasons; the second button is Cancel), and for
 * building a custom programme.
 *   secondary: { label, onClick } for the button next to save, e.g. Other templates.
 *   custom: a programme the user builds themselves. Days can be added on any rest day
 *     and removed, and a day may be left empty while building (saving checks it).
 *   answers: the quiz answers, if the programme has them (a custom one doesn't).
 */
export default function ProgrammeReview({
  proposal,
  answers,
  selectedDay,
  onSelectDay,
  onChange,
  onSave,
  saving,
  saveError,
  saveLabel = "Save programme",
  secondary,
  custom = false,
}) {
  const [swapIndex, setSwapIndex] = useState(null);
  const [editIndex, setEditIndex] = useState(null);
  const [adding, setAdding] = useState(false);
  const [renaming, setRenaming] = useState(false);

  const day = proposal.schedule.find((d) => d.weekday === selectedDay) ?? proposal.schedule[0];
  const changeSchedule = (schedule) => onChange({ ...proposal, schedule });
  const inDay = new Set(day.exercises.map((e) => e.exerciseId));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <NameEditor name={proposal.name} onRename={(name) => onChange({ ...proposal, name })} />
        <div className="flex flex-wrap gap-3">
          {secondary && (
            <Button variant="secondary" onClick={secondary.onClick} disabled={saving}>
              {secondary.label}
            </Button>
          )}
          <Button onClick={onSave} disabled={saving}>
            {saving ? "Saving…" : saveLabel}
          </Button>
        </div>
      </div>

      {saveError && (
        <AlertBanner>
          {saveError.message}
          {saveError.other.length > 0 && ` ${saveError.other.join(" ")}`}
        </AlertBanner>
      )}

      {proposal.reasons?.length > 0 && <ReasonBox reasons={proposal.reasons} />}

      <div className="flex flex-col gap-1">
        <h2 className="text-h3 text-primary">Your week</h2>
        {custom && (
          <p className="text-body-s text-body">Pick a day to fill it in. Press a rest day to add another training day.</p>
        )}
      </div>
      <ProgrammeWeek
        schedule={proposal.schedule}
        selected={day.weekday}
        onSelect={onSelectDay}
        onAddDay={
          custom
            ? (weekday) => {
                changeSchedule(addDay(proposal.schedule, weekday));
                onSelectDay(weekday);
              }
            : undefined
        }
      />

      <DayExercises
        day={day}
        sessionMinutes={answers?.sessionMinutes}
        editing={{
          onRenameDay: () => setRenaming(true),
          onRemoveDay:
            custom && proposal.schedule.length > 1
              ? () => {
                  if (day.exercises.length > 0 && !window.confirm(`Remove ${day.title} and its exercises from ${dayName(day.weekday)}?`)) return;
                  const next = removeDay(proposal.schedule, day.weekday);
                  changeSchedule(next);
                  onSelectDay(next[0].weekday);
                }
              : undefined,
          onSwap: setSwapIndex,
          onEdit: setEditIndex,
          onAdd: () => setAdding(true),
          canAdd: day.exercises.length < MAX_EXERCISES_PER_DAY,
          moveTo: freeWeekdays(proposal.schedule, answers?.trainingDays?.length ? answers.trainingDays : undefined),
          onMove: (to) => {
            changeSchedule(moveDay(proposal.schedule, day.weekday, to));
            onSelectDay(to);
          },
          errors: saveError?.byExercise,
        }}
      />

      <SwapDialog
        exercise={swapIndex === null ? null : day.exercises[swapIndex]}
        onClose={() => setSwapIndex(null)}
        onSwap={(alternativeId) => {
          changeSchedule(swapExercise(proposal.schedule, day.weekday, swapIndex, alternativeId));
          setSwapIndex(null);
        }}
      />

      <EditExerciseDialog
        exercise={editIndex === null ? null : day.exercises[editIndex]}
        canRemove={custom || day.exercises.length > 1}
        onClose={() => setEditIndex(null)}
        onSave={(changes) => {
          changeSchedule(updateExercise(proposal.schedule, day.weekday, editIndex, changes));
          setEditIndex(null);
        }}
        onRemove={() => {
          changeSchedule(removeExercise(proposal.schedule, day.weekday, editIndex));
          setEditIndex(null);
        }}
      />

      <RenameDayDialog
        day={renaming ? day : null}
        onClose={() => setRenaming(false)}
        onRename={(title) => {
          changeSchedule(renameDay(proposal.schedule, day.weekday, title));
          setRenaming(false);
        }}
      />

      <ExercisePickerDialog
        open={adding}
        onClose={() => setAdding(false)}
        isAdded={(id) => inDay.has(id)}
        addedLabel={`is already on ${day.title}`}
        onPick={async (exercise) => changeSchedule(addExercise(proposal.schedule, day.weekday, exercise))}
      />
    </div>
  );
}
