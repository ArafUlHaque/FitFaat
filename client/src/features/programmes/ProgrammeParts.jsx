import {
  IconAlertTriangle,
  IconClock,
  IconMessageCircle,
  IconPencil,
  IconPlus,
  IconRefresh,
  IconSparkles,
  IconTrash,
  IconX,
} from "@tabler/icons-react";
import { useEffect, useRef } from "react";
import Button from "@/components/Button.jsx";
import Pill from "@/components/Pill.jsx";
import { cn } from "@/utils/cn.js";
import {
  WEEKDAYS,
  answerPills,
  dayName,
  dayShort,
  estimateDayMinutes,
  formatPlan,
  matchSegments,
  patternLabel,
  plural,
} from "./programmeFormat.js";

// Pieces shared by the Programmes pages (Figma "Programme generator kit" 83:180).

export function Card({ as: Element = "section", className, children, ...props }) {
  return (
    <Element className={cn("chunky rounded-[20px] border-ink bg-canvas", className)} {...props}>
      {children}
    </Element>
  );
}

/**
 * A modal dialog in the playful style. A native <dialog> keeps keyboard focus inside
 * and closes on Escape. `footer` holds the buttons.
 */
export function ProgrammeDialog({ open, onClose, title, subtitle, footer, children }) {
  const dialog = useRef(null);
  useEffect(() => {
    if (open) dialog.current?.showModal();
    else dialog.current?.close();
  }, [open]);

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      aria-labelledby="programme-dialog-title"
      className="m-auto w-[min(480px,calc(100vw-40px))] rounded-[20px] border-2 border-b-4 border-ink bg-cream p-0 text-primary backdrop:bg-ink/40"
    >
      {open && (
        <div className="flex max-h-[85dvh] flex-col gap-4 overflow-y-auto p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="flex flex-col gap-1">
              <h2 id="programme-dialog-title" className="text-h3">
                {title}
              </h2>
              {subtitle && <p className="text-body-s text-body">{subtitle}</p>}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="-mt-2 -mr-2 flex size-11 shrink-0 items-center justify-center rounded-full"
            >
              <IconX size={22} stroke={2} aria-hidden="true" />
            </button>
          </div>
          {children}
          {footer && <div className="flex flex-wrap justify-end gap-3">{footer}</div>}
        </div>
      )}
    </dialog>
  );
}

// Reason Box (Figma 83:276, restyled): a yellow note, "Why this fits you", listing the
// generator's reasons. Not purple, so it stands apart from the purple selected day below.
export function ReasonBox({ reasons }) {
  return (
    <section aria-labelledby="why-programme" className="chunky rounded-[18px] border-ink bg-yellow-pale px-5 py-4">
      <h2 id="why-programme" className="flex items-center gap-2.5 text-title text-yellow-ink">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-yellow text-primary">
          <IconMessageCircle size={18} stroke={2} aria-hidden="true" />
        </span>
        Why this fits you
      </h2>
      <ul className="mt-2 flex list-disc flex-col gap-0.5 pl-5 text-body-m text-body marker:text-yellow-ink">
        {reasons.map((reason) => (
          <li key={reason}>{reason}</li>
        ))}
      </ul>
    </section>
  );
}

// The answers as small purple pills, with an optional link or button after them.
export function AnswerPills({ answers, children }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="sr-only">Your answers:</span>
      {answerPills(answers).map((label) => (
        <Pill key={label}>{label}</Pill>
      ))}
      {children}
    </div>
  );
}

// Template Card (Figma 83:275): one matching template with its score segments.
export function TemplateCard({ match, onChoose }) {
  const segments = matchSegments(match.score);
  const best = match.bestMatch;
  return (
    <article
      aria-labelledby={`template-${match.templateKey}`}
      className={cn(
        "chunky flex flex-col items-start gap-3 rounded-[20px] bg-canvas p-5",
        best ? "border-purple-ink" : "border-ink",
      )}
    >
      {best ? (
        // Same 2px border as "Also fits", so the titles line up across cards.
        <Pill icon={IconSparkles} className="border-2 border-purple-pale">
          Best match
        </Pill>
      ) : (
        <Pill colour="neutral" className="border-2 border-field-border">
          Also fits
        </Pill>
      )}
      <h3 id={`template-${match.templateKey}`} className="text-h3 text-primary">
        {match.name}
      </h3>
      <p className="flex items-center gap-2 text-body-m text-body">
        <IconClock size={20} stroke={2} aria-hidden="true" className="shrink-0 text-primary" />
        {plural(match.daysPerWeek, "day")} a week · about {match.estimatedMinutes} min
      </p>
      <p className="text-body-s text-body">{match.description}</p>
      <div className="flex w-full flex-col gap-1.5">
        <div className="flex gap-1.5" aria-hidden="true">
          {Array.from({ length: 5 }, (_, i) => (
            <span key={i} className={cn("h-2.5 flex-1 rounded-full", i < segments ? "bg-purple" : "bg-track")} />
          ))}
        </div>
        <p className="text-caption text-body">{match.score}% match with your answers</p>
      </div>
      <Button
        variant={best ? "primary" : "secondary"}
        size="s"
        onClick={() => onChoose(match)}
        aria-label={`Choose ${match.name}`}
        className="mt-auto"
      >
        Choose
      </Button>
    </article>
  );
}

/**
 * The week as 7 Day Cells (Figma 83:294): training days are buttons that select the day,
 * rest days are dashed. The selected day is filled purple.
 */
// today: a weekday key to mark as "Today" (optional).
// onAddDay(weekday): when given (building a custom programme), rest days become "Add day" buttons.
export function ProgrammeWeek({ schedule, selected, onSelect, today, onAddDay }) {
  return (
    <div role="group" aria-label="Programme week" className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
      {WEEKDAYS.map((weekday) => {
        const day = schedule.find((d) => d.weekday === weekday);
        if (!day && onAddDay) {
          return (
            <button
              key={weekday}
              type="button"
              onClick={() => onAddDay(weekday)}
              aria-label={`Add a training day on ${dayName(weekday)}`}
              className="rounded-[16px] border-2 border-dashed border-field-border px-4 py-3 text-left hover:border-purple-ink hover:bg-purple-pale"
            >
              <span className="block text-label text-body">
                {dayShort(weekday)}
                {weekday === today && " · Today"}
              </span>
              <span className="flex items-center gap-1 text-title text-purple-ink">
                <IconPlus size={18} stroke={2.5} aria-hidden="true" />
                Add day
              </span>
              <span className="block text-caption text-body">Rest for now</span>
            </button>
          );
        }
        if (!day) {
          return (
            <div key={weekday} className="rounded-[16px] border-2 border-dashed border-field-border px-4 py-3">
              <p className="text-label text-body">
                {dayShort(weekday)}
                {weekday === today && " · Today"}
              </p>
              <p className="text-title text-body">Rest</p>
              <p className="text-caption text-body">Recovery day</p>
            </div>
          );
        }
        const isSelected = day.weekday === selected;
        return (
          <button
            key={weekday}
            type="button"
            aria-pressed={isSelected}
            onClick={() => onSelect(day.weekday)}
            className={cn(
              "pressable chunky rounded-[16px] px-4 py-3 text-left",
              isSelected ? "border-ink bg-purple text-primary" : "border-purple-ink bg-purple-pale",
            )}
          >
            <span className={cn("block text-label", isSelected ? "text-primary" : "text-purple-ink")}>
              {dayShort(weekday)}
              {weekday === today && " · Today"}
            </span>
            <span className="block truncate text-title text-primary">{day.title}</span>
            <span className={cn("block text-caption", isSelected ? "text-primary" : "text-purple-ink")}>
              {plural(day.exercises.length, "exercise")}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/**
 * One day's exercises (Programme Exercise Row, Figma 83:305). In the review the rows
 * get Swap and Edit buttons and the list gets Add exercise; a saved programme is read-only.
 *
 *   editing = { onSwap(index), onEdit(index), onAdd(), onMove(weekday), moveTo: [...], canAdd, errors,
 *               onRenameDay(), onRemoveDay() (only when the day can be removed) }
 *   action  = an element for the day's header, e.g. Workouts' Start button
 */
export function DayExercises({ day, sessionMinutes, editing, action }) {
  const minutes = estimateDayMinutes(day.exercises);
  const tooLong = sessionMinutes && minutes > sessionMinutes;
  return (
    <Card aria-labelledby="day-heading" className="overflow-hidden">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b-2 border-ink bg-purple-pale px-5 py-3.5">
        <h2 id="day-heading" className="text-title text-primary">
          {dayName(day.weekday)} · {day.title}
        </h2>
        <div className="flex-1" />
        <p className={cn("flex items-center gap-1.5 text-body-s", tooLong ? "text-error" : "text-body")}>
          {tooLong && <IconAlertTriangle size={18} stroke={2} aria-hidden="true" />}
          {day.exercises.length === 0 ? "No exercises yet" : `${plural(day.exercises.length, "exercise")} · about ${minutes} min`}
          {tooLong && `, longer than your ${sessionMinutes} min`}
        </p>
        {action}
        {editing?.onRenameDay && (
          <Button size="s" variant="secondary" icon={IconPencil} onClick={editing.onRenameDay} aria-label={`Rename ${day.title}`}>
            Rename day
          </Button>
        )}
        {editing?.onRemoveDay && (
          <Button size="s" variant="secondary" icon={IconTrash} onClick={editing.onRemoveDay} aria-label={`Remove ${day.title}`}>
            Remove day
          </Button>
        )}
        {editing && editing.moveTo.length > 0 && (
          <label className="flex items-center gap-2 text-label text-primary">
            Move to
            <select
              value=""
              onChange={(event) => event.target.value && editing.onMove(event.target.value)}
              className="h-9 rounded-[10px] border-2 border-field-border bg-canvas px-2 text-label text-primary focus-visible:border-purple-ink focus-visible:outline-none"
            >
              <option value="">Pick a day</option>
              {editing.moveTo.map((weekday) => (
                <option key={weekday} value={weekday}>
                  {dayName(weekday)}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {day.exercises.length === 0 && (
        <p className="px-5 py-4 text-body-m text-body">
          {editing ? "Nothing here yet. Add exercises from the library below." : "No exercises on this day."}
        </p>
      )}
      {day.exercises.length > 0 && (
      <ul className="divide-y-2 divide-track">
        {day.exercises.map((exercise, index) => {
          const error = editing?.errors?.[`${day.weekday}:${index}`];
          return (
            <li key={`${exercise.exerciseId}-${index}`} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3">
              <Pill
                colour={exercise.pattern ? "lime" : "neutral"}
                className={cn("w-24 justify-center max-sm:w-auto", !exercise.pattern && "border-2 border-field-border")}
              >
                {patternLabel(exercise.pattern)}
              </Pill>
              <div className="min-w-40 flex-1">
                <p className="text-title text-primary">{exercise.name}</p>
                {error && <p className="text-caption text-error">{error}</p>}
              </div>
              <p className="text-body-s text-body">{formatPlan(exercise)}</p>
              {editing && (
                <div className="flex gap-2">
                  {exercise.alternatives?.length > 0 && (
                    <Button
                      size="s"
                      variant="secondary"
                      icon={IconRefresh}
                      onClick={() => editing.onSwap(index)}
                      aria-label={`Swap ${exercise.name}`}
                    >
                      Swap
                    </Button>
                  )}
                  <Button
                    size="s"
                    variant="secondary"
                    icon={IconPencil}
                    onClick={() => editing.onEdit(index)}
                    aria-label={`Edit ${exercise.name}`}
                  >
                    Edit
                  </Button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      )}

      {editing && (
        <div className="border-t-2 border-track px-5 py-3">
          {editing.canAdd ? (
            <button
              type="button"
              onClick={editing.onAdd}
              className="flex min-h-11 items-center gap-2 text-button-s text-purple-ink"
            >
              <IconPlus size={20} stroke={2} aria-hidden="true" />
              Add exercise
            </button>
          ) : (
            <p className="py-2.5 text-body-s text-body">This day has the most exercises a day can have (12).</p>
          )}
        </div>
      )}
    </Card>
  );
}
