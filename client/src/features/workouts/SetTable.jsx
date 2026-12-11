import { IconPlus, IconTrash, IconX } from "@tabler/icons-react";
import { useEffect, useState } from "react";
import AlertBanner from "@/components/AlertBanner.jsx";
import { cn } from "@/utils/cn.js";
import { DoneCheckbox, EffortSelect, MusclePills, SetNumberInput, Card } from "./WorkoutParts.jsx";
import { checkSet, lastTimeLabel, MAX_SETS, parseNumber, planLabel, setErrorMessage } from "./workoutFormat.js";
import { addSet, removeExercise, removeSet, updateSet } from "./workoutService.js";

const toText = (value) => (value === null || value === undefined ? "" : String(value));
const COLUMNS = "grid grid-cols-[32px_64px_minmax(72px,1fr)_minmax(64px,1fr)_minmax(104px,1.4fr)_44px_44px] items-center gap-3";

/**
 * One row of the live set table (Figma Set Row 226:281).
 * Typing saves when the box loses focus; choosing an effort saves straight away.
 * Ticking Done checks the values here first, so a mistake shows at once, and the
 * server checks them again. `onError` passes field errors up to the table's banner.
 */
function SetRow({ number, set, lastTime, sessionId, entryId, run, errors, onError, onRemove }) {
  const [weight, setWeight] = useState(toText(set.weightKg));
  const [reps, setReps] = useState(toText(set.reps));
  const [effort, setEffort] = useState(set.effort ?? "");

  // Show the server's values when they change (after a save, or Add set's prefill).
  useEffect(() => setWeight(toText(set.weightKg)), [set.weightKg]);
  useEffect(() => setReps(toText(set.reps)), [set.reps]);
  useEffect(() => setEffort(set.effort ?? ""), [set.effort]);

  const values = () => ({ weightKg: parseNumber(weight), reps: parseNumber(reps), effort: effort || null });

  // Problems with the values still in the boxes, or null if there are none.
  function localError(current, options) {
    const fieldErrors = checkSet(current, options);
    if (!Object.keys(fieldErrors).length) return null;
    return { fields: fieldErrors, message: setErrorMessage(number, fieldErrors, { ticking: Boolean(options?.forDone) }) };
  }

  async function save(changes, ticking = false) {
    try {
      await run(() => updateSet(sessionId, entryId, set.id, changes));
      onError(localError(values())); // another box may still hold a mistake
    } catch (error) {
      // A 400 has per-field details; anything else (offline, 409) is one message.
      onError(
        error.details
          ? { fields: error.details, message: setErrorMessage(number, error.details, { ticking }) }
          : { fields: {}, message: error.message },
      );
    }
  }

  function saveField(field) {
    const current = values();
    const problem = localError(current);
    if (problem?.fields[field]) return onError(problem);
    if (current[field] === set[field]) return onError(problem); // unchanged: just refresh the errors
    save({ [field]: current[field] });
  }

  function toggleDone() {
    if (set.done) return save({ done: false });
    const current = values();
    const problem = localError(current, { forDone: true });
    if (problem) return onError(problem);
    save({ ...current, done: true }, true);
  }

  const fields = errors?.fields ?? {};
  return (
    <div
      role="row"
      className={cn(COLUMNS, "rounded-[14px] px-3 py-1.5", set.done && "bg-lime-pale")}
    >
      <span role="cell" className="text-label text-primary">
        {number}
      </span>
      <span role="cell" className="text-body-s text-muted">
        {lastTimeLabel(lastTime)}
      </span>
      <span role="cell">
        <SetNumberInput
          label={`Set ${number} weight in kg`}
          value={weight}
          error={fields.weightKg}
          onChange={(event) => setWeight(event.target.value)}
          onBlur={() => saveField("weightKg")}
        />
      </span>
      <span role="cell">
        <SetNumberInput
          label={`Set ${number} reps`}
          inputMode="numeric"
          value={reps}
          error={fields.reps}
          onChange={(event) => setReps(event.target.value)}
          onBlur={() => saveField("reps")}
        />
      </span>
      <span role="cell">
        <EffortSelect
          label={`Set ${number} effort`}
          value={effort}
          error={fields.effort}
          onChange={(event) => {
            setEffort(event.target.value);
            save({ effort: event.target.value || null });
          }}
        />
      </span>
      <span role="cell" className="flex justify-center">
        <DoneCheckbox checked={set.done} label={`Set ${number} done`} onClick={toggleDone} />
      </span>
      <span role="cell" className="flex justify-center">
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove set ${number}`}
          title="Remove set"
          className="flex size-11 items-center justify-center rounded-full text-body hover:bg-error-bg hover:text-error"
        >
          <IconX size={18} stroke={2.5} aria-hidden="true" />
        </button>
      </span>
    </div>
  );
}

/**
 * The middle card of the live session (Figma 227:2230 and 227:2231): the exercise's
 * name, muscles and plan, its sets (each with a × to remove it), the error banner,
 * Add set and Remove exercise.
 */
export default function SetTable({ sessionId, exercise, comparison, run }) {
  // { [setId]: { fields, message } } for the rows that have a problem.
  const [rowErrors, setRowErrors] = useState({});
  const [actionError, setActionError] = useState(null);
  const lastSets = comparison?.lastTime?.sets ?? [];
  const plan = planLabel(exercise.plan);

  // Errors belong to one exercise; start clean when another is picked.
  useEffect(() => {
    setRowErrors({});
    setActionError(null);
  }, [exercise.id]);

  const setRowError = (setId, error) =>
    setRowErrors((previous) => {
      const next = { ...previous };
      if (error) next[setId] = error;
      else delete next[setId];
      return next;
    });

  async function act(request) {
    try {
      await run(request);
      setActionError(null);
    } catch (error) {
      setActionError(error.message);
    }
  }

  // A new set starts with the last set's weight and reps, so it's usually just a tick.
  function handleAddSet() {
    const last = exercise.sets.at(-1);
    const prefill = last ? { weightKg: last.weightKg, reps: last.reps } : {};
    act(() => addSet(sessionId, exercise.id, prefill));
  }

  // A blank set goes straight away; a ticked one asks first, as its values are lost.
  function handleRemoveSet(set, number) {
    if (set.done && !window.confirm(`Remove set ${number}? It's ticked, so its weight and reps will be deleted.`)) return;
    setRowError(set.id, null);
    act(() => removeSet(sessionId, exercise.id, set.id));
  }

  function handleRemove() {
    const done = exercise.sets.filter((s) => s.done).length;
    const warning = done ? ` Its ${done} ticked ${done === 1 ? "set" : "sets"} will be deleted.` : "";
    if (window.confirm(`Remove ${exercise.name} from this workout?${warning}`)) {
      act(() => removeExercise(sessionId, exercise.id));
    }
  }

  const messages = [...Object.values(rowErrors).map((e) => e.message), actionError].filter(Boolean);

  return (
    <Card className="flex min-w-0 flex-col gap-5 p-6 md:p-7">
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <h2 className="text-h2 text-primary">{exercise.name}</h2>
          <MusclePills muscles={exercise.muscles} />
        </div>
        {plan && <p className="text-body-m text-body">{plan}</p>}
      </div>

      <div className="-mx-2 overflow-x-auto px-2">
        <div role="table" aria-label={`${exercise.name} sets`} className="flex min-w-[600px] flex-col gap-2">
          <div role="row" className={cn(COLUMNS, "px-3 text-caption text-body")}>
            <span role="columnheader">Set</span>
            <span role="columnheader">Last time</span>
            <span role="columnheader">kg</span>
            <span role="columnheader">Reps</span>
            <span role="columnheader">Effort</span>
            <span role="columnheader" className="text-center">
              Done
            </span>
            <span role="columnheader" className="sr-only">
              Remove
            </span>
          </div>
          {exercise.sets.map((set, index) => (
            <SetRow
              key={set.id}
              number={index + 1}
              set={set}
              lastTime={lastSets[index]}
              sessionId={sessionId}
              entryId={exercise.id}
              run={run}
              errors={rowErrors[set.id]}
              onError={(error) => setRowError(set.id, error)}
              onRemove={() => handleRemoveSet(set, index + 1)}
            />
          ))}
          {exercise.sets.length === 0 && (
            <p className="px-3 py-2 text-body-s text-body">No sets yet. Add one to start logging.</p>
          )}
        </div>
      </div>

      {messages.map((message) => (
        <AlertBanner key={message}>{message}</AlertBanner>
      ))}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={handleAddSet}
          disabled={exercise.sets.length >= MAX_SETS}
          className="flex min-h-11 items-center gap-2 px-3 text-button-s text-primary disabled:cursor-not-allowed disabled:opacity-50"
        >
          <IconPlus size={18} stroke={2.5} aria-hidden="true" />
          {exercise.sets.length >= MAX_SETS ? `${MAX_SETS} sets is the most` : "Add set"}
        </button>
        <button
          type="button"
          onClick={handleRemove}
          className="flex min-h-11 items-center gap-1.5 px-3 text-body-s text-body underline underline-offset-2"
        >
          <IconTrash size={16} stroke={2} aria-hidden="true" />
          Remove exercise
        </button>
      </div>
    </Card>
  );
}
