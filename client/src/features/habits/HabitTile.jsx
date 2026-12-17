import { IconCircleCheck, IconDots } from "@tabler/icons-react";
import Button from "@/components/Button.jsx";
import { cn } from "@/utils/cn.js";
import { addAmountFor, formatAmount, ringLabel, tileSubline } from "./habitFormat.js";
import ProgressRing from "./ProgressRing.jsx";

const textButton =
  "min-h-11 rounded-xl px-2 text-label text-body underline hover:text-primary disabled:opacity-50";

/**
 * Habit Tile (Figma 138:352): one habit for today, with its progress ring, name, amount
 * and one action. States: to do, in progress, selected (its history is open) and complete.
 * A habit that isn't scheduled today gets a quieter tile with "Log anyway" instead.
 *
 *   <HabitTile
 *     habit={habit}               // a habit from GET /habits
 *     selected={habit.id === openId}
 *     busy={saving.includes(habit.id)}
 *     onSelect={() => setOpenId(habit.id)}
 *     onProgress={(change) => record(habit, change)}   // { value } or { delta }
 *   />
 */
export default function HabitTile({ habit, selected, busy, onSelect, onProgress }) {
  const { today } = habit;
  const complete = today.status === "complete";
  const notToday = !today.scheduled;
  const measurable = habit.goalType === "measurable";
  const step = addAmountFor(habit);
  const addLabel = `+ ${formatAmount(step)} ${habit.unit}`;
  const logAgain = measurable ? { delta: step } : { value: 1 };

  return (
    <li
      className={cn(
        "relative flex flex-col items-center gap-3 rounded-[20px] px-4 pt-5 pb-5 text-center",
        notToday && !selected
          ? "border-2 border-dashed border-field-border bg-cream"
          : "chunky",
        selected ? "border-purple-ink bg-purple-pale" : complete ? "border-ink bg-lime-pale" : !notToday && "border-ink bg-canvas",
      )}
    >
      <button
        type="button"
        onClick={onSelect}
        aria-pressed={selected}
        aria-label={`Show history for ${habit.name}`}
        className="absolute top-3 right-3 flex size-9 items-center justify-center rounded-full text-primary hover:bg-track"
      >
        <IconDots size={20} stroke={2.5} aria-hidden="true" />
      </button>

      <ProgressRing percent={today.progressPercent} label={ringLabel(habit)} complete={complete} />

      <div className="flex min-w-0 flex-col gap-1">
        <h3 className="truncate text-h3 text-primary">{habit.name}</h3>
        <p className="text-body-s text-body">{tileSubline(habit)}</p>
      </div>

      <div className="mt-auto flex min-h-11 flex-wrap items-center justify-center gap-x-3">
        {complete ? (
          <>
            <span className="inline-flex items-center gap-1.5 text-label text-lime-ink">
              <IconCircleCheck size={20} stroke={2} aria-hidden="true" />
              Complete
            </span>
            {measurable ? (
              <button type="button" disabled={busy} onClick={() => onProgress({ delta: step })} className={textButton}>
                {addLabel}
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => onProgress({ value: 0 })}
                aria-label={`Undo ${habit.name} for today`}
                className={textButton}
              >
                Undo
              </button>
            )}
          </>
        ) : notToday ? (
          <button type="button" disabled={busy} onClick={() => onProgress(logAgain)} className={textButton}>
            {measurable ? `Log ${addLabel.slice(2)} anyway` : "Log anyway"}
          </button>
        ) : (
          <Button variant="secondary" size="s" disabled={busy} onClick={() => onProgress(logAgain)}>
            {measurable ? addLabel : "Mark done"}
          </Button>
        )}
      </div>
    </li>
  );
}
