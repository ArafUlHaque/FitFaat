import { IconX } from "@tabler/icons-react";
import { useEffect, useRef, useState } from "react";
import AlertBanner from "@/components/AlertBanner.jsx";
import Button from "@/components/Button.jsx";
import ChoiceChip from "@/components/ChoiceChip.jsx";
import DayToggle from "@/components/DayToggle.jsx";
import Input from "@/components/Input.jsx";
import { draftFromHabit, emptyDraft, HABIT_IDEAS, localDateISO, validateHabitDraft, WEEKDAYS } from "./habitFormat.js";
import { createHabit, updateHabit } from "./habitService.js";

/**
 * The New habit dialog (Figma 141:2230), also used to edit a habit (not in Figma: the same
 * dialog filled in, titled "Edit habit"). Mount it to open it and unmount it in `onClose`:
 * a native <dialog> keeps keyboard focus inside and closes on Escape.
 *
 *   {dialog && <HabitDialog habit={dialog.habit} onClose={close} onSaved={(saved) => ...} />}
 *
 * Pass `habit` to edit it; leave it out to create one. `onSaved` gets { habit, history }.
 */
export default function HabitDialog({ habit, onClose, onSaved }) {
  const dialog = useRef(null);
  const nameField = useRef(null);
  const [draft, setDraft] = useState(() => (habit ? draftFromHabit(habit) : emptyDraft()));
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const editing = Boolean(habit);
  const measurable = draft.goalType === "measurable";

  useEffect(() => {
    dialog.current?.showModal();
    nameField.current?.focus(); // showModal would focus the close button first
  }, []);

  function change(fields) {
    setDraft((previous) => ({ ...previous, ...fields }));
  }

  function toggleDay(key) {
    const days = draft.repeatDays.includes(key) ? draft.repeatDays.filter((d) => d !== key) : [...draft.repeatDays, key];
    change({ repeatDays: days });
    setErrors((previous) => ({ ...previous, repeatDays: undefined }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (isSaving) return;

    const result = validateHabitDraft(draft);
    setErrors(result.errors);
    setSubmitError(null);
    if (Object.keys(result.errors).length > 0) return;

    setIsSaving(true);
    try {
      // The user's own date: a new habit starts today, and an edited goal applies from today.
      const saved = editing
        ? await updateHabit(habit.id, { ...result.payload, date: localDateISO() })
        : await createHabit({ ...result.payload, startDate: localDateISO() });
      onSaved(saved);
    } catch (error) {
      // The server checks too: show its per-field messages next to the fields.
      if (error.details && typeof error.details === "object") setErrors(error.details);
      setSubmitError(error.message);
      setIsSaving(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      aria-labelledby="habit-dialog-title"
      className="m-auto w-[min(600px,calc(100vw-40px))] rounded-[20px] border-2 border-b-4 border-ink bg-canvas p-0 text-primary backdrop:bg-ink/50"
    >
      <form noValidate onSubmit={handleSubmit} className="flex max-h-[90dvh] flex-col gap-5 overflow-y-auto p-8">
        <div className="flex items-center justify-between gap-3">
          <h2 id="habit-dialog-title" className="text-h2">
            {editing ? "Edit habit" : "New habit"}
          </h2>
          <button type="button" onClick={onClose} aria-label="Close" className="flex size-11 items-center justify-center rounded-full">
            <IconX size={22} stroke={2} aria-hidden="true" />
          </button>
        </div>

        {submitError && <AlertBanner>{submitError}</AlertBanner>}

        {!editing && (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-label text-primary">Start from an idea</legend>
            <div className="flex flex-wrap gap-2">
              {HABIT_IDEAS.map((idea) => (
                <ChoiceChip
                  key={idea.label}
                  selected={draft.name === idea.draft.name}
                  onClick={() => {
                    setDraft({ ...idea.draft, repeatDays: [...idea.draft.repeatDays] });
                    setErrors({});
                  }}
                >
                  {idea.label}
                </ChoiceChip>
              ))}
            </div>
            <p className="text-caption text-body">Or fill in your own below. You can change anything.</p>
          </fieldset>
        )}

        <Input
          ref={nameField}
          label="Habit name"
          value={draft.name}
          maxLength={60}
          onChange={(event) => change({ name: event.target.value })}
          error={errors.name}
        />

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-label text-primary">How do you track it?</legend>
          <div className="flex flex-wrap gap-2">
            <ChoiceChip selected={!measurable} onClick={() => change({ goalType: "completion" })}>
              Tick when done
            </ChoiceChip>
            <ChoiceChip selected={measurable} onClick={() => change({ goalType: "measurable" })}>
              Measure an amount
            </ChoiceChip>
          </div>
        </fieldset>

        {measurable && (
          <div className="grid gap-4 sm:grid-cols-[1fr_160px]">
            <Input
              label="Daily goal"
              inputMode="decimal"
              value={draft.target}
              onChange={(event) => change({ target: event.target.value })}
              error={errors.targetValue}
            />
            <Input
              label="Unit"
              value={draft.unit}
              maxLength={20}
              placeholder="ml"
              onChange={(event) => change({ unit: event.target.value })}
              error={errors.unit}
            />
            <Input
              label="Amount per tap"
              inputMode="decimal"
              value={draft.quickAdd}
              onChange={(event) => change({ quickAdd: event.target.value })}
              helper="Optional. What the + button adds, such as one 330 ml glass. Left empty, FitFaat picks one."
              error={errors.quickAddAmount}
              className="sm:col-span-2"
            />
          </div>
        )}

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-label text-primary">Repeat on</legend>
          <div className="flex flex-wrap gap-2">
            {WEEKDAYS.map((day) => (
              <DayToggle
                key={day.key}
                dayName={day.name}
                selected={draft.repeatDays.includes(day.key)}
                onClick={() => toggleDay(day.key)}
              >
                {day.short}
              </DayToggle>
            ))}
          </div>
          {errors.repeatDays && <p className="text-caption text-error">{errors.repeatDays}</p>}
        </fieldset>

        <Input
          label="Reminder"
          type="time"
          value={draft.reminderTime}
          onChange={(event) => change({ reminderTime: event.target.value })}
          helper="Optional. You'll see a reminder on this page once the time has passed."
          error={errors.reminderTime}
        />

        <div className="flex flex-wrap justify-end gap-3 pt-1">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={isSaving}>
            {isSaving ? "Saving…" : "Save habit"}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
